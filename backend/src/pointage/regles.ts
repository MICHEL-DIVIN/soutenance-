import { ajouterJours } from "../common/util/dates.js";

/**
 * Règles métier du pointage (CU8 à CU13) - logique pure, aucune dépendance DB/HTTP, portée de
 * `lib/server/regles.ts` + `lib/server/modules/pointage.ts` (partie contrôles) côté Next.js.
 *
 * Le QR est un jeton signé (HMAC, voir `qr-code.ts`) plutôt qu'un jeton aléatoire comparé côté serveur - c'est
 * ce qui permet au mobile enseignant de le générer hors ligne et au serveur de le valider en différé (mode
 * hors ligne, voir `PointageService.scannerDiffere`). Deux contrôles s'ajoutent à la signature : la tranche doit
 * tomber dans la fenêtre officielle de la séance (`qrSigneDansLaFenetre`), et être celle affichée à l'instant
 * du scan (`qrRecentA`) - l'heure du serveur en ligne, l'heure relevée par le téléphone pour un scan différé.
 */

export const DUREE_VALIDITE_QR_MS = 30_000; // durée d'une tranche temporelle (CU9)
const GRACE_QR_MS = 2_000; // tolère un décalage d'horloge de 2s avant le démarrage
export const GRACE_HORLOGE_HORS_LIGNE_MS = 5 * 60_000; // absorbe la dérive d'horloge du téléphone du prof hors ligne, après heureFin
export const MARGE_PRECISION_DEFAUT_M = 10; // marge de tolérance GPS par défaut (CU10), réglable par l'administrateur
export const MARGE_PRECISION_MAX_M = 100; // plus grande marge que l'administrateur peut régler
export const TOLERANCE_DEMARRAGE_MS = 30 * 60_000; // démarrage possible 30 min avant l'heure prévue
export const DELAI_SAISIE_APRES_CLOTURE_MS = 24 * 60 * 60_000; // saisie manuelle jusqu'à 24h après clôture
const PREFIXE_QR = "CIRAS";

// ---------------------------------------------------------------------------------------------------------
// Horaires (combinaison date + heure en Date LOCALE - jamais `new Date("YYYY-MM-DDTHH:MM")`, qui est UTC)
// ---------------------------------------------------------------------------------------------------------

export function combinerDateHeure(date: string, heure: string): Date {
  const [a, m, j] = date.split("-").map(Number);
  const [h, min] = heure.split(":").map(Number);
  return new Date(a, m - 1, j, h, min, 0, 0);
}

/** Démarrage possible de 30 min avant l'heure prévue jusqu'à l'heure de fin (exclue). */
export function dansFenetreDemarrage(seance: { date: string; heureDebut: string; heureFin: string }, maintenant: Date): boolean {
  const debut = combinerDateHeure(seance.date, seance.heureDebut);
  const fin = combinerDateHeure(seance.date, seance.heureFin);
  return maintenant.getTime() >= debut.getTime() - TOLERANCE_DEMARRAGE_MS && maintenant.getTime() < fin.getTime();
}

/** La séance peut-elle encore produire une absence aujourd'hui ? Oui si elle est en cours, ou prévue et pas encore
 * terminée. Une séance prévue dont l'heure de fin est passée n'a pas été assurée (jamais démarrée) : elle ne
 * produira aucune absence et ne doit donc pas retenir le récapitulatif envoyé aux parents (CU19). */
export function seanceEncoreAVenir(seance: { statut: string; date: string; heureFin: string }, maintenant: Date): boolean {
  if (seance.statut === "en_cours") return true;
  return seance.statut === "prevue" && combinerDateHeure(seance.date, seance.heureFin).getTime() > maintenant.getTime();
}

/** Année académique d'une séance : celle de la classe de l'année de son créneau (modèle v7). La séance doit
 * être chargée avec `emploiDuTemps.classeAnnee`. */
export function anneeDeLaSeance(seance: { emploiDuTemps: { classeAnnee?: { anneeId: string } | null } }): string {
  const classeAnnee = seance.emploiDuTemps.classeAnnee;
  if (!classeAnnee) throw new Error("Séance chargée sans la classe de l'année de son créneau (relation emploiDuTemps.classeAnnee).");
  return classeAnnee.anneeId;
}

/** Saisie manuelle (CU11) autorisée pendant la séance, ou jusqu'à 24h après sa clôture - jamais après. */
export function dansFenetreSaisieManuelle(statut: string, horodatageCloture: Date | null, maintenant: Date): boolean {
  if (statut === "en_cours") return true;
  if (statut !== "effectuee" || !horodatageCloture) return false;
  return maintenant.getTime() - horodatageCloture.getTime() <= DELAI_SAISIE_APRES_CLOTURE_MS;
}

// ---------------------------------------------------------------------------------------------------------
// QR dynamique signé (CU9) - compatible génération/validation hors ligne
// ---------------------------------------------------------------------------------------------------------

/** Découpe le temps en tranches globales de 30s ancrées sur l'epoch : deux appareils indépendants (en ligne
 * ou non) calculent la même tranche à un instant donné, sans écriture ni coordination serveur. */
export function trancheTemporelle(instant: Date): number {
  return Math.floor(instant.getTime() / DUREE_VALIDITE_QR_MS);
}

export function instantDeTranche(tranche: number): Date {
  return new Date(tranche * DUREE_VALIDITE_QR_MS);
}

export function construireQRSigne(seanceId: string, tranche: number, hmac: string): string {
  return `${PREFIXE_QR}|${seanceId}|${tranche}:${hmac}`;
}

export function analyserQRSigne(contenu: string): { seanceId: string; tranche: number; hmac: string } | null {
  const parties = contenu.split("|");
  if (parties.length !== 3 || parties[0] !== PREFIXE_QR) return null;
  const [, seanceId, trancheEtHmac] = parties;
  if (!seanceId || !trancheEtHmac) return null;
  const separateur = trancheEtHmac.indexOf(":");
  if (separateur === -1) return null;
  const trancheTexte = trancheEtHmac.slice(0, separateur);
  const hmac = trancheEtHmac.slice(separateur + 1);
  if (!/^\d+$/.test(trancheTexte) || !hmac) return null;
  return { seanceId, tranche: Number(trancheTexte), hmac };
}

/**
 * Vrai si la fenêtre [tranche, tranche + 30s) recoupe la fenêtre officielle de la séance - jamais une fenêtre
 * relative à « maintenant », pour qu'un scan réalisé hors ligne reste valide quelle que soit la durée écoulée
 * avant sa resynchronisation avec le serveur. On compare la fin de la tranche (pas son début) au démarrage :
 * les tranches sont ancrées sur l'epoch, donc le début d'une tranche peut légitimement précéder de plusieurs
 * secondes l'instant réel du démarrage (arrondi au bas de la fenêtre de 30s) sans que le QR soit pour autant
 * antérieur au démarrage.
 */
export function qrSigneDansLaFenetre(tranche: number, horodatageDemarrage: Date, heureFinPrevue: Date): boolean {
  const debut = instantDeTranche(tranche).getTime();
  const fin = debut + DUREE_VALIDITE_QR_MS;
  return fin > horodatageDemarrage.getTime() - GRACE_QR_MS && debut < heureFinPrevue.getTime() + GRACE_HORLOGE_HORS_LIGNE_MS;
}

/** Un QR peut être lu jusqu'à deux tranches après la sienne (au plus 90 s après son apparition) : le temps de
 * viser, d'une connexion lente ou d'un scan juste avant le changement de QR. */
export const TOLERANCE_QR_RETARD_TRANCHES = 2;
/** Un QR généré hors ligne par l'appareil de l'enseignant peut avoir une tranche d'avance si son horloge avance. */
export const TOLERANCE_QR_AVANCE_TRANCHES = 1;

/**
 * Vrai si le QR était affiché à `instant` (aux tolérances près). C'est ce qui le fait expirer : une photo relayée
 * à un absent n'est plus acceptée une minute et demie plus tard. En ligne, `instant` est l'heure du serveur ;
 * pour un scan hors ligne, c'est l'heure du scan relevée par le téléphone (seule disponible).
 */
export function qrRecentA(tranche: number, instant: Date): boolean {
  const ecart = trancheTemporelle(instant) - tranche;
  return ecart >= -TOLERANCE_QR_AVANCE_TRANCHES && ecart <= TOLERANCE_QR_RETARD_TRANCHES;
}

// ---------------------------------------------------------------------------------------------------------
// Géolocalisation / périmètre du campus (CU10)
// ---------------------------------------------------------------------------------------------------------

/** Distance en mètres entre deux points GPS (formule de Haversine). */
export function distanceMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000; // rayon terrestre moyen, en mètres
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** `precision` : marge de tolérance GPS (mètres), plafond de la précision déclarée que l'on déduit de la distance. */
export type Campus = { lat: number; lng: number; rayon: number; precision: number };
export type ResultatGeofence = { ok: true } | { ok: false; distance: number; rayon: number };

/**
 * `campus === null` : périmètre non configuré ou désactivé (`CIRAS_GEOFENCE=off`) - toujours accepté.
 * Sinon, la précision GPS remontée par le téléphone est soustraite à la distance (plafonnée à la marge
 * réglée, `campus.precision`) pour ne pas pénaliser un positionnement imprécis, sans pour autant permettre de
 * déjouer le périmètre en gonflant délibérément la précision déclarée.
 */
export function decisionGeofence(position: { lat: number; lng: number; precision?: number }, campus: Campus | null): ResultatGeofence {
  if (!campus) return { ok: true };
  const distance = distanceMetres(position.lat, position.lng, campus.lat, campus.lng);
  const marge = Math.min(position.precision ?? 0, campus.precision);
  const distanceCorrigee = Math.max(0, distance - marge);
  return distanceCorrigee > campus.rayon ? { ok: false, distance: distanceCorrigee, rayon: campus.rayon } : { ok: true };
}

/** RG24 : une absence reçoit au plus trois dépôts de justificatif (refusés ou retirés compris). */
export const NB_MAX_DEPOTS_JUSTIFICATIF = 3;
/** RG24 : délai pour justifier, compté depuis l'enregistrement de l'absence ou, après un refus, depuis le refus. */
export const DELAI_JUSTIFICATIF_MS = 7 * 24 * 60 * 60_000;

type AbsenceAJustifier = {
  heureValidation: Date;
  statutValidationJustificatif: string | null;
  dateValidationJustificatif: Date | null;
  nbDepotsJustificatif: number;
};

/** Date limite du prochain dépôt : 7 jours après l'absence, ou après le refus du dernier justificatif. */
export function limiteJustificatif(p: AbsenceAJustifier): Date {
  const depart = p.statutValidationJustificatif === "refuse" && p.dateValidationJustificatif ? p.dateValidationJustificatif : p.heureValidation;
  return new Date(depart.getTime() + DELAI_JUSTIFICATIF_MS);
}

/** Ce qu'il reste à l'étudiant : nombre de dépôts et date limite (affichés par le web et le mobile). */
export function etatJustificatif(p: AbsenceAJustifier): { depotsRestants: number; justifiableJusquau: string } {
  return { depotsRestants: Math.max(0, NB_MAX_DEPOTS_JUSTIFICATIF - p.nbDepotsJustificatif), justifiableJusquau: limiteJustificatif(p).toISOString() };
}

/** RG27 : une fiche de cours est soumise au plus trois fois ; ensuite elle ne peut plus être contestée. */
export const NB_MAX_SOUMISSIONS_FICHE = 3;

/** Le délégué rédige la fiche au plus tard 7 jours après la séance : au-delà, il ne se souvient plus du contenu exact. */
export const DELAI_REDACTION_FICHE_JOURS = 7;

/** Vrai tant que la fiche d'une séance peut encore être rédigée ; le septième jour compte en entier. */
export function redactionFicheOuverte(dateSeance: string, jour: string): boolean {
  return jour <= ajouterJours(dateSeance, DELAI_REDACTION_FICHE_JOURS);
}
