import type { CahierEntree, ChapitreProgression, FicheVue, LigneAvancement, ProgressionUE, SeanceVue, StatutProgression } from "@/lib/api-types";
import type { Chapitre, FicheDeCours, Seance } from "@/lib/domain";
import type { SignatureManuscrite } from "@/lib/signature";
import { minutes } from "@/lib/dates";
import {
  conflit,
  exigerRole,
  interdit,
  introuvable,
  invalide,
  listeTextes,
  texte,
  type Contexte,
  type Route,
} from "../contexte";
import { erreurSignature } from "@/lib/signature";
import { ecrire, lire, type Base } from "../db";
import { anneeCourante, classeActuelle, creneauDe, enseignantDeSeance, mandatActif } from "../regles";
import { nouvelId } from "../securite";
import { empreinteSignature, signatureNettoyee } from "../signature-serveur";
import { ficheVue, nomComplet, seanceVue } from "../vues";

// ---------- Progression dérivée (/statutProgression, jamais saisie) ----------

type Perimetre = { ueId: string; classeIds?: string[]; du?: string | null; au?: string | null };

function seancesDuPerimetre(base: Base, p: Perimetre): Seance[] {
  return base.seances.filter((s) => {
    const edt = creneauDe(base, s);
    if (edt.ueId !== p.ueId || edt.statut !== "publie") return false;
    if (p.classeIds && !p.classeIds.includes(edt.classeId)) return false;
    if (p.du && s.date < p.du) return false;
    if (p.au && s.date > p.au) return false;
    return true;
  });
}

function feuilles(base: Base, ueId: string): Chapitre[] {
  const chapitres = base.chapitres.filter((c) => c.ueId === ueId);
  const parcours = (parentId: string | null): Chapitre[] =>
    chapitres
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.ordre - b.ordre)
      .flatMap((c) => {
        const enfants = parcours(c.id);
        return enfants.length ? enfants : [c];
      });
  return parcours(null);
}

export function calculerProgression(base: Base, p: Perimetre): ProgressionUE {
  const ue = base.ues.find((u) => u.id === p.ueId)!;
  const seances = seancesDuPerimetre(base, p);
  const effectuees = seances.filter((s) => s.statut === "effectuee");
  const fiches = base.fiches.filter((f) => seances.some((s) => s.id === f.seanceId));
  const signees = fiches.filter((f) => f.statutSignature === "signe");
  const resteAPlanifier = seances.some((s) => s.statut === "prevue" || s.statut === "en_cours");

  const ordreFeuilles = feuilles(base, ue.id);
  const referencesPar = new Map<string, FicheDeCours[]>();
  for (const fiche of signees) {
    for (const chapitreId of fiche.chapitreIds) referencesPar.set(chapitreId, [...(referencesPar.get(chapitreId) ?? []), fiche]);
  }
  const positionMax = Math.max(-1, ...ordreFeuilles.map((c, i) => (referencesPar.has(c.id) ? i : -1)));

  const statutFeuille = (c: Chapitre): StatutProgression => {
    const index = ordreFeuilles.findIndex((f) => f.id === c.id);
    if (!referencesPar.has(c.id)) return "non_commence";
    return index < positionMax || !resteAPlanifier ? "termine" : "en_cours";
  };

  const construire = (parentId: string | null): ChapitreProgression[] =>
    base.chapitres
      .filter((c) => c.ueId === ue.id && c.parentId === parentId)
      .sort((a, b) => a.ordre - b.ordre)
      .map((c) => {
        const sousChapitres = construire(c.id);
        let statut: StatutProgression;
        if (sousChapitres.length === 0) statut = statutFeuille(c);
        else if (sousChapitres.every((s) => s.statut === "termine")) statut = "termine";
        else if (sousChapitres.some((s) => s.statut !== "non_commence") || referencesPar.has(c.id)) statut = "en_cours";
        else statut = "non_commence";
        return {
          id: c.id,
          titre: c.titre,
          objectifPedagogique: c.objectifPedagogique,
          ordre: c.ordre,
          statut,
          fiches: (referencesPar.get(c.id) ?? []).map((f) => {
            const s = base.seances.find((x) => x.id === f.seanceId)!;
            return { id: f.id, date: s.date, classe: base.classes.find((k) => k.id === creneauDe(base, s).classeId)?.nom ?? "" };
          }),
          sousChapitres,
        };
      });

  const chapitres = construire(null);
  const statutsFeuilles = ordreFeuilles.map(statutFeuille);
  const taux = ordreFeuilles.length
    ? Math.round(((statutsFeuilles.filter((s) => s === "termine").length + statutsFeuilles.filter((s) => s === "en_cours").length * 0.5) / ordreFeuilles.length) * 100)
    : 0;
  const classeIds = [...new Set(seances.map((s) => creneauDe(base, s).classeId))];

  return {
    ue: { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire },
    classes: classeIds.map((id) => ({ id, nom: base.classes.find((c) => c.id === id)?.nom ?? "" })),
    chapitres,
    taux,
    seancesEffectuees: effectuees.length,
    heuresEffectuees: Math.round(effectuees.reduce((t, s) => t + (minutes(s.heureFin) - minutes(s.heureDebut)) / 60, 0) * 10) / 10,
    fichesSignees: signees.length,
    fichesEnAttente: fiches.filter((f) => f.statutSignature === "en_attente").length,
    fichesContestees: fiches.filter((f) => f.statutSignature === "conteste").length,
    seancesNonDocumentees: effectuees.filter((s) => !fiches.some((f) => f.seanceId === s.id)).length,
  };
}

// ---------- CU5 — Rédiger et soumettre une fiche de cours (délégué) ----------

function exigerDelegue(base: Base, ctx: Contexte) {
  const etudiant = exigerRole(ctx, "etudiant");
  const mandat = mandatActif(base, etudiant.id, ctx.aujourdhui);
  if (!mandat) throw interdit("Seul le délégué de la classe, pendant son mandat, rédige les fiches de cours.");
  return { etudiant, mandat };
}

function seancesDuDelegue(ctx: Contexte): SeanceVue[] {
  return lire((base) => {
    const { mandat } = exigerDelegue(base, ctx);
    const annee = base.annees.find((a) => a.id === mandat.anneeId);
    return base.seances
      .filter((s) => creneauDe(base, s).classeId === mandat.classeId && s.statut === "effectuee" && (!annee || s.date >= annee.dateDebut))
      .sort((a, b) => (b.date + b.heureDebut).localeCompare(a.date + a.heureDebut))
      .map((s) => seanceVue(base, s));
  });
}

function ficheDeSeance(ctx: Contexte): FicheVue | null {
  return lire((base) => {
    const seance = base.seances.find((s) => s.id === ctx.params.id);
    if (!seance) throw introuvable("Séance");
    const fiche = base.fiches.find((f) => f.seanceId === seance.id);
    const utilisateurId = ctx.utilisateur?.id;
    const edt = creneauDe(base, seance);
    const autorise =
      ctx.roles.includes("direction") ||
      enseignantDeSeance(base, seance) === utilisateurId ||
      (ctx.roles.includes("etudiant") && mandatActif(base, utilisateurId!, ctx.aujourdhui)?.classeId === edt.classeId);
    if (!autorise) throw interdit();
    return fiche ? ficheVue(base, fiche) : null;
  });
}

function soumettreFiche(ctx: Contexte) {
  const contenuTraite = texte(ctx, "contenuTraite");
  const remarques = texte(ctx, "remarques", false);
  const chapitreIds = listeTextes(ctx, "chapitreIds");
  if (chapitreIds.length === 0) throw invalide("Sélectionnez au moins un chapitre traité.");
  return ecrire((base) => {
    const { etudiant, mandat } = exigerDelegue(base, ctx);
    const seance = base.seances.find((s) => s.id === ctx.params.id);
    if (!seance) throw introuvable("Séance");
    const edt = creneauDe(base, seance);
    if (edt.classeId !== mandat.classeId) throw interdit("Cette séance ne concerne pas votre classe.");
    if (seance.statut !== "effectuee") throw conflit("La fiche ne peut être rédigée qu'une fois la séance effectuée.");
    if (chapitreIds.some((id) => base.chapitres.find((c) => c.id === id)?.ueId !== edt.ueId)) {
      throw invalide("Les chapitres sélectionnés doivent appartenir à l'UE de la séance.");
    }
    const existante = base.fiches.find((f) => f.seanceId === seance.id);
    if (existante?.statutSignature === "signe") throw conflit("Cette fiche a déjà été signée par l'enseignant.");
    const fiche: FicheDeCours = existante ?? {
      id: nouvelId("fic"),
      seanceId: seance.id,
      redacteurId: etudiant.id,
      signataireId: enseignantDeSeance(base, seance),
      contenuTraite,
      dateSaisie: ctx.aujourdhui,
      remarques,
      dateSignature: null,
      statutSignature: "en_attente",
      motifContestation: null,
      chapitreIds,
    };
    Object.assign(fiche, {
      redacteurId: etudiant.id,
      contenuTraite,
      remarques,
      chapitreIds,
      dateSaisie: ctx.aujourdhui,
      statutSignature: "en_attente",
      motifContestation: null,
      signature: null,
      empreinteSignature: null,
    });
    if (!existante) base.fiches.push(fiche);
    return ficheVue(base, fiche);
  });
}

// ---------- CU7 — Signer ou contester une fiche de cours ----------

function fichesAsigner(ctx: Contexte): FicheVue[] {
  const enseignant = exigerRole(ctx, "enseignant");
  const statut = ctx.query.get("statut");
  return lire((base) =>
    base.fiches
      .filter((f) => f.signataireId === enseignant.id && (!statut || statut === "toutes" || f.statutSignature === statut))
      .map((f) => ficheVue(base, f))
      .sort((a, b) => (a.statutSignature === "en_attente" ? -1 : 0) - (b.statutSignature === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date))
  );
}

function signer(ctx: Contexte) {
  const enseignant = exigerRole(ctx, "enseignant");
  const decision = texte(ctx, "decision");
  if (decision !== "signer" && decision !== "contester") throw invalide("Décision attendue : signer ou contester.");
  const motif = texte(ctx, "motif", decision === "contester");
  // Comme sur papier, signer suppose de signer : le tracé manuscrit est exigé, contester n'en demande aucun.
  const signatureRecue = ctx.corps.signature;
  if (decision === "signer") {
    const probleme = erreurSignature(signatureRecue);
    if (probleme) throw invalide(probleme);
  }
  return ecrire((base) => {
    const fiche = base.fiches.find((f) => f.id === ctx.params.id);
    if (!fiche) throw introuvable("Fiche de cours");
    if (fiche.signataireId !== enseignant.id) throw interdit("Cette fiche concerne une séance d'un autre enseignant.");
    if (fiche.statutSignature !== "en_attente") throw conflit("Cette fiche n'est plus en attente de signature.");
    if (decision === "signer") {
      fiche.statutSignature = "signe";
      fiche.dateSignature = ctx.aujourdhui;
      fiche.motifContestation = null;
      const signature = signatureNettoyee(signatureRecue as SignatureManuscrite);
      fiche.signature = signature;
      fiche.empreinteSignature = empreinteSignature(fiche, signature);
    } else {
      fiche.statutSignature = "conteste";
      fiche.motifContestation = motif;
      fiche.signature = null;
      fiche.empreinteSignature = null;
    }
    return ficheVue(base, fiche);
  });
}

// ---------- CU8 — Progression des chapitres de son UE ----------

function uesEnseignees(base: Base, enseignantId: string) {
  const ids = new Set(base.ues.filter((u) => u.titulaireId === enseignantId).map((u) => u.id));
  for (const s of base.seances) if (enseignantDeSeance(base, s) === enseignantId) ids.add(creneauDe(base, s).ueId);
  return base.ues.filter((u) => ids.has(u.id));
}

function mesUEs(ctx: Contexte) {
  const enseignant = exigerRole(ctx, "enseignant");
  return lire((base) =>
    uesEnseignees(base, enseignant.id).map((ue) => ({
      ue: { id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire },
      titulaire: ue.titulaireId === enseignant.id,
      classes: [...new Set(base.emploisDuTemps.filter((e) => e.ueId === ue.id && e.statut === "publie").map((e) => e.classeId))].map((id) => ({
        id,
        nom: base.classes.find((c) => c.id === id)?.nom ?? "",
      })),
    }))
  );
}

function progression(ctx: Contexte): ProgressionUE {
  const enseignant = exigerRole(ctx, "enseignant", "direction");
  const ueId = texte({ ...ctx, corps: Object.fromEntries(ctx.query) }, "ueId");
  const classeId = ctx.query.get("classeId");
  return lire((base) => {
    if (!base.ues.some((u) => u.id === ueId)) throw introuvable("UE");
    if (!ctx.roles.includes("direction") && !uesEnseignees(base, enseignant.id).some((u) => u.id === ueId)) {
      throw interdit("Vous n'assurez pas cette UE.");
    }
    return calculerProgression(base, { ueId, classeIds: classeId ? [classeId] : undefined });
  });
}

// ---------- CU30 — Cahier de texte de la classe ----------

function cahierDeTexte(ctx: Contexte): CahierEntree[] {
  const etudiant = exigerRole(ctx, "etudiant");
  const ueId = ctx.query.get("ueId");
  const du = ctx.query.get("du");
  const au = ctx.query.get("au");
  return lire((base) => {
    const classeId = classeActuelle(base, etudiant.id, ctx.aujourdhui);
    if (!classeId) return [];
    const annee = anneeCourante(base, ctx.aujourdhui);
    return base.seances
      .filter((s) => {
        const edt = creneauDe(base, s);
        return (
          edt.classeId === classeId &&
          s.statut === "effectuee" &&
          (!annee || s.date >= annee.dateDebut) &&
          (!ueId || edt.ueId === ueId) &&
          (!du || s.date >= du) &&
          (!au || s.date <= au)
        );
      })
      .flatMap((s): CahierEntree[] => {
        const fiche = base.fiches.find((f) => f.seanceId === s.id);
        // Seul le contenu validé par l'enseignant est diffusé ; une fiche non signée n'apparaît pas.
        if (fiche && fiche.statutSignature !== "signe") return [];
        return [
          {
            seance: seanceVue(base, s),
            fiche: fiche
              ? {
                  contenuTraite: fiche.contenuTraite,
                  remarques: fiche.remarques,
                  dateSignature: fiche.dateSignature,
                  chapitres: fiche.chapitreIds.map((id) => ({ id, titre: base.chapitres.find((c) => c.id === id)?.titre ?? "" })),
                }
              : null,
          },
        ];
      })
      .sort((a, b) => (b.seance.date + b.seance.heureDebut).localeCompare(a.seance.date + a.seance.heureDebut));
  });
}

// ---------- CU33 — Contrôler l'avancement des programmes ----------

export function calculerAvancement(base: Base, query: URLSearchParams): LigneAvancement[] {
  const departementId = query.get("departementId");
  const classeId = query.get("classeId");
  const ueId = query.get("ueId");
  const du = query.get("du");
  const au = query.get("au");
  const paires = new Map<string, { classeId: string; ueId: string; enseignantId: string }>();
  for (const edt of base.emploisDuTemps) {
    if (edt.statut !== "publie") continue;
    const classe = base.classes.find((c) => c.id === edt.classeId);
    if (departementId && classe?.departementId !== departementId) continue;
    if (classeId && edt.classeId !== classeId) continue;
    if (ueId && edt.ueId !== ueId) continue;
    paires.set(`${edt.classeId}:${edt.ueId}`, { classeId: edt.classeId, ueId: edt.ueId, enseignantId: edt.enseignantId });
  }
  return [...paires.values()]
    .map(({ classeId: c, ueId: u, enseignantId }) => {
      const p = calculerProgression(base, { ueId: u, classeIds: [c], du, au });
      const compter = (liste: ChapitreProgression[]): { total: number; nonTraites: number } =>
        liste.reduce(
          (acc, ch) => {
            if (ch.sousChapitres.length) {
              const sous = compter(ch.sousChapitres);
              return { total: acc.total + sous.total, nonTraites: acc.nonTraites + sous.nonTraites };
            }
            return { total: acc.total + 1, nonTraites: acc.nonTraites + (ch.statut === "non_commence" ? 1 : 0) };
          },
          { total: 0, nonTraites: 0 }
        );
      const { total, nonTraites } = compter(p.chapitres);
      return {
        classe: { id: c, nom: base.classes.find((k) => k.id === c)?.nom ?? "" },
        ue: p.ue,
        enseignant: nomComplet(base, enseignantId),
        taux: p.taux,
        heuresEffectuees: p.heuresEffectuees,
        chapitresNonTraites: nonTraites,
        chapitresTotal: total,
        seancesEffectuees: p.seancesEffectuees,
        seancesNonDocumentees: p.seancesNonDocumentees,
        fichesEnAttente: p.fichesEnAttente,
        fichesContestees: p.fichesContestees,
      };
    })
    .sort((a, b) => a.classe.nom.localeCompare(b.classe.nom) || a.ue.code.localeCompare(b.ue.code));
}

function avancement(ctx: Contexte): LigneAvancement[] {
  exigerRole(ctx, "direction");
  return lire((base) => calculerAvancement(base, ctx.query));
}

function detailAvancement(ctx: Contexte) {
  exigerRole(ctx, "direction");
  const ueId = ctx.query.get("ueId");
  const classeId = ctx.query.get("classeId");
  if (!ueId || !classeId) throw invalide("Précisez l'UE et la classe.");
  return lire((base) => {
    const progressionUE = calculerProgression(base, { ueId, classeIds: [classeId], du: ctx.query.get("du"), au: ctx.query.get("au") });
    const seances = seancesDuPerimetre(base, { ueId, classeIds: [classeId], du: ctx.query.get("du"), au: ctx.query.get("au") })
      .filter((s) => s.statut === "effectuee")
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((s) => {
        const fiche = base.fiches.find((f) => f.seanceId === s.id);
        return { seance: seanceVue(base, s), fiche: fiche ? ficheVue(base, fiche) : null };
      });
    return { progression: progressionUE, seances };
  });
}

export const routesSuivi: Route[] = [
  { methode: "GET", motif: "delegue/seances", traiter: seancesDuDelegue },
  { methode: "GET", motif: "seances/:id/fiche", traiter: ficheDeSeance },
  { methode: "POST", motif: "seances/:id/fiche", traiter: soumettreFiche },
  { methode: "GET", motif: "fiches", traiter: fichesAsigner },
  { methode: "POST", motif: "fiches/:id/signature", traiter: signer },
  { methode: "GET", motif: "enseignant/ues", traiter: mesUEs },
  { methode: "GET", motif: "progression", traiter: progression },
  { methode: "GET", motif: "cahier-de-texte", traiter: cahierDeTexte },
  { methode: "GET", motif: "avancement", traiter: avancement },
  { methode: "GET", motif: "avancement/detail", traiter: detailAvancement },
];
