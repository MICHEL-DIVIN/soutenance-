import type { EmploiDuTemps, FicheDeCours, Presence, Seance } from "@/lib/domain";
import type { CreneauVue, EnseignantRef, EtudiantVue, FicheVue, PresenceEtudiantVue, SeanceVue } from "@/lib/api-types";
import type { Base, UtilisateurStocke } from "./db";
import { referenceSignature } from "./signature-serveur";
import { anneeCourante, creneauDe, enseignantDeSeance, finDeSeance, inscritsDeSeance, salleDeSeance } from "./regles";

export function nomComplet(base: Base, utilisateurId: string | null | undefined): string {
  const u = base.utilisateurs.find((x) => x.id === utilisateurId);
  return u ? `${u.prenom} ${u.nom}` : "-";
}

export function enseignantRef(u: UtilisateurStocke): EnseignantRef {
  if (u.type !== "enseignant") throw new Error("Pas un enseignant");
  return { id: u.id, nom: u.nom, prenom: u.prenom, matricule: u.matricule, specialite: u.specialite, statutCompte: u.statutCompte };
}

export function seanceVue(base: Base, seance: Seance): SeanceVue {
  const edt = creneauDe(base, seance);
  const ue = base.ues.find((u) => u.id === edt.ueId);
  const classe = base.classes.find((c) => c.id === edt.classeId);
  const salleId = salleDeSeance(base, seance);
  const salle = base.salles.find((s) => s.id === salleId);
  const enseignantId = enseignantDeSeance(base, seance);
  const presences = base.presences.filter((p) => p.seanceId === seance.id);
  const fiche = base.fiches.find((f) => f.seanceId === seance.id);
  const origine = seance.reportDeId ? base.seances.find((s) => s.id === seance.reportDeId) : null;
  const report = seance.statut === "reportee" ? base.seances.find((s) => s.reportDeId === seance.id) : null;
  return {
    id: seance.id,
    emploiDuTempsId: edt.id,
    date: seance.date,
    heureDebut: seance.heureDebut,
    heureFin: seance.heureFin,
    statut: seance.statut,
    ue: { id: ue?.id ?? "", code: ue?.code ?? "", nom: ue?.nom ?? "" },
    classe: { id: classe?.id ?? "", nom: classe?.nom ?? "" },
    salle: { id: salle?.id ?? "", nom: salle?.nom ?? "", exceptionnelle: seance.salleId !== null },
    enseignant: { id: enseignantId, nom: nomComplet(base, enseignantId) },
    titulaire: { id: edt.enseignantId, nom: nomComplet(base, edt.enseignantId) },
    remplacant: seance.remplacantId ? { id: seance.remplacantId, nom: nomComplet(base, seance.remplacantId) } : null,
    reportDe: origine ? { id: origine.id, date: origine.date, heureDebut: origine.heureDebut } : null,
    reporteeVers: report ? { id: report.id, date: report.date, heureDebut: report.heureDebut } : null,
    horodatageDemarrage: seance.horodatageDemarrage,
    horodatageCloture: seance.horodatageCloture,
    clotureAutomatique: seance.horodatageCloture !== null && new Date(seance.horodatageCloture).getTime() === finDeSeance(seance).getTime(),
    fiche: fiche ? { id: fiche.id, statut: fiche.statutSignature } : null,
    nbInscrits: inscritsDeSeance(base, seance).length,
    nbPresents: presences.filter((p) => p.statut === "present").length,
    nbAbsents: presences.filter((p) => p.statut !== "present").length,
  };
}

export function creneauVue(base: Base, edt: EmploiDuTemps): CreneauVue {
  const ue = base.ues.find((u) => u.id === edt.ueId);
  const classe = base.classes.find((c) => c.id === edt.classeId);
  const salle = base.salles.find((s) => s.id === edt.salleId);
  return {
    ...edt,
    ue: { id: edt.ueId, code: ue?.code ?? "", nom: ue?.nom ?? "" },
    classe: { id: edt.classeId, nom: classe?.nom ?? "" },
    salle: { id: edt.salleId, nom: salle?.nom ?? "", capacite: salle?.capacite ?? 0 },
    enseignant: { id: edt.enseignantId, nom: nomComplet(base, edt.enseignantId) },
  };
}

export function etudiantVue(base: Base, u: UtilisateurStocke, aujourdhui: string): EtudiantVue {
  if (u.type !== "etudiant") throw new Error("Pas un étudiant");
  const annee = anneeCourante(base, aujourdhui);
  const inscription =
    base.inscriptions.find((i) => i.etudiantId === u.id && i.anneeId === annee?.id) ??
    [...base.inscriptions].filter((i) => i.etudiantId === u.id).sort((a, b) => b.dateInscription.localeCompare(a.dateInscription))[0];
  return {
    id: u.id,
    matricule: u.matricule,
    nom: u.nom,
    prenom: u.prenom,
    dateNaissance: u.dateNaissance,
    contact: u.contact,
    statutCompte: u.statutCompte,
    dernierAcces: u.dernierAcces,
    appareilAssocie: u.identifiantAppareil !== null,
    aPhoto: false, // ancien serveur JSON (inutilisé) : pas de photo d'identité
    inscription: inscription
      ? {
          id: inscription.id,
          classeId: inscription.classeId,
          classe: base.classes.find((c) => c.id === inscription.classeId)?.nom ?? "",
          statut: inscription.statut,
          dateInscription: inscription.dateInscription,
        }
      : null,
    parents: base.parents
      .filter((p) => p.etudiantIds.includes(u.id))
      .map((p) => ({ id: p.id, nom: p.nom, prenom: p.prenom, contact: p.contact, lienFiliation: p.lienFiliation })),
  };
}

export function presenceVue(base: Base, presence: Presence): PresenceEtudiantVue {
  const seance = base.seances.find((s) => s.id === presence.seanceId)!;
  return {
    id: presence.id,
    seance: seanceVue(base, seance),
    statut: presence.statut,
    modeValidation: presence.modeValidation,
    sansTelephone: presence.sansTelephone,
    heureValidation: presence.heureValidation,
    motifJustificatif: presence.motifJustificatif,
    fichierJustificatif: presence.fichierJustificatif ? `/api/fichiers/justificatifs/${presence.id}` : null,
    fichiers: presence.fichierJustificatif ? [{ id: presence.id, url: `/api/fichiers/justificatifs/${presence.id}` }] : [],
    motifRefus: null,
    statutValidationJustificatif: presence.statutValidationJustificatif,
    dateValidationJustificatif: presence.dateValidationJustificatif,
  };
}

export function ficheVue(base: Base, fiche: FicheDeCours): FicheVue {
  const seance = base.seances.find((s) => s.id === fiche.seanceId)!;
  return {
    id: fiche.id,
    seance: seanceVue(base, seance),
    redacteur: { id: fiche.redacteurId, nom: nomComplet(base, fiche.redacteurId) },
    signataire: { id: fiche.signataireId, nom: nomComplet(base, fiche.signataireId) },
    contenuTraite: fiche.contenuTraite,
    remarques: fiche.remarques,
    dateSaisie: fiche.dateSaisie,
    dateSignature: fiche.dateSignature,
    statutSignature: fiche.statutSignature,
    motifContestation: fiche.motifContestation,
    chapitres: fiche.chapitreIds.map((id) => ({ id, titre: base.chapitres.find((c) => c.id === id)?.titre ?? "Chapitre supprimé" })),
    signature: fiche.signature ?? null,
    referenceSignature: referenceSignature(fiche.empreinteSignature),
  };
}
