import type { AssiduiteCours, Notification, TableauDeBord } from "@/lib/api-types";
import { LIBELLE_STATUT_PRESENCE } from "@/lib/domain";
import { ajouterJours, heureHM, lundiDe } from "@/lib/dates";
import { ErreurApi, exigerRole, exigerUtilisateur, interdit, invalide, type Contexte, type Route } from "../contexte";
import { lire, type Base } from "../db";
import { creneauDe, enseignantDeSeance, semestreCourant } from "../regles";
import { seanceVue } from "../vues";
import { calculerAvancement, calculerProgression } from "./suivi";

const LIGNES_MAX_EXPORT = 5000;

function periode(base: Base, ctx: Contexte) {
  const semestre = semestreCourant(base, ctx.aujourdhui);
  return { du: ctx.query.get("du") ?? semestre?.dateDebut ?? ajouterJours(ctx.aujourdhui, -30), au: ctx.query.get("au") ?? ctx.aujourdhui };
}

const taux = (presents: number, total: number) => (total ? Math.round((presents / total) * 100) : 100);

// CU22 - Tableau de bord des présences (Scolarité et Direction, lecture seule)
export function calculerTableauDeBord(base: Base, ctx: Contexte): TableauDeBord {
  const { du, au } = periode(base, ctx);
  const classeId = ctx.query.get("classeId");
  const ueId = ctx.query.get("ueId");
  const seances = base.seances.filter((s) => {
    if (s.statut !== "effectuee" || s.date < du || s.date > au) return false;
    const edt = creneauDe(base, s);
    return (!classeId || edt.classeId === classeId) && (!ueId || edt.ueId === ueId);
  });
  const ids = new Set(seances.map((s) => s.id));
  const presences = base.presences.filter((p) => ids.has(p.seanceId));
  const presents = presences.filter((p) => p.statut === "present").length;
  const nonJustifiees = presences.filter((p) => p.statut === "absent");

  const semaines = new Map<string, { p: number; t: number }>();
  for (const p of presences) {
    const seance = seances.find((s) => s.id === p.seanceId)!;
    const cle = lundiDe(seance.date);
    const cumul = semaines.get(cle) ?? { p: 0, t: 0 };
    cumul.t++;
    if (p.statut === "present") cumul.p++;
    semaines.set(cle, cumul);
  }

  const groupe = (cle: (seanceId: string) => string) => {
    const m = new Map<string, { p: number; t: number; nj: number }>();
    for (const p of presences) {
      const k = cle(p.seanceId);
      const c = m.get(k) ?? { p: 0, t: 0, nj: 0 };
      c.t++;
      if (p.statut === "present") c.p++;
      if (p.statut === "absent") c.nj++;
      m.set(k, c);
    }
    return m;
  };
  const edtDe = (seanceId: string) => creneauDe(base, seances.find((s) => s.id === seanceId)!);
  const parClasse = groupe((id) => edtDe(id).classeId);
  const parUE = groupe((id) => edtDe(id).ueId);

  const absencesParEtudiant = new Map<string, number>();
  for (const p of nonJustifiees) absencesParEtudiant.set(p.etudiantId, (absencesParEtudiant.get(p.etudiantId) ?? 0) + 1);

  return {
    perimetre: { du, au, classeId, ueId },
    seancesEffectuees: seances.length,
    presences: presents,
    absences: presences.length - presents,
    absencesNonJustifiees: nonJustifiees.length,
    justificatifsEnAttente: presences.filter((p) => p.statutValidationJustificatif === "en_attente").length,
    taux: taux(presents, presences.length),
    tendance: [...semaines.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([semaine, c]) => ({ semaine, taux: taux(c.p, c.t) })),
    parClasse: [...parClasse.entries()]
      .map(([id, c]) => ({ id, nom: base.classes.find((k) => k.id === id)?.nom ?? "", taux: taux(c.p, c.t), absencesNonJustifiees: c.nj }))
      .sort((a, b) => a.nom.localeCompare(b.nom)),
    parUE: [...parUE.entries()]
      .map(([id, c]) => {
        const ue = base.ues.find((u) => u.id === id);
        return { id, code: ue?.code ?? "", nom: ue?.nom ?? "", taux: taux(c.p, c.t) };
      })
      .sort((a, b) => a.taux - b.taux),
    topAbsences: [...absencesParEtudiant.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([etudiantId, n]) => {
        const u = base.utilisateurs.find((x) => x.id === etudiantId);
        const inscription = base.inscriptions.find((i) => i.etudiantId === etudiantId);
        return {
          etudiantId,
          nom: u ? `${u.prenom} ${u.nom}` : "",
          classe: base.classes.find((c) => c.id === inscription?.classeId)?.nom ?? "",
          absencesNonJustifiees: n,
        };
      }),
  };
}

function tableauDeBord(ctx: Contexte): TableauDeBord {
  exigerRole(ctx, "scolarite", "direction");
  return lire((base) => calculerTableauDeBord(base, ctx));
}

// CU15 - Assiduité de ses cours (nominative, limitée aux séances assurées)
export function calculerAssiduiteCours(base: Base, ctx: Contexte, enseignantId: string): AssiduiteCours {
  const { du, au } = periode(base, ctx);
  const classeId = ctx.query.get("classeId");
  const ueId = ctx.query.get("ueId");
  const seances = base.seances
    .filter((s) => {
      if (s.statut !== "effectuee" || s.date < du || s.date > au || enseignantDeSeance(base, s) !== enseignantId) return false;
      const edt = creneauDe(base, s);
      return (!classeId || edt.classeId === classeId) && (!ueId || edt.ueId === ueId);
    })
    .sort((a, b) => (a.date + a.heureDebut).localeCompare(b.date + b.heureDebut));
  const etudiantIds = [...new Set(base.presences.filter((p) => seances.some((s) => s.id === p.seanceId)).map((p) => p.etudiantId))];
  return {
    seances: seances.map((s) => seanceVue(base, s)),
    etudiants: etudiantIds
      .map((id) => {
        const u = base.utilisateurs.find((x) => x.id === id)!;
        const cellules: AssiduiteCours["etudiants"][number]["cellules"] = {};
        let presents = 0;
        let total = 0;
        for (const s of seances) {
          const p = base.presences.find((x) => x.seanceId === s.id && x.etudiantId === id);
          cellules[s.id] = p ? { statut: p.statut, mode: p.modeValidation, sansTelephone: p.sansTelephone, justificatif: p.statutValidationJustificatif } : null;
          if (p) {
            total++;
            if (p.statut === "present") presents++;
          }
        }
        return { id, nom: u.nom, prenom: u.prenom, matricule: u.type === "etudiant" ? u.matricule : "", cellules, taux: taux(presents, total) };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom)),
  };
}

function assiduiteCours(ctx: Contexte): AssiduiteCours {
  const enseignant = exigerRole(ctx, "enseignant");
  return lire((base) => calculerAssiduiteCours(base, ctx, enseignant.id));
}

// CU24 - Exporter un état (CSV). Le PDF est produit par l'impression de la vue consultée.
function echapperCsv(valeur: string | number): string {
  const texte = String(valeur);
  return /[";\n]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
}

function exporter(ctx: Contexte) {
  const utilisateur = exigerUtilisateur(ctx);
  const etat = ctx.query.get("etat");
  const lignes: (string | number)[][] = lire((base) => {
    switch (etat) {
      case "tableau-de-bord": {
        exigerRole(ctx, "scolarite", "direction");
        const t = calculerTableauDeBord(base, ctx);
        if (t.seancesEffectuees === 0) return [];
        return [
          ["Type", "Libellé", "Taux de présence (%)", "Absences non justifiées"],
          ["Global", `${t.perimetre.du} au ${t.perimetre.au}`, t.taux, t.absencesNonJustifiees],
          ...t.parClasse.map((c) => ["Classe", c.nom, c.taux, c.absencesNonJustifiees]),
          ...t.parUE.map((u) => ["UE", `${u.code} ${u.nom}`, u.taux, ""]),
          ...t.topAbsences.map((a) => ["Étudiant", `${a.nom} (${a.classe})`, "", a.absencesNonJustifiees]),
        ];
      }
      case "assiduite-cours": {
        exigerRole(ctx, "enseignant");
        const a = calculerAssiduiteCours(base, ctx, utilisateur.id);
        if (a.seances.length === 0) return [];
        return [
          ["Matricule", "Nom", "Prénom", ...a.seances.map((s) => `${s.date} ${s.heureDebut} ${s.ue.code} ${s.classe.nom}`), "Taux (%)"],
          ...a.etudiants.map((e) => [
            e.matricule,
            e.nom,
            e.prenom,
            ...a.seances.map((s) => {
              const c = e.cellules[s.id];
              return c ? `${LIBELLE_STATUT_PRESENCE[c.statut]} (${c.mode}${c.sansTelephone ? ", sans téléphone" : ""})` : "-";
            }),
            e.taux,
          ]),
        ];
      }
      case "progression": {
        const enseignant = exigerRole(ctx, "enseignant", "direction");
        const ueId = ctx.query.get("ueId");
        if (!ueId) throw invalide("Précisez l'UE à exporter.");
        const ue = base.ues.find((u) => u.id === ueId);
        const assure = ue?.titulaireId === enseignant.id || base.seances.some((s) => creneauDe(base, s).ueId === ueId && enseignantDeSeance(base, s) === enseignant.id);
        if (!ctx.roles.includes("direction") && !assure) throw interdit("Vous n'assurez pas cette UE.");
        const classeId = ctx.query.get("classeId");
        const p = calculerProgression(base, { ueId, classeIds: classeId ? [classeId] : undefined });
        const aplatir = (liste: typeof p.chapitres, niveau = 0): (string | number)[][] =>
          liste.flatMap((c) => [[`${"  ".repeat(niveau)}${c.titre}`, c.statut.replace("_", " "), c.fiches.map((f) => f.date).join(", ")], ...aplatir(c.sousChapitres, niveau + 1)]);
        return [["Chapitre", "Progression", "Séances (fiches signées)"], ...aplatir(p.chapitres)];
      }
      case "avancement": {
        exigerRole(ctx, "direction");
        const lignesAvancement = calculerAvancement(base, ctx.query);
        if (lignesAvancement.length === 0) return [];
        return [
          ["Classe", "UE", "Enseignant", "Avancement (%)", "Heures effectuées", "Volume horaire", "Chapitres non traités", "Séances sans fiche", "Fiches en attente", "Fiches contestées"],
          ...lignesAvancement.map((l) => [
            l.classe.nom,
            `${l.ue.code} ${l.ue.nom}`,
            l.enseignant,
            l.taux,
            l.heuresEffectuees,
            l.ue.volumeHoraire,
            `${l.chapitresNonTraites}/${l.chapitresTotal}`,
            l.seancesNonDocumentees,
            l.fichesEnAttente,
            l.fichesContestees,
          ]),
        ];
      }
      default:
        throw invalide("État exportable inconnu.");
    }
  });

  if (lignes.length <= 1) throw new ErreurApi(404, "Il n'y a rien à exporter sur ce périmètre.", "PERIMETRE_VIDE");
  if (lignes.length > LIGNES_MAX_EXPORT) throw new ErreurApi(413, "Périmètre trop volumineux : filtrez par classe, UE ou période.", "PERIMETRE_TROP_LARGE");
  const horodatage = `${ctx.aujourdhui}_${heureHM(ctx.maintenant).replace(":", "h")}`;
  const csv = "﻿" + lignes.map((l) => l.map(echapperCsv).join(";")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ciras-${etat}-${horodatage}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Notifications internes : CU17 (Scolarité avertie d'un justificatif), CU13 (enseignant averti d'une clôture automatique). */
function notifications(ctx: Contexte): Notification[] {
  const utilisateur = exigerUtilisateur(ctx);
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  return lire((base) => {
    const liste: Omit<Notification, "cle" | "lue">[] = [];
    if (ctx.roles.includes("scolarite")) {
      const n = base.presences.filter((p) => p.statutValidationJustificatif === "en_attente").length;
      if (n) liste.push({ ton: "warning", texte: `${pluriel(n, "justificatif")} d'absence en attente de traitement.`, lien: "/scolarite/justificatifs" });
    }
    if (ctx.roles.includes("direction")) {
      const brouillons = base.emploisDuTemps.filter((e) => e.statut === "brouillon").length;
      if (brouillons) liste.push({ ton: "accent", texte: `${pluriel(brouillons, "créneau")} au brouillon, non publiés.`, lien: "/direction/emploi-du-temps" });
      const sansTitulaire = base.ues.filter((u) => !u.titulaireId).length;
      if (sansTitulaire) liste.push({ ton: "warning", texte: `${pluriel(sansTitulaire, "UE")} sans enseignant titulaire.`, lien: "/direction/ues" });
    }
    if (ctx.roles.includes("enseignant")) {
      const enCours = base.seances.filter((s) => s.statut === "en_cours" && enseignantDeSeance(base, s) === utilisateur.id);
      for (const s of enCours) liste.push({ ton: "accent", texte: `Séance en cours : ${seanceVue(base, s).ue.code}, ${s.heureDebut}-${s.heureFin}.`, lien: `/enseignant/seances/${s.id}` });
      const aSigner = base.fiches.filter((f) => f.signataireId === utilisateur.id && f.statutSignature === "en_attente").length;
      if (aSigner) liste.push({ ton: "warning", texte: `${pluriel(aSigner, "fiche")} de cours à signer.`, lien: "/enseignant/fiches" });
      const depuis = ajouterJours(ctx.aujourdhui, -7);
      for (const s of base.seances) {
        if (s.date < depuis || s.statut !== "effectuee" || enseignantDeSeance(base, s) !== utilisateur.id) continue;
        const vue = seanceVue(base, s);
        if (vue.clotureAutomatique) {
          liste.push({ ton: "danger", texte: `Séance ${vue.ue.code} du ${s.date} clôturée automatiquement à ${s.heureFin} : vérifiez les absences.`, lien: `/enseignant/seances/${s.id}` });
        }
      }
    }
    if (ctx.roles.includes("etudiant")) {
      const profilDelegue = base.bureaux.some((b) => b.etudiantId === utilisateur.id);
      if (profilDelegue) {
        const contestees = base.fiches.filter((f) => f.redacteurId === utilisateur.id && f.statutSignature === "conteste").length;
        if (contestees) liste.push({ ton: "danger", texte: `${pluriel(contestees, "fiche")} de cours contestée${contestees > 1 ? "s" : ""} à corriger.`, lien: "/etudiant/fiches-de-cours" });
      }
      const depuis = ajouterJours(ctx.aujourdhui, -7);
      for (const p of base.presences) {
        if (p.etudiantId !== utilisateur.id || !p.dateValidationJustificatif || p.dateValidationJustificatif < depuis) continue;
        if (p.statutValidationJustificatif === "valide" || p.statutValidationJustificatif === "refuse") {
          liste.push({
            ton: p.statutValidationJustificatif === "valide" ? "accent" : "danger",
            texte: `Justificatif ${p.statutValidationJustificatif === "valide" ? "validé" : "refusé"} pour l'absence du ${base.seances.find((s) => s.id === p.seanceId)?.date}.`,
            lien: "/etudiant/presences",
          });
        }
      }
    }
    // Cette ancienne API locale ne garde pas d'état de lecture : tout y est « non lu ».
    return liste.map((n) => ({ ...n, cle: `${n.lien}|${n.texte}`, lue: false }));
  });
}

export const routesRestitution: Route[] = [
  { methode: "GET", motif: "notifications", traiter: notifications },
  { methode: "GET", motif: "tableau-de-bord", traiter: tableauDeBord },
  { methode: "GET", motif: "assiduite-cours", traiter: assiduiteCours },
  { methode: "GET", motif: "export", traiter: exporter },
];
