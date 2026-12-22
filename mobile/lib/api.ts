import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { AppState, Share } from "react-native";
import * as Print from "expo-print";
import { useFocusEffect } from "expo-router";
import { abonner, charger, definirDonnees, lire, marquerObsolete, fraicheurDe, type EntreeCache } from "./cache";
import { API_URL } from "./config";
import { formatJour, dateISO } from "./dates";
import { analyserCsv, TITRE_ETAT, versHtml } from "./export";
import { natureDepuisStatut, type NatureErreur } from "./erreurs";
import { signalerResultatReseau } from "./reseau";
import { fermerSession, tokenCourant } from "./session";

/** Messages montrés tels quels aux utilisateurs : jamais d'adresse de serveur ni de détail technique. */
const MESSAGE_RESEAU = "Connexion impossible. Vérifiez votre connexion internet puis réessayez.";
const MESSAGE_INDISPONIBLE = "Le service est momentanément indisponible. Réessayez dans un instant.";

export class ErreurApi extends Error {
  constructor(
    message: string,
    public statut: number,
    public code?: string
  ) {
    super(message);
  }
}

type Options = { methode?: "GET" | "POST" | "PATCH" | "DELETE"; corps?: unknown; formulaire?: FormData };

/** Délai maximal d'une requête : sans lui, un serveur qui ne répond pas laisse l'écran en chargement indéfiniment. */
const DELAI_REQUETE_MS = 25_000;
/** L'envoi d'un fichier (justificatif) sur une connexion mobile lente peut légitimement être plus long. */
const DELAI_ENVOI_MS = 90_000;
/** Écritures qui ne changent rien à ce que les écrans affichent : elles ne doivent pas invalider le cache. */
const SANS_EFFET_SUR_LE_CACHE = /^(?:notifications\/push-token|auth\/|assistant\/)/;

export async function api<T>(chemin: string, { methode = "GET", corps, formulaire }: Options = {}): Promise<T> {
  const token = tokenCourant();
  const entetes: Record<string, string> = { Accept: "application/json" };
  if (token) entetes.Authorization = `Bearer ${token}`;
  if (corps !== undefined) entetes["Content-Type"] = "application/json";

  const annulation = new AbortController();
  const minuteur = setTimeout(() => annulation.abort(), formulaire ? DELAI_ENVOI_MS : DELAI_REQUETE_MS);
  const echecReseau = (erreur: unknown) => {
    signalerResultatReseau(false);
    // L'utilisateur ne voit que « Connexion impossible » ; en développement, la vraie cause va dans le terminal
    // d'Expo (c'est ainsi qu'un formulaire mal formé, rejeté par expo/fetch avant tout envoi, a pu être trouvé).
    if (__DEV__) console.warn(`[api] ${methode} ${chemin} : échec avant toute réponse du serveur`, erreur);
    return new ErreurApi(MESSAGE_RESEAU, 0, "RESEAU");
  };

  try {
    let reponse: Response;
    try {
      reponse = await fetch(`${API_URL}/${chemin.replace(/^\//, "")}`, {
        method: methode,
        headers: entetes,
        body: formulaire ?? (corps !== undefined ? JSON.stringify(corps) : undefined),
        signal: annulation.signal,
      });
      signalerResultatReseau(true); // une réponse HTTP, même en erreur, prouve que le réseau fonctionne
    } catch (erreur) {
      throw echecReseau(erreur);
    }

    let donnees: { code?: string; erreur?: string } | null = null;
    if ((reponse.headers.get("content-type") ?? "").includes("application/json")) {
      try {
        donnees = await reponse.json();
      } catch (erreur) {
        throw echecReseau(erreur); // coupure ou délai pendant la lecture du corps
      }
    }
    if (!reponse.ok) {
      const code = donnees?.code as string | undefined;
      if (reponse.status === 401 && code === "NON_AUTHENTIFIE" && token) fermerSession();
      // Pas de corps JSON : ce n'est pas notre API qui répond (hébergeur en cours de démarrage, passerelle, panne).
      const indisponible = donnees === null && [502, 503, 504].includes(reponse.status);
      throw new ErreurApi(donnees?.erreur ?? (indisponible ? MESSAGE_INDISPONIBLE : "Une erreur est survenue."), reponse.status, code);
    }

    // Une écriture réussie rend le cache douteux. Marquer lues les notifications ne touche que les notifications.
    if (methode !== "GET" && !SANS_EFFET_SUR_LE_CACHE.test(chemin)) marquerObsolete(chemin === "notifications/lues" ? ["notifications"] : undefined);
    return donnees as T;
  } finally {
    clearTimeout(minuteur);
  }
}

/** Seuls nos propres messages sont montrés : une erreur inattendue (JavaScript, module natif…) reste générique. */
export const messageErreur = (e: unknown) => (e instanceof ErreurApi ? e.message : "Une erreur est survenue.");

/** Nature de l'erreur (réseau, session, 404…) : elle choisit l'écran d'erreur à montrer (voir `lib/erreurs.ts`). */
export const natureErreur = (e: unknown): NatureErreur => (e instanceof ErreurApi ? natureDepuisStatut(e.statut, e.code) : "inattendue");

export type FormatExport = "csv" | "pdf";

/**
 * CU24 - Exporter un état consulté. L'API reconstruit l'état sur le périmètre demandé (CSV) ; on le confie ensuite à la feuille
 * de partage du téléphone (CSV) ou à l'impression du système, qui permet d'enregistrer en PDF.
 */
export async function exporterEtat(parametres: Record<string, string | null | undefined>, format: FormatExport = "csv"): Promise<void> {
  const token = tokenCourant();
  const requete = new URLSearchParams(Object.entries(parametres).filter((e): e is [string, string] => !!e[1])).toString();
  let reponse: Response;
  try {
    reponse = await fetch(`${API_URL}/export?${requete}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ErreurApi(MESSAGE_RESEAU, 0, "RESEAU");
  }
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => null);
    throw new ErreurApi(donnees?.erreur ?? "Export impossible.", reponse.status, donnees?.code);
  }
  const csv = (await reponse.text()).replace(/^\uFEFF/, "");
  if (format === "csv") {
    const nom = reponse.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "export.csv";
    await Share.share({ title: nom, message: csv });
    return;
  }
  const maintenant = new Date();
  const edition = `${formatJour(dateISO(maintenant))} à ${String(maintenant.getHours()).padStart(2, "0")}:${String(maintenant.getMinutes()).padStart(2, "0")}`;
  await Print.printAsync({ html: versHtml(TITRE_ETAT[parametres.etat ?? ""] ?? "État CIRAS", analyserCsv(csv), edition) });
}

/**
 * Ressource de l'API lue depuis le cache (`lib/cache.ts`).
 *
 *  - Une donnée déjà connue s'affiche immédiatement ; si elle est trop vieille pour sa ressource (voir
 *    `fraicheurDe`), elle est rafraîchie en arrière-plan au retour sur l'écran, sans repasser par un squelette.
 *  - Avec `intervalleMs`, la ressource est redemandée à cette cadence tant que l'écran est affiché ET que
 *    l'application est au premier plan, et revalidée à chaque ouverture.
 *  - `recharger()` force une requête (pull-to-refresh, après une action) ; les écrans qui lisent la même ressource
 *    la reçoivent en même temps, sans requête supplémentaire.
 *  - `chemin = null` désactive la ressource (`donnees` vaut alors `null`).
 */
export function useApi<T>(chemin: string | null, intervalleMs?: number) {
  const cle = chemin ?? "";
  const abonnement = useCallback((rappel: () => void) => abonner(cle, rappel), [cle]);
  const entree = useSyncExternalStore(abonnement, () => lire<T>(cle)) as EntreeCache<T>;
  const affiche = useRef(false); // l'écran est-il celui qui a le focus ?

  const requete = useCallback(() => api<T>(chemin as string), [chemin]);
  const recharger = useCallback(async () => {
    if (chemin) await charger(chemin, requete, messageErreur, { force: true });
  }, [chemin, requete]);

  useFocusEffect(
    useCallback(() => {
      if (!chemin) return;
      affiche.current = true;
      // Avec un sondage, la donnée en cache sert d'affichage initial mais est toujours revalidée à l'ouverture.
      void charger(chemin, requete, messageErreur, { fraicheur: intervalleMs ? 0 : fraicheurDe(chemin) });
      const id = intervalleMs
        ? setInterval(() => {
            if (AppState.currentState === "active") void charger(chemin, requete, messageErreur, { force: true });
          }, intervalleMs)
        : null;
      return () => {
        affiche.current = false;
        if (id) clearInterval(id);
      };
    }, [chemin, requete, intervalleMs])
  );

  // Retour de l'application au premier plan : l'écran visible se met à jour si sa donnée a vieilli en arrière-plan.
  useEffect(() => {
    if (!chemin) return;
    const abo = AppState.addEventListener("change", (etat) => {
      if (etat === "active" && affiche.current) void charger(chemin, requete, messageErreur, { fraicheur: intervalleMs ? 0 : fraicheurDe(chemin) });
    });
    return () => abo.remove();
  }, [chemin, requete, intervalleMs]);

  const setDonnees = useCallback(
    (valeur: T | null | ((avant: T | null) => T | null)) => {
      if (!chemin) return;
      const avant = lire<T>(chemin).donnees;
      definirDonnees(chemin, typeof valeur === "function" ? (valeur as (a: T | null) => T | null)(avant) : valeur);
    },
    [chemin]
  );

  const nature = entree.erreur ? natureErreur(entree.cause) : null;
  return { donnees: entree.donnees, erreur: entree.erreur, nature, chargement: entree.chargement, recharger, setDonnees };
}
