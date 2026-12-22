import type { ChargeEnseignant, CreneauVue, Referentiel, SeanceVue } from "@/lib/api-types";
import { JOURS, NIVEAUX, type EmploiDuTemps, type Jour, type Niveau, type Seance } from "@/lib/domain";
import { ajouterJours, chevauche, jourDeLaSemaine, lundiDe, minutes } from "@/lib/dates";
import {
  conflit,
  entier,
  exigerRole,
  exigerUtilisateur,
  interdit,
  introuvable,
  invalide,
  texte,
  texteOptionnel,
  verifierDate,
  verifierHeure,
  type Contexte,
  type Route,
} from "../contexte";
import { ecrire, lire, type Base } from "../db";
import {
  anneeCourante,
  classeActuelle,
  creneauDe,
  enseignantDeSeance,
  genererSeances,
  salleDeSeance,
  semestreCourant,
} from "../regles";
import { nouvelId } from "../securite";
import { creneauVue, enseignantRef, nomComplet, seanceVue } from "../vues";

// ---------- Référentiel (lecture pour tout utilisateur authentifié) ----------

function referentiel(ctx: Contexte): Referentiel {
  exigerUtilisateur(ctx);
  return lire((base) => ({
    annees: base.annees,
    semestres: base.semestres,
    departements: base.departements,
    classes: base.classes,
    // Legacy : ce module en mémoire n'a jamais porté les UE qui regroupent les ECUE (ajoutées côté backend réel).
    unites: [],
    ues: base.ues,
    chapitres: base.chapitres,
    salles: base.salles,
    enseignants: base.utilisateurs.filter((u) => u.type === "enseignant").map(enseignantRef),
    // Legacy : ce module en mémoire n'a jamais porté le calendrier académique (ajouté côté backend réel) - jamais vide en pratique, `web/` ne parle qu'à `backend/`.
    evenementsAcademiques: [],
    anneeCouranteId: anneeCourante(base, ctx.aujourdhui)?.id ?? null,
    semestreCourantId: semestreCourant(base, ctx.aujourdhui)?.id ?? null,
    aujourdhui: ctx.aujourdhui,
  }));
}

// ---------- Structure académique et affectation des enseignants ----------

function trouver<T extends { id: string }>(liste: T[], id: string, quoi: string): T {
  const element = liste.find((x) => x.id === id);
  if (!element) throw introuvable(quoi);
  return element;
}

function niveau(ctx: Contexte): Niveau {
  const valeur = texte(ctx, "niveau") as Niveau;
  if (!NIVEAUX.includes(valeur)) throw invalide("Niveau LMD invalide.");
  return valeur;
}

function titulaireValide(base: Base, titulaireId: string | null) {
  if (titulaireId === null) return;
  const enseignant = base.utilisateurs.find((u) => u.id === titulaireId && u.type === "enseignant");
  if (!enseignant) throw invalide("L'enseignant sélectionné n'existe pas.");
}

const creerDepartement = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const nom = texte(ctx, "nom");
  const code = texte(ctx, "code").toUpperCase();
  return ecrire((base) => {
    if (base.departements.some((d) => d.code === code)) throw conflit(`Le code ${code} est déjà utilisé.`);
    const departement = { id: nouvelId("dep"), nom, code };
    base.departements.push(departement);
    return departement;
  });
};

const modifierDepartement = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const nom = texte(ctx, "nom");
  const code = texte(ctx, "code").toUpperCase();
  return ecrire((base) => {
    const departement = trouver(base.departements, ctx.params.id, "Département");
    if (base.departements.some((d) => d.code === code && d.id !== departement.id)) throw conflit(`Le code ${code} est déjà utilisé.`);
    Object.assign(departement, { nom, code });
    return departement;
  });
};

const supprimerDepartement = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    trouver(base.departements, ctx.params.id, "Département");
    if (base.classes.some((c) => c.departementId === ctx.params.id) || base.ues.some((u) => u.departementId === ctx.params.id)) {
      throw conflit("Ce département contient encore des classes ou des UE.");
    }
    base.departements = base.departements.filter((d) => d.id !== ctx.params.id);
    return { ok: true };
  });
};

const creerClasse = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = { nom: texte(ctx, "nom"), filiere: texte(ctx, "filiere"), niveau: niveau(ctx), departementId: texte(ctx, "departementId") };
  return ecrire((base) => {
    trouver(base.departements, donnees.departementId, "Département");
    if (base.classes.some((c) => c.nom.toLowerCase() === donnees.nom.toLowerCase())) throw conflit("Une classe porte déjà ce nom.");
    const classe = { id: nouvelId("cls"), ...donnees };
    base.classes.push(classe);
    return classe;
  });
};

const modifierClasse = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = { nom: texte(ctx, "nom"), filiere: texte(ctx, "filiere"), niveau: niveau(ctx), departementId: texte(ctx, "departementId") };
  return ecrire((base) => {
    const classe = trouver(base.classes, ctx.params.id, "Classe");
    trouver(base.departements, donnees.departementId, "Département");
    Object.assign(classe, donnees);
    return classe;
  });
};

const supprimerClasse = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    trouver(base.classes, ctx.params.id, "Classe");
    if (base.inscriptions.some((i) => i.classeId === ctx.params.id) || base.emploisDuTemps.some((e) => e.classeId === ctx.params.id)) {
      throw conflit("Cette classe a des inscriptions ou des créneaux : elle ne peut plus être supprimée.");
    }
    base.classes = base.classes.filter((c) => c.id !== ctx.params.id);
    return { ok: true };
  });
};

const donneesUE = (ctx: Contexte) => ({
  nom: texte(ctx, "nom"),
  code: texte(ctx, "code").toUpperCase(),
  volumeHoraire: entier(ctx, "volumeHoraire"),
  departementId: texte(ctx, "departementId"),
  titulaireId: texteOptionnel(ctx, "titulaireId"),
});

const creerUE = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = donneesUE(ctx);
  return ecrire((base) => {
    trouver(base.departements, donnees.departementId, "Département");
    titulaireValide(base, donnees.titulaireId);
    if (base.ues.some((u) => u.code === donnees.code)) throw conflit(`Le code ${donnees.code} est déjà utilisé.`);
    const ue = { id: nouvelId("ue"), ...donnees };
    base.ues.push(ue);
    return ue;
  });
};

const modifierUE = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = donneesUE(ctx);
  return ecrire((base) => {
    const ue = trouver(base.ues, ctx.params.id, "UE");
    trouver(base.departements, donnees.departementId, "Département");
    titulaireValide(base, donnees.titulaireId);
    if (base.ues.some((u) => u.code === donnees.code && u.id !== ue.id)) throw conflit(`Le code ${donnees.code} est déjà utilisé.`);
    const ancienTitulaire = ue.titulaireId;
    Object.assign(ue, donnees);
    // Les créneaux encore au brouillon héritent du nouveau titulaire ; les créneaux publiés relèvent de.
    if (donnees.titulaireId && donnees.titulaireId !== ancienTitulaire) {
      for (const edt of base.emploisDuTemps) {
        if (edt.ueId === ue.id && edt.statut === "brouillon") edt.enseignantId = donnees.titulaireId;
      }
    }
    return ue;
  });
};

const supprimerUE = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    trouver(base.ues, ctx.params.id, "UE");
    if (base.emploisDuTemps.some((e) => e.ueId === ctx.params.id)) throw conflit("Cette UE est planifiée dans l'emploi du temps.");
    base.ues = base.ues.filter((u) => u.id !== ctx.params.id);
    base.chapitres = base.chapitres.filter((c) => c.ueId !== ctx.params.id);
    return { ok: true };
  });
};

const creerChapitre = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const ueId = texte(ctx, "ueId");
  const parentId = texteOptionnel(ctx, "parentId");
  const titre = texte(ctx, "titre");
  const objectifPedagogique = texte(ctx, "objectifPedagogique", false);
  return ecrire((base) => {
    trouver(base.ues, ueId, "UE");
    if (parentId) {
      const parent = trouver(base.chapitres, parentId, "Chapitre parent");
      if (parent.ueId !== ueId) throw invalide("Le chapitre parent appartient à une autre UE.");
    }
    const freres = base.chapitres.filter((c) => c.ueId === ueId && c.parentId === parentId);
    const chapitre = { id: nouvelId("chp"), ueId, parentId, titre, objectifPedagogique, ordre: Math.max(0, ...freres.map((c) => c.ordre)) + 1 };
    base.chapitres.push(chapitre);
    return chapitre;
  });
};

const modifierChapitre = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const titre = texte(ctx, "titre");
  const objectifPedagogique = texte(ctx, "objectifPedagogique", false);
  return ecrire((base) => {
    const chapitre = trouver(base.chapitres, ctx.params.id, "Chapitre");
    Object.assign(chapitre, { titre, objectifPedagogique });
    return chapitre;
  });
};

const deplacerChapitre = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const sens = texte(ctx, "sens");
  return ecrire((base) => {
    const chapitre = trouver(base.chapitres, ctx.params.id, "Chapitre");
    const freres = base.chapitres
      .filter((c) => c.ueId === chapitre.ueId && c.parentId === chapitre.parentId)
      .sort((a, b) => a.ordre - b.ordre);
    const index = freres.findIndex((c) => c.id === chapitre.id);
    const voisin = freres[sens === "haut" ? index - 1 : index + 1];
    if (voisin) [chapitre.ordre, voisin.ordre] = [voisin.ordre, chapitre.ordre];
    return { ok: true };
  });
};

const supprimerChapitre = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    trouver(base.chapitres, ctx.params.id, "Chapitre");
    if (base.chapitres.some((c) => c.parentId === ctx.params.id)) throw conflit("Supprimez d'abord les sous-chapitres.");
    if (base.fiches.some((f) => f.chapitreIds.includes(ctx.params.id))) {
      throw conflit("Ce chapitre est référencé par des fiches de cours : il ne peut plus être supprimé.");
    }
    base.chapitres = base.chapitres.filter((c) => c.id !== ctx.params.id);
    return { ok: true };
  });
};

const donneesSalle = (ctx: Contexte) => ({ nom: texte(ctx, "nom"), capacite: entier(ctx, "capacite"), batiment: texte(ctx, "batiment") });

const creerSalle = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = donneesSalle(ctx);
  return ecrire((base) => {
    if (base.salles.some((s) => s.nom.toLowerCase() === donnees.nom.toLowerCase())) throw conflit("Une salle porte déjà ce nom.");
    const salle = { id: nouvelId("sal"), ...donnees };
    base.salles.push(salle);
    return salle;
  });
};

const modifierSalle = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const donnees = donneesSalle(ctx);
  return ecrire((base) => {
    const salle = trouver(base.salles, ctx.params.id, "Salle");
    Object.assign(salle, donnees);
    return salle;
  });
};

const supprimerSalle = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    trouver(base.salles, ctx.params.id, "Salle");
    if (base.emploisDuTemps.some((e) => e.salleId === ctx.params.id) || base.seances.some((s) => s.salleId === ctx.params.id)) {
      throw conflit("Cette salle est utilisée dans l'emploi du temps.");
    }
    base.salles = base.salles.filter((s) => s.id !== ctx.params.id);
    return { ok: true };
  });
};

// ---------- Planifier puis publier l'emploi du temps ----------

function conflitCreneau(base: Base, candidat: Omit<EmploiDuTemps, "id" | "statut">, saufId?: string): string | null {
  for (const autre of base.emploisDuTemps) {
    if (autre.id === saufId || autre.semestreId !== candidat.semestreId || autre.jour !== candidat.jour) continue;
    if (!chevauche(autre.heureDebut, autre.heureFin, candidat.heureDebut, candidat.heureFin)) continue;
    const description = `${base.ues.find((u) => u.id === autre.ueId)?.code} (${base.classes.find((c) => c.id === autre.classeId)?.nom}) le ${autre.jour} ${autre.heureDebut}-${autre.heureFin}`;
    if (autre.enseignantId === candidat.enseignantId) return `${nomComplet(base, autre.enseignantId)} enseigne déjà ${description}.`;
    if (autre.salleId === candidat.salleId) return `${base.salles.find((s) => s.id === autre.salleId)?.nom} est déjà occupée par ${description}.`;
    if (autre.classeId === candidat.classeId) return `La classe a déjà cours : ${description}.`;
  }
  return null;
}

function horaire(ctx: Contexte) {
  const heureDebut = texte(ctx, "heureDebut");
  const heureFin = texte(ctx, "heureFin");
  verifierHeure(heureDebut, "heureDebut");
  verifierHeure(heureFin, "heureFin");
  if (minutes(heureFin) <= minutes(heureDebut)) throw invalide("L'heure de fin doit suivre l'heure de début.");
  return { heureDebut, heureFin };
}

function jour(ctx: Contexte): Jour {
  const valeur = texte(ctx, "jour") as Jour;
  if (!JOURS.includes(valeur)) throw invalide("Jour invalide.");
  return valeur;
}

function listerCreneaux(ctx: Contexte): CreneauVue[] {
  const utilisateur = exigerUtilisateur(ctx);
  const semestreId = ctx.query.get("semestreId");
  const classeId = ctx.query.get("classeId");
  return lire((base) => {
    let liste = base.emploisDuTemps.filter((e) => (!semestreId || e.semestreId === semestreId) && (!classeId || e.classeId === classeId));
    if (!ctx.roles.includes("direction")) {
      // Un créneau au brouillon n'est visible ni des étudiants ni des enseignants.
      liste = liste.filter((e) => e.statut === "publie");
      if (ctx.roles.includes("etudiant")) {
        const maClasse = classeActuelle(base, utilisateur.id, ctx.aujourdhui);
        liste = liste.filter((e) => e.classeId === maClasse);
      } else if (ctx.roles.includes("enseignant") && !ctx.roles.includes("scolarite")) {
        liste = liste.filter((e) => e.enseignantId === utilisateur.id);
      }
    }
    return liste.map((e) => creneauVue(base, e)).sort((a, b) => JOURS.indexOf(a.jour) - JOURS.indexOf(b.jour) || a.heureDebut.localeCompare(b.heureDebut));
  });
}

const creerCreneau = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const semestreId = texte(ctx, "semestreId");
  const classeId = texte(ctx, "classeId");
  const ueId = texte(ctx, "ueId");
  const salleId = texte(ctx, "salleId");
  const donnees = { jour: jour(ctx), ...horaire(ctx) };
  return ecrire((base) => {
    trouver(base.semestres, semestreId, "Semestre");
    trouver(base.classes, classeId, "Classe");
    trouver(base.salles, salleId, "Salle");
    const ue = trouver(base.ues, ueId, "UE");
    if (!ue.titulaireId) throw conflit(`L'UE ${ue.code} n'a pas encore d'enseignant titulaire : affectez-le d'abord dans la structure académique.`);
    const candidat = { ...donnees, semestreId, classeId, ueId, salleId, enseignantId: ue.titulaireId };
    const probleme = conflitCreneau(base, candidat);
    if (probleme) throw conflit(`Conflit : ${probleme}`);
    const edt: EmploiDuTemps = { id: nouvelId("edt"), statut: "brouillon", ...candidat };
    base.emploisDuTemps.push(edt);
    return creneauVue(base, edt);
  });
};

const modifierCreneau = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const salleId = texte(ctx, "salleId");
  const donnees = { jour: jour(ctx), ...horaire(ctx) };
  return ecrire((base) => {
    const edt = trouver(base.emploisDuTemps, ctx.params.id, "Créneau");
    trouver(base.salles, salleId, "Salle");
    const candidat = { ...edt, ...donnees, salleId };
    const probleme = conflitCreneau(base, candidat, edt.id);
    if (probleme) throw conflit(`Conflit : ${probleme}`);
    Object.assign(edt, donnees, { salleId });
    if (edt.statut === "publie") {
      // Seules les séances à venir sont régénérées ; séances passées et présences restent intactes.
      base.seances = base.seances.filter(
        (s) => !(s.emploiDuTempsId === edt.id && s.date > ctx.aujourdhui && s.statut === "prevue" && s.reportDeId === null && !s.remplacantId && !s.salleId)
      );
      genererSeances(base, edt, ctx.aujourdhui);
    }
    return creneauVue(base, edt);
  });
};

const supprimerCreneau = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    const edt = trouver(base.emploisDuTemps, ctx.params.id, "Créneau");
    if (edt.statut === "publie") {
      throw conflit("Un créneau publié a déjà généré ses séances : modifiez-le, ou annulez les séances concernées.");
    }
    base.emploisDuTemps = base.emploisDuTemps.filter((e) => e.id !== edt.id);
    return { ok: true };
  });
};

const publierSemestre = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    const semestre = trouver(base.semestres, ctx.params.id, "Semestre");
    const brouillons = base.emploisDuTemps.filter((e) => e.semestreId === semestre.id && e.statut === "brouillon");
    if (brouillons.length === 0) throw conflit("Aucun créneau au brouillon à publier pour ce semestre.");
    let seances = 0;
    for (const edt of brouillons) {
      edt.statut = "publie";
      seances += genererSeances(base, edt);
    }
    return { creneauxPublies: brouillons.length, seancesGenerees: seances };
  });
};

// ---------- CU4, CU5 - Consulter emploi du temps et séances ----------

function listerSeances(ctx: Contexte): SeanceVue[] {
  const utilisateur = exigerUtilisateur(ctx);
  const du = ctx.query.get("du") ?? lundiDe(ctx.aujourdhui);
  const au = ctx.query.get("au") ?? ajouterJours(du, 6);
  const classeId = ctx.query.get("classeId");
  const ueId = ctx.query.get("ueId");
  const enseignantId = ctx.query.get("enseignantId");
  const statut = ctx.query.get("statut");
  return lire((base) => {
    const maClasse = ctx.roles.includes("etudiant") ? classeActuelle(base, utilisateur.id, ctx.aujourdhui) : null;
    const personnel = ctx.roles.includes("direction") || ctx.roles.includes("scolarite");
    return base.seances
      .filter((s) => s.date >= du && s.date <= au)
      .filter((s) => {
        const edt = creneauDe(base, s);
        if (edt.statut !== "publie") return false;
        if (!personnel) {
          if (ctx.roles.includes("etudiant") && edt.classeId !== maClasse) return false;
          if (ctx.roles.includes("enseignant") && enseignantDeSeance(base, s) !== utilisateur.id && edt.enseignantId !== utilisateur.id) return false;
        }
        if (classeId && edt.classeId !== classeId) return false;
        if (ueId && edt.ueId !== ueId) return false;
        if (enseignantId && enseignantDeSeance(base, s) !== enseignantId) return false;
        if (statut && s.statut !== statut) return false;
        return true;
      })
      .sort((a, b) => (a.date + a.heureDebut).localeCompare(b.date + b.heureDebut))
      .map((s) => seanceVue(base, s));
  });
}

function detailSeance(ctx: Contexte): SeanceVue {
  const utilisateur = exigerUtilisateur(ctx);
  return lire((base) => {
    const seance = trouver(base.seances, ctx.params.id, "Séance");
    const edt = creneauDe(base, seance);
    const personnel = ctx.roles.includes("direction") || ctx.roles.includes("scolarite");
    const autorise =
      personnel ||
      enseignantDeSeance(base, seance) === utilisateur.id ||
      edt.enseignantId === utilisateur.id ||
      (ctx.roles.includes("etudiant") && classeActuelle(base, utilisateur.id, ctx.aujourdhui) === edt.classeId);
    if (!autorise) throw interdit();
    return seanceVue(base, seance);
  });
}

// ---------- Séance exceptionnelle ; Remplaçant ----------

function seanceModifiable(base: Base, id: string): Seance {
  const seance = trouver(base.seances, id, "Séance");
  if (seance.statut !== "prevue") throw conflit("Seule une séance au statut « prévue » peut être modifiée.");
  return seance;
}

function occupationsLe(base: Base, date: string, debut: string, fin: string, saufId: string) {
  return base.seances.filter(
    (s) => s.id !== saufId && s.date === date && (s.statut === "prevue" || s.statut === "en_cours") && chevauche(s.heureDebut, s.heureFin, debut, fin)
  );
}

const annulerSeance = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  return ecrire((base) => {
    const seance = seanceModifiable(base, ctx.params.id);
    seance.statut = "annulee";
    return seanceVue(base, seance);
  });
};

const reporterSeance = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const date = texte(ctx, "date");
  verifierDate(date, "date");
  const { heureDebut, heureFin } = horaire(ctx);
  const salleIdDemandee = texteOptionnel(ctx, "salleId");
  return ecrire((base) => {
    const seance = seanceModifiable(base, ctx.params.id);
    if (date < ctx.aujourdhui) throw invalide("Une séance ne peut pas être reportée dans le passé.");
    if (!jourDeLaSemaine(date)) throw invalide("Aucun cours n'est planifié le dimanche.");
    const edt = creneauDe(base, seance);
    const semestre = trouver(base.semestres, edt.semestreId, "Semestre");
    if (date > semestre.dateFin) throw invalide("La nouvelle date dépasse la fin du semestre.");
    const salleId = salleIdDemandee ?? salleDeSeance(base, seance);
    trouver(base.salles, salleId, "Salle");
    const enseignantId = enseignantDeSeance(base, seance);
    for (const autre of occupationsLe(base, date, heureDebut, heureFin, seance.id)) {
      const autreEdt = creneauDe(base, autre);
      if (enseignantDeSeance(base, autre) === enseignantId) throw conflit(`${nomComplet(base, enseignantId)} a déjà une séance sur ce créneau.`);
      if (salleDeSeance(base, autre) === salleId) throw conflit("La salle est déjà occupée sur ce créneau.");
      if (autreEdt.classeId === edt.classeId) throw conflit("La classe a déjà une séance sur ce créneau.");
    }
    seance.statut = "reportee";
    const nouvelle: Seance = {
      ...seance,
      id: nouvelId("sea"),
      date,
      heureDebut,
      heureFin,
      statut: "prevue",
      salleId: salleId === edt.salleId ? null : salleId,
      reportDeId: seance.id,
    };
    base.seances.push(nouvelle);
    return seanceVue(base, nouvelle);
  });
};

const changerSalle = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const salleId = texte(ctx, "salleId");
  return ecrire((base) => {
    const seance = seanceModifiable(base, ctx.params.id);
    trouver(base.salles, salleId, "Salle");
    if (occupationsLe(base, seance.date, seance.heureDebut, seance.heureFin, seance.id).some((s) => salleDeSeance(base, s) === salleId)) {
      throw conflit("Cette salle est déjà occupée sur ce créneau.");
    }
    seance.salleId = salleId === creneauDe(base, seance).salleId ? null : salleId;
    return seanceVue(base, seance);
  });
};

function remplacantsDisponibles(ctx: Contexte) {
  exigerRole(ctx, "direction");
  return lire((base) => {
    const seance = trouver(base.seances, ctx.params.id, "Séance");
    const titulaire = creneauDe(base, seance).enseignantId;
    const occupes = new Set(occupationsLe(base, seance.date, seance.heureDebut, seance.heureFin, seance.id).map((s) => enseignantDeSeance(base, s)));
    return base.utilisateurs
      .filter((u) => u.type === "enseignant" && u.id !== titulaire && u.statutCompte === "actif")
      .map((u) => ({ ...enseignantRef(u), disponible: !occupes.has(u.id) }));
  });
}

const affecterRemplacant = (ctx: Contexte) => {
  exigerRole(ctx, "direction");
  const enseignantId = texteOptionnel(ctx, "enseignantId");
  return ecrire((base) => {
    const seance = seanceModifiable(base, ctx.params.id);
    const titulaire = creneauDe(base, seance).enseignantId;
    if (enseignantId === null || enseignantId === titulaire) {
      seance.remplacantId = null;
      return seanceVue(base, seance);
    }
    const enseignant = base.utilisateurs.find((u) => u.id === enseignantId && u.type === "enseignant");
    if (!enseignant) throw introuvable("Enseignant");
    if (occupationsLe(base, seance.date, seance.heureDebut, seance.heureFin, seance.id).some((s) => enseignantDeSeance(base, s) === enseignantId)) {
      throw conflit(`${enseignant.prenom} ${enseignant.nom} n'est pas disponible sur ce créneau.`);
    }
    seance.remplacantId = enseignantId;
    return seanceVue(base, seance);
  });
};

// ---------- Charge et disponibilité des enseignants ----------

function chargeEnseignants(ctx: Contexte): ChargeEnseignant[] {
  exigerRole(ctx, "direction");
  const semestreId = ctx.query.get("semestreId");
  const departementId = ctx.query.get("departementId");
  return lire((base) => {
    const semestre = semestreId ?? semestreCourant(base, ctx.aujourdhui)?.id;
    return base.utilisateurs
      .filter((u) => u.type === "enseignant")
      .map((u) => {
        const ues = base.ues.filter((ue) => ue.titulaireId === u.id && (!departementId || ue.departementId === departementId));
        const creneaux = base.emploisDuTemps.filter((e) => e.enseignantId === u.id && e.semestreId === semestre);
        const duree = (e: EmploiDuTemps) => (minutes(e.heureFin) - minutes(e.heureDebut)) / 60;
        return {
          enseignant: enseignantRef(u),
          ues: ues.map((ue) => ({ id: ue.id, code: ue.code, nom: ue.nom, volumeHoraire: ue.volumeHoraire })),
          volumePrevu: ues.reduce((t, ue) => t + ue.volumeHoraire, 0),
          heuresHebdo: creneaux.filter((e) => e.statut === "publie").reduce((t, e) => t + duree(e), 0),
          heuresHebdoProvisoires: creneaux.filter((e) => e.statut === "brouillon").reduce((t, e) => t + duree(e), 0),
          creneaux: creneaux.map((e) => creneauVue(base, e)),
        };
      })
      .filter((c) => !departementId || c.ues.length > 0 || c.creneaux.some((e) => base.ues.find((ue) => ue.id === e.ueId)?.departementId === departementId))
      .sort((a, b) => a.enseignant.nom.localeCompare(b.enseignant.nom));
  });
}

export const routesPlanification: Route[] = [
  { methode: "GET", motif: "referentiel", traiter: referentiel },
  { methode: "POST", motif: "departements", traiter: creerDepartement },
  { methode: "PATCH", motif: "departements/:id", traiter: modifierDepartement },
  { methode: "DELETE", motif: "departements/:id", traiter: supprimerDepartement },
  { methode: "POST", motif: "classes", traiter: creerClasse },
  { methode: "PATCH", motif: "classes/:id", traiter: modifierClasse },
  { methode: "DELETE", motif: "classes/:id", traiter: supprimerClasse },
  { methode: "POST", motif: "ues", traiter: creerUE },
  { methode: "PATCH", motif: "ues/:id", traiter: modifierUE },
  { methode: "DELETE", motif: "ues/:id", traiter: supprimerUE },
  { methode: "POST", motif: "chapitres", traiter: creerChapitre },
  { methode: "PATCH", motif: "chapitres/:id", traiter: modifierChapitre },
  { methode: "POST", motif: "chapitres/:id/deplacement", traiter: deplacerChapitre },
  { methode: "DELETE", motif: "chapitres/:id", traiter: supprimerChapitre },
  { methode: "POST", motif: "salles", traiter: creerSalle },
  { methode: "PATCH", motif: "salles/:id", traiter: modifierSalle },
  { methode: "DELETE", motif: "salles/:id", traiter: supprimerSalle },
  { methode: "GET", motif: "creneaux", traiter: listerCreneaux },
  { methode: "POST", motif: "creneaux", traiter: creerCreneau },
  { methode: "PATCH", motif: "creneaux/:id", traiter: modifierCreneau },
  { methode: "DELETE", motif: "creneaux/:id", traiter: supprimerCreneau },
  { methode: "POST", motif: "semestres/:id/publication", traiter: publierSemestre },
  { methode: "GET", motif: "seances", traiter: listerSeances },
  { methode: "GET", motif: "seances/:id", traiter: detailSeance },
  { methode: "POST", motif: "seances/:id/annulation", traiter: annulerSeance },
  { methode: "POST", motif: "seances/:id/report", traiter: reporterSeance },
  { methode: "POST", motif: "seances/:id/salle", traiter: changerSalle },
  { methode: "GET", motif: "seances/:id/remplacants", traiter: remplacantsDisponibles },
  { methode: "POST", motif: "seances/:id/remplacant", traiter: affecterRemplacant },
  { methode: "GET", motif: "enseignants/charge", traiter: chargeEnseignants },
];
