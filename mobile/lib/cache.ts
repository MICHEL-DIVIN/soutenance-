import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Store de cache des données de l'API : la seule source de vérité de ce que l'application a déjà reçu.
 *
 * Avant, chaque `useApi` gardait ses données dans son propre `useState` : tout écran qui s'ouvrait repartait de zéro
 * (squelette, puis attente d'un aller-retour réseau), et la même ressource (`referentiel`, `presences/moi`,
 * `notifications`) était redemandée par chacun des 7 écrans qui l'utilisent. Le principe retenu est le classique
 * « stale-while-revalidate » :
 *
 *   1. une donnée déjà connue s'affiche tout de suite, même ancienne ;
 *   2. si elle est plus vieille que sa durée de fraîcheur, on la rafraîchit en arrière-plan ;
 *   3. une seule requête part par ressource, quel que soit le nombre d'écrans qui la demandent ;
 *   4. une écriture (POST, PATCH, DELETE) rend tout le cache « à rafraîchir » sans le jeter : l'écran garde ses
 *      données pendant que les nouvelles arrivent ;
 *   5. les ressources de référence sont sauvegardées sur le téléphone : à l'ouverture de l'application, l'écran se
 *      remplit avant même que le réseau ait répondu.
 *
 * Ce module ne dépend ni de `api.ts` ni de `session.ts` (c'est eux qui l'utilisent) : la requête lui est passée en
 * paramètre. Les composants le lisent par `useApi` (voir `api.ts`), via `useSyncExternalStore`.
 */

export type EntreeCache<T = unknown> = {
  /** Dernière donnée reçue ; `null` tant que rien n'est arrivé. Conservée si un rafraîchissement échoue. */
  donnees: T | null;
  /** Message de la dernière requête en échec ; effacé dès qu'une requête réussit. */
  erreur: string | null;
  /** Erreur d'origine (statut HTTP, code) : elle choisit l'écran d'erreur. Jamais sauvegardée sur le téléphone. */
  cause: unknown;
  /** Une requête est en cours (premier chargement ou rafraîchissement). */
  chargement: boolean;
  /** Horodatage (ms) de la dernière réception ; 0 = jamais reçue ou à rafraîchir. */
  maj: number;
};

// Objet unique, jamais modifié : `useSyncExternalStore` compare les instantanés par référence.
const VIDE: EntreeCache = Object.freeze({ donnees: null, erreur: null, cause: null, chargement: false, maj: 0 });

const entrees = new Map<string, EntreeCache>();
const abonnes = new Map<string, Set<() => void>>();
/** Requêtes en cours, par ressource : c'est ce qui évite d'envoyer deux fois la même. */
const enVol = new Map<string, Promise<void>>();
/** Numéro de la dernière requête lancée, par ressource : une réponse plus ancienne que lui est ignorée. */
const sequences = new Map<string, number>();
/** Incrémenté à chaque `viderCache` : une réponse arrivée après une déconnexion n'est jamais rangée. */
let generation = 0;

// ---------------------------------------------------------------------------------------------------------
// Lecture et abonnements
// ---------------------------------------------------------------------------------------------------------

export function lire<T>(cle: string): EntreeCache<T> {
  return (entrees.get(cle) as EntreeCache<T> | undefined) ?? (VIDE as EntreeCache<T>);
}

export function abonner(cle: string, rappel: () => void): () => void {
  let ensemble = abonnes.get(cle);
  if (!ensemble) abonnes.set(cle, (ensemble = new Set()));
  ensemble.add(rappel);
  return () => {
    ensemble.delete(rappel);
    if (ensemble.size === 0) abonnes.delete(cle);
  };
}

function ecrire(cle: string, changement: Partial<EntreeCache>) {
  // Nouvel objet à chaque changement : c'est ce qui signale la mise à jour à `useSyncExternalStore`.
  entrees.set(cle, { ...lire(cle), ...changement });
  abonnes.get(cle)?.forEach((rappel) => rappel());
}

/** Remplace la donnée d'une ressource (mise à jour optimiste d'un écran, sans passer par le réseau). */
export function definirDonnees<T>(cle: string, donnees: T | null) {
  ecrire(cle, { donnees, erreur: null, cause: null, maj: donnees === null ? 0 : Date.now() });
  planifierSauvegarde();
}

// ---------------------------------------------------------------------------------------------------------
// Fraîcheur
// ---------------------------------------------------------------------------------------------------------

const SECONDE = 1_000;
const MINUTE = 60 * SECONDE;

/**
 * Durée pendant laquelle une donnée est considérée comme à jour (aucune requête au retour sur l'écran).
 * Réglée selon la volatilité de la ressource : le référentiel (classes, UE, semestres) ne bouge presque jamais, les
 * présences et notifications changent à chaque séance.
 */
export function fraicheurDe(cle: string): number {
  if (/^seances\/[^?]+\/(qr|appel)/.test(cle)) return 0; // direct : toujours revalidé
  if (cle.startsWith("referentiel") || cle.startsWith("enseignant/ues")) return 10 * MINUTE;
  if (cle.startsWith("cahier-de-texte") || cle.startsWith("progression") || cle.startsWith("assiduite-cours")) return MINUTE;
  if (cle.startsWith("seances?")) return 15 * SECONDE;
  return 30 * SECONDE; // notifications, presences/moi, fiches, delegue/seances et le reste
}

const aJour = (e: EntreeCache, fraicheur: number) => e.donnees !== null && Date.now() - e.maj < fraicheur;

// ---------------------------------------------------------------------------------------------------------
// Chargement
// ---------------------------------------------------------------------------------------------------------

type OptionsCharge = {
  /** Ignore la fraîcheur : pull-to-refresh, sondage périodique, relance après une écriture. */
  force?: boolean;
  /** Durée de fraîcheur propre à cet appel (0 = toujours rafraîchir) ; par défaut celle de la ressource. */
  fraicheur?: number;
};

/**
 * Charge une ressource, ou ne fait rien si elle est à jour. Une seule requête par ressource à la fois : un second
 * appel pendant qu'elle est en vol reçoit la même promesse, sauf si une écriture a eu lieu entre-temps (voir
 * `marquerObsolete`), auquel cas une nouvelle requête repart pour ne pas servir une réponse d'avant l'écriture.
 */
export function charger<T>(cle: string, requete: () => Promise<T>, formaterErreur: (e: unknown) => string, { force = false, fraicheur = fraicheurDe(cle) }: OptionsCharge = {}): Promise<void> {
  if (!force && aJour(lire(cle), fraicheur)) return Promise.resolve();
  const existante = enVol.get(cle);
  if (existante) return existante;

  const numero = (sequences.get(cle) ?? 0) + 1;
  sequences.set(cle, numero);
  const genese = generation;
  ecrire(cle, { chargement: true });

  const promesse = requete()
    .then((donnees) => {
      if (genese !== generation || numero !== sequences.get(cle)) return;
      ecrire(cle, { donnees, erreur: null, cause: null, chargement: false, maj: Date.now() });
      planifierSauvegarde();
    })
    .catch((e: unknown) => {
      if (genese !== generation || numero !== sequences.get(cle)) return;
      // On garde la donnée déjà reçue : mieux vaut un écran un peu ancien qu'un écran vide à cause d'un réseau faible.
      ecrire(cle, { erreur: formaterErreur(e), cause: e, chargement: false });
    })
    .finally(() => {
      if (enVol.get(cle) === promesse) enVol.delete(cle);
    });
  enVol.set(cle, promesse);
  return promesse;
}

/**
 * À appeler après une écriture réussie : tout ce qui est en cache est peut-être périmé. On n'efface rien (l'écran
 * garde ses données), on les marque « à rafraîchir » : chaque écran les redemandera à son prochain affichage. Les
 * requêtes déjà en vol sont abandonnées pour ne pas ranger une réponse antérieure à l'écriture. `prefixes` limite
 * l'effet à certaines ressources quand on sait exactement ce que l'écriture a touché.
 */
export function marquerObsolete(prefixes?: string[]) {
  const concerne = (cle: string) => !prefixes || prefixes.some((p) => cle.startsWith(p));
  for (const [cle, e] of [...entrees]) {
    if (!concerne(cle)) continue;
    // Une requête en vol est abandonnée : on libère son indicateur de chargement (et on prévient les écrans).
    if (e.chargement) ecrire(cle, { maj: 0, chargement: false });
    else entrees.set(cle, { ...e, maj: 0 });
    enVol.delete(cle);
    sequences.set(cle, (sequences.get(cle) ?? 0) + 1);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Sauvegarde sur le téléphone
// ---------------------------------------------------------------------------------------------------------

/**
 * Seules les ressources de consultation sont sauvegardées. Jamais le QR ni la feuille d'appel (valables quelques
 * secondes), ni rien qui touche à un justificatif ou à un mot de passe. Les données sont celles du compte connecté ;
 * elles sont rangées sous son identifiant et effacées à la déconnexion (`viderCache`).
 */
const PERSISTABLE = /^(?:(?:referentiel|notifications|presences\/moi|cahier-de-texte|fiches|enseignant\/ues|delegue\/seances|progression|assiduite-cours)(?:\?|$)|seances\?)/;
// v2 (refonte du 23 déc. 2026) : contenus notionnels, plus de report, classes par parcours et niveau. Une sauvegarde v1
// n'a plus la forme attendue : elle est ignorée.
const CLE_STOCKAGE = "ciras:cache:v2:";
/** Au-delà, une donnée sauvegardée n'est plus affichée à l'ouverture : mieux vaut un squelette qu'une donnée de la veille. */
const AGE_MAX_SAUVEGARDE = 24 * 60 * MINUTE;
/** AsyncStorage (Android) refuse les lignes trop grosses : on garde les plus récentes sous ce plafond. */
const TAILLE_MAX_SAUVEGARDE = 1_000_000;

let portee: string | null = null;
let minuterie: ReturnType<typeof setTimeout> | null = null;

function planifierSauvegarde() {
  if (!portee || minuterie) return;
  // Regroupe les écritures : un écran qui reçoit 5 ressources ne déclenche qu'une seule sauvegarde.
  minuterie = setTimeout(() => {
    minuterie = null;
    void sauvegarder();
  }, 1_500);
}

async function sauvegarder() {
  if (!portee) return;
  const courant = portee;
  const retenues = [...entrees]
    .filter(([cle, e]) => PERSISTABLE.test(cle) && e.donnees !== null && e.maj > 0)
    .sort((a, b) => b[1].maj - a[1].maj);
  const stockage: Record<string, { donnees: unknown; maj: number }> = {};
  let taille = 0;
  for (const [cle, e] of retenues) {
    const poids = JSON.stringify(e.donnees).length;
    if (taille + poids > TAILLE_MAX_SAUVEGARDE) continue;
    taille += poids;
    stockage[cle] = { donnees: e.donnees, maj: e.maj };
  }
  try {
    await AsyncStorage.setItem(CLE_STOCKAGE + courant, JSON.stringify(stockage));
  } catch {
    // Sauvegarde facultative : un disque plein ou un stockage indisponible ne doit jamais gêner l'application.
  }
}

async function restaurer(compte: string) {
  try {
    const brut = await AsyncStorage.getItem(CLE_STOCKAGE + compte);
    if (!brut || portee !== compte) return; // la session a changé pendant la lecture
    const stockage = JSON.parse(brut) as Record<string, { donnees: unknown; maj: number }>;
    const limite = Date.now() - AGE_MAX_SAUVEGARDE;
    for (const [cle, s] of Object.entries(stockage)) {
      // Ne jamais écraser une donnée plus récente déjà arrivée du réseau pendant la lecture.
      if (s.maj > limite && s.maj > lire(cle).maj && PERSISTABLE.test(cle)) ecrire(cle, { donnees: s.donnees, maj: s.maj });
    }
  } catch {
    // Contenu illisible : on repart sans cache sauvegardé.
  }
}

/**
 * Rattache le cache à un compte : appelé à la connexion et à la restauration de la session au démarrage. Si le compte
 * change, la mémoire est vidée (jamais de données d'un compte chez un autre) puis les données sauvegardées du nouveau
 * compte sont rechargées.
 */
export function definirPortee(compte: string | null) {
  if (compte === portee) return;
  if (portee !== null) viderMemoire();
  portee = compte;
  if (compte) void restaurer(compte);
}

function viderMemoire() {
  generation++;
  enVol.clear();
  sequences.clear();
  if (minuterie) clearTimeout(minuterie);
  minuterie = null;
  const touches = [...entrees.keys()];
  entrees.clear();
  touches.forEach((cle) => abonnes.get(cle)?.forEach((rappel) => rappel()));
}

/** Déconnexion : efface la mémoire ET la copie sauvegardée sur le téléphone. */
export function viderCache() {
  const ancien = portee;
  viderMemoire();
  portee = null;
  if (ancien) AsyncStorage.removeItem(CLE_STOCKAGE + ancien).catch(() => {});
}
