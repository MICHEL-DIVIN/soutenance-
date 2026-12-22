import { estTelephoneValide, MESSAGE_FORMAT_TELEPHONE } from "@/lib/telephone";
import type { AssiduiteEtudiant, DossierEtudiant, EtudiantVue, MandatVue } from "@/lib/api-types";
import type { Inscription, RoleBureau, StatutInscription } from "@/lib/domain";
import {
  conflit,
  exigerRole,
  introuvable,
  invalide,
  texte,
  texteOptionnel,
  verifierDate,
  type Contexte,
  type Route,
} from "../contexte";
import { ecrire, lire, type Base, type UtilisateurStocke } from "../db";
import { envoyerSms, expedier, statutEnvoi } from "../notifications";
import { anneeCourante, creneauDe, mandatsEnExercice } from "../regles";
import { nouvelId, normaliserTelephone } from "../securite";
import { etudiantVue, presenceVue } from "../vues";
import { telephoneDejaUtilise } from "./comptes";

const STATUTS_INSCRIPTION: StatutInscription[] = ["actif", "redoublant", "transfere", "abandonne"];

function etudiantOuErreur(base: Base, id: string): UtilisateurStocke {
  const u = base.utilisateurs.find((x) => x.id === id && x.type === "etudiant");
  if (!u) throw introuvable("Étudiant");
  return u;
}

// ---------- Importer la liste des inscriptions ----------

function listerEtudiants(ctx: Contexte): EtudiantVue[] {
  exigerRole(ctx, "scolarite");
  const q = (ctx.query.get("q") ?? "").toLowerCase();
  const classeId = ctx.query.get("classeId");
  return lire((base) =>
    base.utilisateurs
      .filter((u) => u.type === "etudiant")
      .map((u) => etudiantVue(base, u, ctx.aujourdhui))
      .filter((e) => !classeId || e.inscription?.classeId === classeId)
      .filter((e) => !q || `${e.prenom} ${e.nom} ${e.matricule}`.toLowerCase().includes(q))
      .sort((a, b) => a.nom.localeCompare(b.nom))
  );
}

type ParentSaisi = { nom: string; prenom: string; contact: string; lienFiliation: string };

function parentsSaisis(ctx: Contexte): ParentSaisi[] {
  const brut = ctx.corps.parents;
  if (!Array.isArray(brut)) return [];
  return brut
    .map((p) => p as Record<string, unknown>)
    .map((p) => ({
      nom: String(p.nom ?? "").trim(),
      prenom: String(p.prenom ?? "").trim(),
      contact: normaliserTelephone(String(p.contact ?? "")),
      lienFiliation: String(p.lienFiliation ?? "").trim(),
    }))
    .filter((p) => p.nom || p.contact);
}

async function inscrireNouvelEtudiant(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const nom = texte(ctx, "nom");
  const prenom = texte(ctx, "prenom");
  const dateNaissance = texte(ctx, "dateNaissance");
  verifierDate(dateNaissance, "dateNaissance");
  const contact = normaliserTelephone(texte(ctx, "contact"));
  if (!estTelephoneValide(contact)) throw invalide(MESSAGE_FORMAT_TELEPHONE);
  const classeId = texte(ctx, "classeId");
  const dateInscription = texte(ctx, "dateInscription");
  verifierDate(dateInscription, "dateInscription");
  const parents = parentsSaisis(ctx);
  if (parents.some((p) => !p.nom || !p.prenom || !estTelephoneValide(p.contact) || !p.lienFiliation)) {
    throw invalide("Chaque parent doit avoir un nom, un prénom, un lien de filiation et un téléphone valide.");
  }

  const { etudiantId, envoiId } = ecrire((base) => {
    if (!base.classes.some((c) => c.id === classeId)) throw introuvable("Classe");
    const annee = anneeCourante(base, ctx.aujourdhui);
    if (!annee) throw conflit("Aucune année académique n'est configurée.");
    if (telephoneDejaUtilise(base, contact)) throw conflit("Ce numéro de téléphone est déjà associé à un compte.");

    // Première inscription : attribution automatique d'un matricule unique (effet système de l'inscription).
    const prefixe = `CIRAS-${annee.libelle.slice(0, 4)}-`;
    const sequence = Math.max(
      0,
      ...base.utilisateurs.map((u) => (u.type === "etudiant" && u.matricule.startsWith(prefixe) ? Number(u.matricule.slice(prefixe.length)) : 0))
    );
    const matricule = `${prefixe}${String(sequence + 1).padStart(4, "0")}`;
    const etudiant: UtilisateurStocke = {
      id: nouvelId("usr"),
      type: "etudiant",
      identifiant: matricule,
      matricule,
      nom,
      prenom,
      dateNaissance,
      contact,
      dernierAcces: null,
      statutCompte: "en_attente_activation",
      identifiantAppareil: null,
      motDePasseAChanger: false,
      motDePasseHash: null,
    };
    base.utilisateurs.push(etudiant);
    base.inscriptions.push({ id: nouvelId("ins"), etudiantId: etudiant.id, classeId, anneeId: annee.id, dateInscription, statut: "actif" });

    for (const p of parents) {
      const existant = base.parents.find((x) => normaliserTelephone(x.contact) === p.contact);
      if (existant) existant.etudiantIds.push(etudiant.id);
      else base.parents.push({ id: nouvelId("par"), ...p, etudiantIds: [etudiant.id] });
    }

    const sms = `CIRAS : ${prenom} ${nom}, votre matricule est ${matricule}. Activez votre compte dans l'application mobile CIRAS avec ce matricule et ce numéro.`;
    return { etudiantId: etudiant.id, envoiId: envoyerSms(base, contact, sms, "compte", etudiant.id).id };
  });
  // Le matricule figure aussi à l'écran de la Scolarité : un SMS en échec n'empêche pas de le communiquer autrement.
  await expedier();
  const { destinataire, statut, erreur } = statutEnvoi(envoiId);
  return { etudiant: lire((base) => etudiantVue(base, base.utilisateurs.find((u) => u.id === etudiantId)!, ctx.aujourdhui)), sms: { destinataire, statut, erreur } };
}

function dossier(ctx: Contexte): DossierEtudiant {
  exigerRole(ctx, "scolarite");
  return lire((base) => {
    const u = etudiantOuErreur(base, ctx.params.id);
    return {
      ...etudiantVue(base, u, ctx.aujourdhui),
      inscriptions: base.inscriptions
        .filter((i) => i.etudiantId === u.id)
        .map((i) => ({
          id: i.id,
          anneeId: i.anneeId,
          annee: base.annees.find((a) => a.id === i.anneeId)?.libelle ?? "",
          classeId: i.classeId,
          classe: base.classes.find((c) => c.id === i.classeId)?.nom ?? "",
          statut: i.statut,
          dateInscription: i.dateInscription,
        }))
        .sort((a, b) => b.dateInscription.localeCompare(a.dateInscription)),
      mandats: base.bureaux
        .filter((b) => b.etudiantId === u.id)
        .map((b) => ({
          annee: base.annees.find((a) => a.id === b.anneeId)?.libelle ?? "",
          classe: base.classes.find((c) => c.id === b.classeId)?.nom ?? "",
          role: b.role,
          dateElection: b.dateElection,
        })),
      notifications: base.envois
        .filter((e) => e.etudiantId === u.id && (e.objet === "absence" || e.objet === "regularisation"))
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((e) => ({ id: e.id, date: e.date, destinataire: e.destinataire, message: e.message, statut: e.statut, objet: e.objet })),
    };
  });
}

function reinscrire(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const etudiantId = texte(ctx, "etudiantId");
  const classeId = texte(ctx, "classeId");
  const anneeId = texte(ctx, "anneeId");
  const dateInscription = texte(ctx, "dateInscription");
  verifierDate(dateInscription, "dateInscription");
  const statut = (texteOptionnel(ctx, "statut") ?? "actif") as StatutInscription;
  if (!STATUTS_INSCRIPTION.includes(statut)) throw invalide("Statut d'inscription invalide.");
  return ecrire((base) => {
    etudiantOuErreur(base, etudiantId);
    if (!base.classes.some((c) => c.id === classeId)) throw introuvable("Classe");
    if (!base.annees.some((a) => a.id === anneeId)) throw introuvable("Année académique");
    if (base.inscriptions.some((i) => i.etudiantId === etudiantId && i.anneeId === anneeId)) {
      throw conflit("L'étudiant a déjà une inscription pour cette année : modifiez-la plutôt.");
    }
    const inscription: Inscription = { id: nouvelId("ins"), etudiantId, classeId, anneeId, dateInscription, statut };
    base.inscriptions.push(inscription);
    return inscription;
  });
}

function modifierInscription(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const statut = texte(ctx, "statut") as StatutInscription;
  if (!STATUTS_INSCRIPTION.includes(statut)) throw invalide("Statut d'inscription invalide.");
  const classeId = texteOptionnel(ctx, "classeId");
  return ecrire((base) => {
    const inscription = base.inscriptions.find((i) => i.id === ctx.params.id);
    if (!inscription) throw introuvable("Inscription");
    if (classeId) {
      if (!base.classes.some((c) => c.id === classeId)) throw introuvable("Classe");
      inscription.classeId = classeId;
    }
    inscription.statut = statut;
    return inscription;
  });
}

function ajouterParent(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const [parent] = parentsSaisis(ctx.corps.parents ? ctx : { ...ctx, corps: { parents: [ctx.corps] } });
  if (!parent || !parent.nom || !parent.prenom || !parent.lienFiliation || !estTelephoneValide(parent.contact)) {
    throw invalide("Nom, prénom, lien de filiation et téléphone valide sont requis.");
  }
  return ecrire((base) => {
    const u = etudiantOuErreur(base, ctx.params.id);
    const existant = base.parents.find((p) => normaliserTelephone(p.contact) === parent.contact);
    if (existant) {
      if (!existant.etudiantIds.includes(u.id)) existant.etudiantIds.push(u.id);
    } else {
      base.parents.push({ id: nouvelId("par"), ...parent, etudiantIds: [u.id] });
    }
    return etudiantVue(base, u, ctx.aujourdhui);
  });
}

// ---------- CU7 - Désigner le bureau de classe ----------

function listerBureaux(ctx: Contexte): MandatVue[] {
  exigerRole(ctx, "scolarite");
  const classeId = ctx.query.get("classeId");
  return lire((base) => {
    const anneeId = ctx.query.get("anneeId") ?? anneeCourante(base, ctx.aujourdhui)?.id;
    const enExercice = new Set(mandatsEnExercice(base, anneeId).map((m) => m.id));
    return base.bureaux
      .filter((b) => b.anneeId === anneeId && (!classeId || b.classeId === classeId))
      .map((b) => {
        const u = base.utilisateurs.find((x) => x.id === b.etudiantId)!;
        return {
          id: b.id,
          classeId: b.classeId,
          anneeId: b.anneeId,
          role: b.role,
          dateElection: b.dateElection,
          etudiant: { id: u.id, nom: u.nom, prenom: u.prenom, matricule: u.type === "etudiant" ? u.matricule : "" },
          enExercice: enExercice.has(b.id),
        };
      })
      .sort((a, b) => b.dateElection.localeCompare(a.dateElection));
  });
}

function enregistrerElection(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const classeId = texte(ctx, "classeId");
  const etudiantId = texte(ctx, "etudiantId");
  const role = texte(ctx, "role") as RoleBureau;
  if (role !== "delegue" && role !== "sous_delegue") throw invalide("Rôle attendu : délégué ou sous-délégué.");
  const dateElection = texte(ctx, "dateElection");
  verifierDate(dateElection, "dateElection");
  return ecrire((base) => {
    const anneeId = texteOptionnel(ctx, "anneeId") ?? anneeCourante(base, ctx.aujourdhui)?.id;
    if (!anneeId) throw conflit("Aucune année académique n'est configurée.");
    const inscrit = base.inscriptions.some(
      (i) => i.etudiantId === etudiantId && i.classeId === classeId && i.anneeId === anneeId && (i.statut === "actif" || i.statut === "redoublant")
    );
    if (!inscrit) throw conflit("L'étudiant élu doit avoir une inscription active dans cette classe pour l'année.");
    const mandat = { id: nouvelId("bur"), classeId, anneeId, etudiantId, role, dateElection };
    base.bureaux.push(mandat);
    return mandat;
  });
}

// ---------- CU16 - Dossier d'assiduité d'un étudiant ----------

function assiduite(ctx: Contexte): AssiduiteEtudiant {
  exigerRole(ctx, "scolarite");
  const du = ctx.query.get("du");
  const au = ctx.query.get("au");
  return lire((base) => {
    const u = etudiantOuErreur(base, ctx.params.id);
    const anneeId = ctx.query.get("anneeId") ?? anneeCourante(base, ctx.aujourdhui)?.id;
    const annee = base.annees.find((a) => a.id === anneeId);
    const presences = base.presences.filter((p) => {
      if (p.etudiantId !== u.id) return false;
      const seance = base.seances.find((s) => s.id === p.seanceId)!;
      const semestre = base.semestres.find((s) => s.id === creneauDe(base, seance).semestreId);
      if (annee && semestre?.anneeId !== annee.id) return false;
      if (du && seance.date < du) return false;
      if (au && seance.date > au) return false;
      return true;
    });
    const lignes = presences
      .map((p) => presenceVue(base, p))
      .sort((a, b) => (b.seance.date + b.seance.heureDebut).localeCompare(a.seance.date + a.seance.heureDebut));
    const presents = presences.filter((p) => p.statut === "present").length;
    return {
      etudiant: etudiantVue(base, u, ctx.aujourdhui),
      lignes,
      totaux: {
        seances: presences.length,
        presents,
        absents: presences.filter((p) => p.statut === "absent").length,
        justifiees: presences.filter((p) => p.statut === "absent_justifie").length,
        enAttente: presences.filter((p) => p.statutValidationJustificatif === "en_attente").length,
        taux: presences.length ? Math.round((presents / presences.length) * 100) : 100,
      },
      notifications: base.envois
        .filter((e) => e.etudiantId === u.id && (e.objet === "absence" || e.objet === "regularisation"))
        .map((e) => ({ date: e.date, destinataire: e.destinataire, message: e.message, statut: e.statut }))
        .reverse(),
    };
  });
}

export const routesDossier: Route[] = [
  { methode: "GET", motif: "etudiants", traiter: listerEtudiants },
  { methode: "POST", motif: "etudiants", traiter: inscrireNouvelEtudiant },
  { methode: "GET", motif: "etudiants/:id", traiter: dossier },
  { methode: "POST", motif: "etudiants/:id/parents", traiter: ajouterParent },
  { methode: "GET", motif: "etudiants/:id/assiduite", traiter: assiduite },
  { methode: "POST", motif: "inscriptions", traiter: reinscrire },
  { methode: "PATCH", motif: "inscriptions/:id", traiter: modifierInscription },
  { methode: "GET", motif: "bureaux", traiter: listerBureaux },
  { methode: "POST", motif: "bureaux", traiter: enregistrerElection },
];
