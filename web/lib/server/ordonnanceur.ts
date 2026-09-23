import type { Presence, Seance } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";
import type { Base } from "./db";
import { notifierParents } from "./notifications";
import { DUREE_VALIDITE_QR_MS, finDeSeance, libelleSeance, materialiserAbsences } from "./regles";
import { codeQR } from "./securite";

export function messageAbsence(base: Base, presence: Presence, seance: Seance): string {
  const etudiant = base.utilisateurs.find((u) => u.id === presence.etudiantId);
  return `CIRAS : ${etudiant?.prenom ?? ""} ${etudiant?.nom ?? ""} a été absent(e) au cours ${libelleSeance(base, seance)} du ${formatDateLongue(seance.date).toLowerCase()} (${seance.heureDebut}-${seance.heureFin}).`;
}

/** CU18 : renouvelle le code courant s'il a plus de 30 secondes. */
export function renouvelerQR(seance: Seance, maintenant: Date): boolean {
  if (seance.statut !== "en_cours") return false;
  const genere = seance.qrGenereA ? new Date(seance.qrGenereA).getTime() : 0;
  if (seance.codeQRCourant && maintenant.getTime() - genere < DUREE_VALIDITE_QR_MS) return false;
  seance.codeQRCourant = codeQR();
  seance.qrGenereA = maintenant.toISOString();
  return true;
}

/** Clôture commune à CU19 (manuelle) et CU28 (automatique) : mêmes effets, étendue par CU16. */
export function cloturerSeance(base: Base, seance: Seance, maintenant: Date): Presence[] {
  seance.statut = "effectuee";
  seance.horodatageCloture = maintenant.toISOString();
  seance.codeQRCourant = null;
  seance.qrGenereA = null;
  const absences = materialiserAbsences(base, seance, maintenant);
  for (const absence of absences) notifierParents(base, absence.etudiantId, messageAbsence(base, absence, seance), "absence");
  return absences;
}

/** Vrai si une séance en cours a atteint son heure de fin (CU28) : évite toute écriture inutile. */
export function clotureAutomatiqueRequise(base: Base, maintenant: Date = new Date()): boolean {
  return base.seances.some((s) => s.statut === "en_cours" && finDeSeance(s).getTime() <= maintenant.getTime());
}

/** Acteur Système : rotation du QR (CU18) et clôture à l'heure de fin (CU28). Renvoie vrai si la base a changé. */
export function executerOrdonnanceur(base: Base, maintenant: Date = new Date()): boolean {
  let modifie = false;
  for (const seance of base.seances) {
    if (seance.statut !== "en_cours") continue;
    if (finDeSeance(seance).getTime() <= maintenant.getTime()) {
      cloturerSeance(base, seance, finDeSeance(seance));
      modifie = true;
    } else if (renouvelerQR(seance, maintenant)) {
      modifie = true;
    }
  }
  return modifie;
}
