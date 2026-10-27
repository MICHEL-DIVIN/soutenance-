import fs from "node:fs";
import path from "node:path";
import type { FeuilleAppel, JustificatifVue, PresenceEtudiantVue, QRCourant } from "@/lib/api-types";
import type { Presence, StatutJustificatif } from "@/lib/domain";
import { heureHM } from "@/lib/dates";
import { DOSSIER_JUSTIFICATIFS } from "../chemins";
import {
  ErreurApi,
  conflit,
  exigerRole,
  exigerUtilisateur,
  interdit,
  introuvable,
  invalide,
  texte,
  type Contexte,
  type Route,
} from "../contexte";
import { ecrire, lire, type Base } from "../db";
import { notifierParents } from "../notifications";
import { cloturerSeance, messageAbsence, renouvelerQR } from "../ordonnanceur";
import { DUREE_VALIDITE_QR_MS, creneauDe, debutDeSeance, enseignantDeSeance, finDeSeance, inscritsDeSeance, libelleSeance } from "../regles";
import { nouvelId } from "../securite";
import { nomComplet, presenceVue, seanceVue } from "../vues";

const TOLERANCE_DEMARRAGE_MS = 30 * 60_000;
const DELAI_SAISIE_APRES_CLOTURE_MS = 24 * 3600_000;
const TAILLE_MAX_JUSTIFICATIF = 5 * 1024 * 1024;
const TYPES_JUSTIFICATIF: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const PREFIXE_QR = "CIRAS";

function seanceDeLEnseignant(base: Base, ctx: Contexte, id: string) {
  const utilisateur = exigerRole(ctx, "enseignant");
  const seance = base.seances.find((s) => s.id === id);
  if (!seance) throw introuvable("Séance");
  if (enseignantDeSeance(base, seance) !== utilisateur.id) {
    throw interdit("Vous n'êtes pas l'enseignant affecté à cette séance.");
  }
  return seance;
}

// CU23 — Démarrer une séance (inclut CU18)
const demarrer = (ctx: Contexte) =>
  ecrire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    if (seance.statut !== "prevue") {
      throw conflit(`Cette séance est déjà ${seance.statut === "en_cours" ? "en cours" : seance.statut === "effectuee" ? "clôturée" : seance.statut}.`);
    }
    const debut = debutDeSeance(seance).getTime();
    const fin = finDeSeance(seance).getTime();
    const maintenant = ctx.maintenant.getTime();
    if (maintenant < debut - TOLERANCE_DEMARRAGE_MS || maintenant >= fin) {
      throw conflit("Une séance se démarre le jour même, à partir de 30 minutes avant son heure de début et avant son heure de fin.");
    }
    seance.statut = "en_cours";
    seance.horodatageDemarrage = ctx.maintenant.toISOString();
    renouvelerQR(seance, ctx.maintenant);
    return seanceVue(base, seance);
  });

// CU18 — QR courant affiché sur la tablette de la salle
function qrCourant(ctx: Contexte): QRCourant {
  const aRenouveler = lire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    return renouvelerQR(structuredClone(seance), ctx.maintenant);
  });
  if (aRenouveler) ecrire((base) => renouvelerQR(seanceDeLEnseignant(base, ctx, ctx.params.id), ctx.maintenant));
  return lire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    const genere = seance.qrGenereA ? new Date(seance.qrGenereA) : null;
    return {
      seanceId: seance.id,
      statut: seance.statut,
      // Backend historique (remplacé par ciras-api/NestJS) : pas de schéma HMAC ici, mode hors ligne (CU18)
      // non supporté sur cette route — champs conservés à null uniquement pour respecter le contrat de type.
      secretSeance: null,
      horodatageDemarrage: seance.horodatageDemarrage ?? null,
      contenu: seance.codeQRCourant ? `${PREFIXE_QR}|${seance.id}|${seance.codeQRCourant}` : null,
      genereA: seance.qrGenereA,
      expireA: genere ? new Date(genere.getTime() + DUREE_VALIDITE_QR_MS).toISOString() : null,
      heureFin: seance.heureFin,
      nbPresents: base.presences.filter((p) => p.seanceId === seance.id && p.statut === "present").length,
      nbInscrits: inscritsDeSeance(base, seance).length,
    };
  });
}

function distanceMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Périmètre de l'établissement (CU17, étape 3). Le contrôle est actif dès que les coordonnées du campus sont renseignées
 * (CIRAS_CAMPUS_LAT et CIRAS_CAMPUS_LNG, rayon CIRAS_CAMPUS_RAYON en mètres, 300 par défaut) ; CIRAS_GEOFENCE=off le suspend.
 */
function perimetreCampus(): { latitude: number; longitude: number; rayon: number } | null {
  const lu = (nom: string) => {
    const brut = process.env[nom]?.trim();
    return brut ? Number(brut) : NaN;
  };
  const latitude = lu("CIRAS_CAMPUS_LAT");
  const longitude = lu("CIRAS_CAMPUS_LNG");
  if (process.env.CIRAS_GEOFENCE === "off" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const rayon = lu("CIRAS_CAMPUS_RAYON");
  return { latitude, longitude, rayon: Number.isFinite(rayon) && rayon > 0 ? rayon : 300 };
}

/** Un GPS d'intérieur est imprécis : on tolère l'incertitude annoncée par le téléphone, plafonnée pour ne pas ouvrir la porte. */
const MARGE_PRECISION_MAX_M = 100;

function nombreOuNull(valeur: unknown): number | null {
  if (typeof valeur === "number") return Number.isFinite(valeur) ? valeur : null;
  if (typeof valeur === "string" && valeur.trim() !== "" && Number.isFinite(Number(valeur))) return Number(valeur);
  return null;
}

// CU17 — Se signaler présent (scan QR), depuis l'application mobile uniquement
function scanner(ctx: Contexte) {
  const etudiant = exigerRole(ctx, "etudiant");
  const contenu = texte(ctx, "qr");
  const identifiantAppareil = texte(ctx, "identifiantAppareil");
  const [prefixe, seanceId, code] = contenu.split("|");
  if (prefixe !== PREFIXE_QR || !seanceId || !code) {
    throw new ErreurApi(400, "Ce QR code n'est pas un QR de séance CIRAS.", "QR_INVALIDE");
  }

  return ecrire((base) => {
    const seance = base.seances.find((s) => s.id === seanceId);
    if (!seance || seance.statut !== "en_cours") {
      throw new ErreurApi(400, "Cette séance n'est pas en cours : le QR n'est plus valide.", "SEANCE_NON_EN_COURS");
    }
    if (!inscritsDeSeance(base, seance).includes(etudiant.id)) {
      throw new ErreurApi(403, "Ce QR correspond à une séance d'une autre classe.", "AUTRE_CLASSE");
    }
    const age = seance.qrGenereA ? ctx.maintenant.getTime() - new Date(seance.qrGenereA).getTime() : Infinity;
    if (code !== seance.codeQRCourant || age > DUREE_VALIDITE_QR_MS + 2_000) {
      throw new ErreurApi(400, "QR expiré : il change toutes les 30 secondes. Scannez le code actuellement affiché.", "QR_EXPIRE");
    }

    const campus = perimetreCampus();
    if (campus) {
      const latitude = nombreOuNull(ctx.corps.latitude);
      const longitude = nombreOuNull(ctx.corps.longitude);
      if (latitude === null || longitude === null) {
        throw new ErreurApi(400, "Activez la localisation du téléphone : elle est nécessaire pour valider votre présence.", "POSITION_REQUISE");
      }
      const marge = Math.min(nombreOuNull(ctx.corps.precision) ?? 0, MARGE_PRECISION_MAX_M);
      if (distanceMetres(latitude, longitude, campus.latitude, campus.longitude) - marge > campus.rayon) {
        throw new ErreurApi(403, "Position hors du périmètre de l'établissement : signalez-vous à l'enseignant.", "HORS_PERIMETRE");
      }
    }

    const compte = base.utilisateurs.find((u) => u.id === etudiant.id)!;
    if (compte.identifiantAppareil && compte.identifiantAppareil !== identifiantAppareil) {
      throw new ErreurApi(403, "Appareil non reconnu : ce compte est associé à un autre téléphone. Rapprochez-vous de la Scolarité.", "APPAREIL_NON_RECONNU");
    }
    // Après une réinitialisation (CU35), le premier scan valide associe le nouvel appareil.
    if (!compte.identifiantAppareil) compte.identifiantAppareil = identifiantAppareil;

    const existante = base.presences.find((p) => p.seanceId === seance.id && p.etudiantId === etudiant.id);
    if (existante?.statut === "present") {
      return { deja: true, seance: seanceVue(base, seance), heureValidation: existante.heureValidation };
    }
    const presence: Presence = existante ?? {
      id: nouvelId("pre"),
      seanceId: seance.id,
      etudiantId: etudiant.id,
      statut: "present",
      heureValidation: heureHM(ctx.maintenant),
      modeValidation: "automatique",
      sansTelephone: false,
      motifJustificatif: null,
      fichierJustificatif: null,
      dateValidationJustificatif: null,
      statutValidationJustificatif: null,
    };
    Object.assign(presence, { statut: "present", modeValidation: "automatique", heureValidation: heureHM(ctx.maintenant) });
    if (!existante) base.presences.push(presence);
    return { deja: false, seance: seanceVue(base, seance), heureValidation: presence.heureValidation };
  });
}

// Feuille d'appel : base de CU6 et de CU19 (liste des inscrits et de leur pointage)
function feuilleAppel(ctx: Contexte): FeuilleAppel {
  return lire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    const presences = base.presences.filter((p) => p.seanceId === seance.id);
    const lignes = inscritsDeSeance(base, seance)
      .map((id) => {
        const u = base.utilisateurs.find((x) => x.id === id)!;
        const p = presences.find((x) => x.etudiantId === id);
        return {
          etudiantId: id,
          nom: u.nom,
          prenom: u.prenom,
          matricule: u.type === "etudiant" ? u.matricule : "",
          presence: p
            ? {
                statut: p.statut,
                modeValidation: p.modeValidation,
                sansTelephone: p.sansTelephone,
                heureValidation: p.heureValidation,
                justificatif: p.statutValidationJustificatif,
              }
            : null,
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom));
    return { seance: seanceVue(base, seance), lignes };
  });
}

// CU6 — Enregistrer manuellement la présence (cas de secours), étendu par CU16
function saisieManuelle(ctx: Contexte) {
  const etudiantId = texte(ctx, "etudiantId");
  const statut = texte(ctx, "statut");
  if (statut !== "present" && statut !== "absent") throw invalide("Statut attendu : present ou absent.");
  const sansTelephone = ctx.corps.sansTelephone ?? false;
  if (typeof sansTelephone !== "boolean") throw invalide("« sansTelephone » doit être un booléen.");
  if (sansTelephone && statut !== "present") throw invalide("« Sans téléphone » ne s'applique qu'à un étudiant présent.");
  return ecrire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    const recente =
      seance.statut === "effectuee" &&
      seance.horodatageCloture !== null &&
      ctx.maintenant.getTime() - new Date(seance.horodatageCloture).getTime() <= DELAI_SAISIE_APRES_CLOTURE_MS;
    if (seance.statut !== "en_cours" && !recente) {
      throw conflit("La saisie de secours n'est possible que pendant la séance ou dans les 24 heures qui suivent sa clôture.");
    }
    if (!inscritsDeSeance(base, seance).includes(etudiantId)) throw invalide("Cet étudiant n'est pas inscrit dans la classe de la séance.");
    const existante = base.presences.find((p) => p.seanceId === seance.id && p.etudiantId === etudiantId);
    if (existante?.statut === "absent_justifie") {
      throw conflit("Cette absence a été régularisée par la Scolarité : elle ne peut plus être modifiée.");
    }
    const etaitAbsent = existante?.statut === "absent";
    const presence: Presence = existante ?? {
      id: nouvelId("pre"),
      seanceId: seance.id,
      etudiantId,
      statut: "absent",
      heureValidation: "",
      modeValidation: "manuel",
      sansTelephone: false,
      motifJustificatif: null,
      fichierJustificatif: null,
      dateValidationJustificatif: null,
      statutValidationJustificatif: null,
    };
    Object.assign(presence, { statut, modeValidation: "manuel", sansTelephone, heureValidation: heureHM(ctx.maintenant) });
    if (!existante) base.presences.push(presence);
    let parentsNotifies = 0;
    if (statut === "absent" && !etaitAbsent) {
      parentsNotifies = notifierParents(base, etudiantId, messageAbsence(base, presence, seance), "absence");
    }
    return { ok: true, parentsNotifies };
  });
}

// CU19 — Clôturer manuellement une séance, étendu par CU16
const cloturer = (ctx: Contexte) =>
  ecrire((base) => {
    const seance = seanceDeLEnseignant(base, ctx, ctx.params.id);
    if (seance.statut !== "en_cours") throw conflit("Seule une séance en cours peut être clôturée.");
    const absences = cloturerSeance(base, seance, ctx.maintenant);
    return { seance: seanceVue(base, seance), absencesCreees: absences.length };
  });

// CU3 — Consulter ses présences
function mesPresences(ctx: Contexte): PresenceEtudiantVue[] {
  const etudiant = exigerRole(ctx, "etudiant");
  return lire((base) =>
    base.presences
      .filter((p) => p.etudiantId === etudiant.id)
      .map((p) => presenceVue(base, p))
      .sort((a, b) => (b.seance.date + b.seance.heureDebut).localeCompare(a.seance.date + a.seance.heureDebut))
  );
}

// CU4 — Justifier une absence (extension de CU3)
async function justifier(ctx: Contexte) {
  const etudiant = exigerRole(ctx, "etudiant");
  const motif = texte(ctx, "motif");
  const fichier = ctx.formulaire?.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0) throw invalide("Joignez une pièce justificative.");
  const extension = TYPES_JUSTIFICATIF[fichier.type];
  if (!extension) throw invalide("Formats acceptés : PDF, JPEG, PNG ou WebP.");
  if (fichier.size > TAILLE_MAX_JUSTIFICATIF) throw invalide("La pièce jointe ne doit pas dépasser 5 Mo.");

  const presenceId = ctx.params.id;
  lire((base) => verifierJustifiable(base, presenceId, etudiant.id));

  const nomFichier = `${presenceId}-${ctx.maintenant.getTime()}.${extension}`;
  fs.mkdirSync(DOSSIER_JUSTIFICATIFS, { recursive: true });
  fs.writeFileSync(path.join(DOSSIER_JUSTIFICATIFS, nomFichier), Buffer.from(await fichier.arrayBuffer()));

  return ecrire((base) => {
    const presence = verifierJustifiable(base, presenceId, etudiant.id);
    presence.motifJustificatif = motif;
    presence.fichierJustificatif = nomFichier;
    presence.statutValidationJustificatif = "en_attente";
    presence.dateValidationJustificatif = null;
    return presenceVue(base, presence);
  });
}

function verifierJustifiable(base: Base, presenceId: string, etudiantId: string): Presence {
  const presence = base.presences.find((p) => p.id === presenceId);
  if (!presence || presence.etudiantId !== etudiantId) throw introuvable("Absence");
  if (presence.statut !== "absent") throw conflit("Seule une absence non justifiée peut faire l'objet d'une justification.");
  if (presence.statutValidationJustificatif === "en_attente" || presence.statutValidationJustificatif === "valide") {
    throw conflit("Une justification est déjà en cours de traitement pour cette absence.");
  }
  return presence;
}

// CU14 — Valider un justificatif d'absence
function listerJustificatifs(ctx: Contexte): JustificatifVue[] {
  exigerRole(ctx, "scolarite");
  const statut = ctx.query.get("statut") as StatutJustificatif | "tous" | null;
  return lire((base) =>
    base.presences
      .filter((p) => p.statutValidationJustificatif !== null && (!statut || statut === "tous" || p.statutValidationJustificatif === statut))
      .map((p) => {
        const seance = base.seances.find((s) => s.id === p.seanceId)!;
        const u = base.utilisateurs.find((x) => x.id === p.etudiantId)!;
        return {
          presenceId: p.id,
          etudiant: { id: u.id, nom: u.nom, prenom: u.prenom, matricule: u.type === "etudiant" ? u.matricule : "" },
          classe: base.classes.find((c) => c.id === creneauDe(base, seance).classeId)?.nom ?? "",
          seance: { id: seance.id, date: seance.date, heureDebut: seance.heureDebut, heureFin: seance.heureFin, ue: libelleSeance(base, seance) },
          motif: p.motifJustificatif ?? "",
          fichier: p.fichierJustificatif ? `/api/fichiers/justificatifs/${p.id}` : null,
          fichiers: p.fichierJustificatif ? [{ id: p.id, url: `/api/fichiers/justificatifs/${p.id}` }] : [],
          motifRefus: null,
          statut: p.statutValidationJustificatif!,
          dateValidation: p.dateValidationJustificatif,
        };
      })
      .sort((a, b) => (a.statut === "en_attente" ? -1 : 0) - (b.statut === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date))
  );
}

function statuer(ctx: Contexte) {
  exigerRole(ctx, "scolarite");
  const decision = texte(ctx, "decision");
  if (decision !== "valider" && decision !== "refuser") throw invalide("Décision attendue : valider ou refuser.");
  return ecrire((base) => {
    const presence = base.presences.find((p) => p.id === ctx.params.id);
    if (!presence) throw introuvable("Justificatif");
    if (presence.statutValidationJustificatif !== "en_attente") throw conflit("Ce justificatif a déjà été traité.");
    presence.dateValidationJustificatif = ctx.aujourdhui;
    let parentsNotifies = 0;
    if (decision === "valider") {
      presence.statutValidationJustificatif = "valide";
      presence.statut = "absent_justifie";
      const seance = base.seances.find((s) => s.id === presence.seanceId)!;
      const etudiant = base.utilisateurs.find((u) => u.id === presence.etudiantId);
      parentsNotifies = notifierParents(
        base,
        presence.etudiantId,
        `CIRAS : l'absence de ${etudiant?.prenom} ${etudiant?.nom} au cours ${libelleSeance(base, seance)} du ${seance.date} a été justifiée.`,
        "regularisation"
      );
    } else {
      presence.statutValidationJustificatif = "refuse";
    }
    return { ok: true, parentsNotifies, etudiant: nomComplet(base, presence.etudiantId) };
  });
}

const TYPES_PAR_EXTENSION: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

function fichierJustificatif(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  const presence = lire((base) => base.presences.find((p) => p.id === ctx.params.id));
  if (!presence?.fichierJustificatif) throw introuvable("Pièce justificative");
  if (!ctx.roles.includes("scolarite") && presence.etudiantId !== utilisateur.id) throw interdit();
  const nom = path.basename(presence.fichierJustificatif);
  const chemin = path.join(DOSSIER_JUSTIFICATIFS, nom);
  if (!fs.existsSync(chemin)) throw introuvable("Pièce justificative");
  const extension = nom.split(".").pop() ?? "";
  return new Response(fs.readFileSync(chemin), {
    headers: {
      "Content-Type": TYPES_PAR_EXTENSION[extension] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="justificatif-${presence.id}.${extension}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

export const routesPointage: Route[] = [
  { methode: "POST", motif: "seances/:id/demarrage", traiter: demarrer },
  { methode: "GET", motif: "seances/:id/qr", traiter: qrCourant },
  { methode: "POST", motif: "pointage/scan", traiter: scanner },
  { methode: "GET", motif: "seances/:id/appel", traiter: feuilleAppel },
  { methode: "POST", motif: "seances/:id/presences", traiter: saisieManuelle },
  { methode: "POST", motif: "seances/:id/cloture", traiter: cloturer },
  { methode: "GET", motif: "presences/moi", traiter: mesPresences },
  { methode: "POST", motif: "presences/:id/justificatif", traiter: justifier },
  { methode: "GET", motif: "justificatifs", traiter: listerJustificatifs },
  { methode: "POST", motif: "presences/:id/decision", traiter: statuer },
  { methode: "GET", motif: "fichiers/justificatifs/:id", traiter: fichierJustificatif },
];
