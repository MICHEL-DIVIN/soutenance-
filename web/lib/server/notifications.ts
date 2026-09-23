import { definirApresEcriture, ecrire, lire, type Base, type EnvoiSms } from "./db";
import { configurationPasserelle, numeroAutorise, transmettre } from "./passerelle-sms";
import { nouvelId } from "./securite";

// Service de notification (composant de l'architecture) : réalise IEnvoi.
// Un SMS est d'abord enregistré dans la base, dans la même transaction que l'évènement qui le provoque (« en_attente »),
// puis transmis à la passerelle après validation de l'écriture. Une panne du fournisseur ne fait donc jamais échouer
// l'opération métier, et les échecs transitoires sont réessayés par l'ordonnanceur.

const TENTATIVES_MAX = 4;
const DELAIS_REPRISE_MS = [30_000, 2 * 60_000, 10 * 60_000];

/** Met un SMS en file d'attente ; l'expédition part dès que la transaction en cours est validée. */
export function envoyerSms(
  base: Base,
  destinataire: string,
  message: string,
  objet: EnvoiSms["objet"],
  etudiantId: string | null = null
): EnvoiSms {
  const maintenant = new Date().toISOString();
  const envoi: EnvoiSms = {
    id: nouvelId("sms"),
    date: maintenant,
    destinataire,
    message,
    objet,
    etudiantId,
    statut: "en_attente",
    tentatives: 0,
    prochaineTentative: maintenant,
    envoyeLe: null,
    idExterne: null,
    erreur: null,
  };
  base.envois.push(envoi);
  return envoi;
}

/** CU16 : met en file la notification du ou des parents rattachés à l'étudiant. Renvoie le nombre de parents visés. */
export function notifierParents(base: Base, etudiantId: string, message: string, objet: "absence" | "regularisation"): number {
  const parents = base.parents.filter((p) => p.etudiantIds.includes(etudiantId) && p.contact);
  for (const parent of parents) envoyerSms(base, parent.contact, message, objet, etudiantId);
  return parents.length;
}

type Etat = { enCours: Promise<void> | null; avertie: boolean };
const globalCiras = globalThis as unknown as { __cirasSms?: Etat };
const etat = (): Etat => (globalCiras.__cirasSms ??= { enCours: null, avertie: false });

function terminer(id: string, modifier: (envoi: EnvoiSms) => void) {
  ecrire((base) => {
    const envoi = base.envois.find((e) => e.id === id);
    if (envoi) modifier(envoi);
  });
}

async function traiterEnvoi(envoi: EnvoiSms): Promise<void> {
  const config = configurationPasserelle();
  if (!config) {
    if (!etat().avertie) {
      etat().avertie = true;
      console.warn("[sms] Passerelle SMS non configurée (CIRAS_SMS_FOURNISSEUR, CIRAS_SMS_COMPTE, CIRAS_SMS_SECRET…) : aucun SMS ne part. Voir .env.example.");
    }
    // Mode développement : seul le journal du serveur porte le message, jamais une réponse de l'API.
    console.info(`[sms non envoyé → ${envoi.destinataire}] ${envoi.message}`);
    terminer(envoi.id, (e) => Object.assign(e, { statut: "non_configure", erreur: "Passerelle SMS non configurée.", prochaineTentative: null }));
    return;
  }
  if (!numeroAutorise(envoi.destinataire)) {
    terminer(envoi.id, (e) => Object.assign(e, { statut: "bloque", erreur: "Numéro hors de la liste des destinataires autorisés.", prochaineTentative: null }));
    return;
  }
  const resultat = await transmettre(envoi.destinataire, envoi.message, config);
  terminer(envoi.id, (e) => {
    e.tentatives++;
    if (resultat.ok) {
      Object.assign(e, { statut: "envoye", envoyeLe: new Date().toISOString(), idExterne: resultat.idExterne, erreur: null, prochaineTentative: null });
      return;
    }
    e.erreur = resultat.erreur;
    const abandon = resultat.definitif || e.tentatives >= TENTATIVES_MAX;
    e.statut = abandon ? "echec" : "en_attente";
    e.prochaineTentative = abandon ? null : new Date(Date.now() + DELAIS_REPRISE_MS[Math.min(e.tentatives - 1, DELAIS_REPRISE_MS.length - 1)]).toISOString();
  });
  if (!resultat.ok) console.error(`[sms] échec vers ${envoi.destinataire} : ${resultat.erreur}`);
}

async function boucle(): Promise<void> {
  for (;;) {
    const maintenant = new Date().toISOString();
    const suivant = lire((base) => base.envois.find((e) => e.statut === "en_attente" && (e.prochaineTentative ?? "") <= maintenant));
    if (!suivant) return;
    await traiterEnvoi(structuredClone(suivant));
  }
}

/**
 * Transmet à la passerelle les SMS en attente dont l'heure est venue. Une seule expédition tourne à la fois ;
 * la promesse renvoyée est résolue quand plus rien n'est à envoyer, ce qui permet à un traitement d'attendre le résultat.
 */
export function expedier(): Promise<void> {
  const e = etat();
  if (!e.enCours) {
    e.enCours = boucle()
      .catch((erreur) => console.error("[sms]", erreur))
      .finally(() => {
        e.enCours = null;
      });
  }
  return e.enCours;
}

/** État actuel d'un envoi, tel que le voit l'utilisateur qui l'a provoqué. */
export function statutEnvoi(id: string): { destinataire: string; statut: EnvoiSms["statut"]; erreur: string | null } {
  const envoi = lire((base) => base.envois.find((e) => e.id === id));
  return { destinataire: envoi?.destinataire ?? "", statut: envoi?.statut ?? "echec", erreur: envoi?.erreur ?? null };
}

// Dès qu'une écriture validée laisse un SMS en attente, on lance l'expédition sans bloquer la réponse à l'utilisateur.
// Le départ est différé : l'expédition écrit à son tour dans la base et ne doit pas s'emboîter dans la transaction en cours.
definirApresEcriture((base) => {
  const maintenant = new Date().toISOString();
  if (base.envois.some((e) => e.statut === "en_attente" && (e.prochaineTentative ?? "") <= maintenant)) setImmediate(() => void expedier());
});
