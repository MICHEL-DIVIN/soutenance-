import { describe, expect, it } from "vitest";
import { chevauche, compteDansLeVolume, heuresConsommeesDansLAnnee, dansValidite, dureeEnHeures, plafonnerAuVolume, datesDesSeances, estNonAssuree, incoherenceClasseUe, incoherenceSemestresAnnee, ordreNiveauDuSemestre, periodesSeRecouvrent, typeDuSemestre, periodeCourante, periodeCouranteOuProchaine, validitesSeRecouvrent } from "./regles.js";

const annees = [
  { id: "a2024", dateDebut: "2024-09-01", dateFin: "2025-07-31" },
  { id: "a2025", dateDebut: "2025-09-01", dateFin: "2026-07-31" },
];

describe("periodeCourante", () => {
  it("retourne la période active", () => {
    expect(periodeCourante(annees, "2025-11-01")?.id).toBe("a2025");
  });

  it("retourne la plus récente période passée quand aucune n'est active", () => {
    expect(periodeCourante(annees, "2026-08-15")?.id).toBe("a2025");
  });

  it("retourne null hors de toute plage sans passé disponible", () => {
    expect(periodeCourante(annees, "2023-01-01")).toBeNull();
  });
});

describe("periodeCouranteOuProchaine", () => {
  const semestres = [
    { id: "s1", dateDebut: "2025-09-01", dateFin: "2026-01-31" },
    { id: "s2", dateDebut: "2026-02-01", dateFin: "2026-07-31" },
  ];

  it("retourne le semestre actif", () => {
    expect(periodeCouranteOuProchaine(semestres, "2025-12-01")?.id).toBe("s1");
  });

  it("retourne le prochain semestre entre deux périodes actives", () => {
    // Aucune période ne couvre le 2026-08-15, mais s2 est déjà passé et rien n'est à venir : repli sur le passé.
    expect(periodeCouranteOuProchaine(semestres, "2026-08-15")?.id).toBe("s2");
  });

  it("retourne le prochain semestre à venir avant toute rentrée", () => {
    expect(periodeCouranteOuProchaine(semestres, "2025-08-01")?.id).toBe("s1");
  });
});

describe("chevauche", () => {
  it("détecte un chevauchement partiel", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "10:00" }, { heureDebut: "09:00", heureFin: "11:00" })).toBe(true);
  });

  it("détecte une inclusion complète", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "12:00" }, { heureDebut: "09:00", heureFin: "10:00" })).toBe(true);
  });

  it("ne considère pas deux créneaux bord à bord comme en conflit", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "10:00" }, { heureDebut: "10:00", heureFin: "12:00" })).toBe(false);
  });

  it("ne détecte aucun chevauchement pour des plages disjointes", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "09:00" }, { heureDebut: "14:00", heureFin: "15:00" })).toBe(false);
  });
});

describe("datesDesSeances", () => {
  it("génère une date par semaine sur le jour ciblé, bornes incluses", () => {
    // 2025-09-01 est un lundi ; le semestre se termine le 2025-09-22 (lundi aussi) → 4 lundis.
    const dates = datesDesSeances("lundi", "2025-09-01", "2025-09-22");
    expect(dates).toEqual(["2025-09-01", "2025-09-08", "2025-09-15", "2025-09-22"]);
  });

  it("démarre au premier jour cible même si le semestre commence un autre jour", () => {
    // 2025-09-03 est un mercredi ; le premier vendredi est le 2025-09-05.
    const dates = datesDesSeances("vendredi", "2025-09-03", "2025-09-05");
    expect(dates).toEqual(["2025-09-05"]);
  });

  it("renvoie un tableau vide si aucune occurrence ne tient dans la période", () => {
    expect(datesDesSeances("lundi", "2025-09-02", "2025-09-06")).toEqual([]);
  });

  it("renvoie un tableau vide si les bornes sont inversées", () => {
    expect(datesDesSeances("lundi", "2025-09-22", "2025-09-01")).toEqual([]);
  });
});

describe("semestres du catalogue", () => {
  it("rattache S1/S2 à la Licence 1, S5/S6 à la Licence 3 et S9/S10 au Master 2", () => {
    expect(ordreNiveauDuSemestre(1)).toBe(1);
    expect(ordreNiveauDuSemestre(2)).toBe(1);
    expect(ordreNiveauDuSemestre(5)).toBe(3);
    expect(ordreNiveauDuSemestre(6)).toBe(3);
    expect(ordreNiveauDuSemestre(9)).toBe(5);
    expect(ordreNiveauDuSemestre(10)).toBe(5);
  });
  it("donne le type selon le numéro", () => {
    expect(typeDuSemestre(1)).toBe("impair");
    expect(typeDuSemestre(8)).toBe("pair");
  });
});

describe("incoherenceClasseUe", () => {
  const unite = { code: "UE-RES", filiereId: "fil_gl", cycleId: "cyc_lic", niveauId: "niv_L3", parcoursId: "par_gl" as string | null };
  const classe = (nom: string, autres: Partial<{ filiereId: string | null; cycleId: string | null; niveauId: string | null; parcoursId: string | null }> = {}) => ({
    nom,
    filiereId: "fil_gl",
    cycleId: "cyc_lic",
    niveauId: "niv_L3",
    parcoursId: "par_gl",
    ...autres,
  });
  it("accepte une classe de même filière, cycle, niveau et parcours que l'UE", () => {
    expect(incoherenceClasseUe(classe("L3 GL"), unite, "Réseaux")).toBeNull();
  });
  it("accepte une classe sans parcours ni niveau renseignés (références facultatives de la classe)", () => {
    expect(incoherenceClasseUe(classe("L3 GL", { parcoursId: null, niveauId: null }), { ...unite, parcoursId: null }, "Réseaux")).toBeNull();
  });
  it("refuse une classe d'un autre parcours", () => {
    expect(incoherenceClasseUe(classe("L3 RT", { parcoursId: "par_rt" }), unite, "Réseaux", { parcoursUe: "Génie logiciel" })).toContain("suit un autre parcours");
  });
  it("refuse une classe d'une autre filière ou d'un autre cycle", () => {
    expect(incoherenceClasseUe(classe("L3 RT", { filiereId: "fil_rt" }), { ...unite, parcoursId: null }, "Réseaux")).toContain("autre filière");
    expect(incoherenceClasseUe(classe("M1 GL", { cycleId: "cyc_mas" }), { ...unite, parcoursId: null }, "Réseaux")).toContain("autre cycle");
  });
  it("refuse une classe d'un autre niveau (une UE de Licence 3 ne se suit pas en Licence 2)", () => {
    const raison = incoherenceClasseUe(classe("L2 GL", { niveauId: "niv_L2" }), unite, "Réseaux", { niveauClasse: "Licence 2", niveauUe: "Licence 3" });
    expect(raison).toContain("se suit en Licence 3");
    expect(raison).toContain("est en Licence 2");
  });
});

describe("incoherenceSemestresAnnee", () => {
  const annee = { libelle: "2026-2027", dateDebut: "2026-10-01", dateFin: "2027-09-30" };
  const s = (numero: number, dateDebut: string, dateFin: string, groupe = "par_gl") => ({ semestreId: `sem_${groupe}_S${numero}`, numero, groupe, dateDebut, dateFin });
  it("accepte des semestres dans l'année, licence et master qui se chevauchent", () => {
    expect(incoherenceSemestresAnnee(annee, [s(1, "2026-10-05", "2027-02-15"), s(2, "2027-02-22", "2027-07-15"), s(7, "2026-11-02", "2027-03-15")])).toBeNull();
  });
  it("refuse un semestre qui sort de l'année", () => {
    expect(incoherenceSemestresAnnee(annee, [s(1, "2026-09-15", "2027-02-15")])).toContain("doit tenir dans l'année");
  });
  it("refuse deux fois le même semestre", () => {
    expect(incoherenceSemestresAnnee(annee, [s(3, "2026-10-05", "2027-01-15"), s(3, "2027-01-20", "2027-02-15")])).toContain("figure deux fois");
  });
  it("refuse un semestre pair qui commence avant la fin de l'impair du même niveau", () => {
    expect(incoherenceSemestresAnnee(annee, [s(5, "2026-10-05", "2027-02-15"), s(6, "2027-02-10", "2027-07-15")])).toContain("S5 doit se terminer avant le début du S6");
  });
  it("n'oppose pas l'impair d'un parcours au pair d'un autre parcours", () => {
    expect(incoherenceSemestresAnnee(annee, [s(5, "2026-10-05", "2027-02-15", "par_gl"), s(6, "2027-02-10", "2027-07-15", "par_rt")])).toBeNull();
  });
  it("refuse des dates inversées", () => {
    expect(incoherenceSemestresAnnee(annee, [s(1, "2027-02-15", "2026-10-05")])).toContain("ne peut pas précéder");
  });
  it("compare deux périodes datées, bornes incluses", () => {
    expect(periodesSeRecouvrent({ dateDebut: "2026-10-05", dateFin: "2027-02-15" }, { dateDebut: "2027-02-15", dateFin: "2027-07-01" })).toBe(true);
    expect(periodesSeRecouvrent({ dateDebut: "2026-10-05", dateFin: "2027-02-14" }, { dateDebut: "2027-02-15", dateFin: "2027-07-01" })).toBe(false);
  });
});

describe("estNonAssuree", () => {
  const seance = { statut: "prevue", date: "2026-12-07", heureFin: "10:00" };
  const a = (h: string) => new Date(2026, 11, 7, Number(h.slice(0, 2)), Number(h.slice(3)));

  it("une séance prévue dont l'heure de fin n'est pas atteinte n'est pas encore non assurée", () => {
    expect(estNonAssuree(seance, a("09:59"))).toBe(false);
  });

  it("devient non assurée à l'heure de fin si personne ne l'a démarrée", () => {
    expect(estNonAssuree(seance, a("10:00"))).toBe(true);
    expect(estNonAssuree(seance, new Date(2026, 11, 9))).toBe(true);
  });

  it.each(["en_cours", "effectuee", "annulee"])("une séance %s n'est jamais non assurée", (statut) => {
    expect(estNonAssuree({ ...seance, statut }, new Date(2027, 0, 1))).toBe(false);
  });
});

describe("validité d'un créneau (changement d'enseignant)", () => {
  it("sans bornes, un créneau couvre tout son semestre", () => {
    expect(dansValidite({}, "2026-10-14")).toBe(true);
    expect(validitesSeRecouvrent({}, { valableDu: "2026-11-01" })).toBe(true);
  });

  it("le créneau d'origine s'arrête la veille, le nouveau prend le relais le jour même", () => {
    const ancien = { valableAu: "2026-10-31" };
    const nouveau = { valableDu: "2026-11-01" };
    expect(dansValidite(ancien, "2026-10-31")).toBe(true);
    expect(dansValidite(ancien, "2026-11-01")).toBe(false);
    expect(dansValidite(nouveau, "2026-10-31")).toBe(false);
    expect(dansValidite(nouveau, "2026-11-01")).toBe(true);
    // Même classe, même heure : les deux créneaux ne se gênent pas, leurs périodes se suivent.
    expect(validitesSeRecouvrent(ancien, nouveau)).toBe(false);
  });

  it("deux périodes qui se chevauchent d'un jour se gênent", () => {
    expect(validitesSeRecouvrent({ valableAu: "2026-11-01" }, { valableDu: "2026-11-01" })).toBe(true);
    expect(validitesSeRecouvrent({ valableDu: "2026-09-01", valableAu: "2026-09-30" }, { valableDu: "2026-10-01", valableAu: "2026-12-31" })).toBe(false);
  });
});

describe("plafonnerAuVolume (la génération s'arrête au volume horaire de l'ECUE)", () => {
  const seances = (n: number, heureDebut = "08:00", heureFin = "10:00") =>
    Array.from({ length: n }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, heureDebut, heureFin }));

  it("30 h en séances de 2 h : 15 séances sur les 20 dates du semestre", () => {
    expect(plafonnerAuVolume(seances(20), 0, 30)).toHaveLength(15);
  });

  it("la dernière séance complète le volume (5 h en séances de 2 h : 3 séances)", () => {
    expect(plafonnerAuVolume(seances(10), 0, 5)).toHaveLength(3);
  });

  it("tient compte des heures déjà planifiées et ne génère plus rien une fois le volume couvert", () => {
    expect(plafonnerAuVolume(seances(10), 24, 30)).toHaveLength(3);
    expect(plafonnerAuVolume(seances(10), 30, 30)).toHaveLength(0);
  });

  it("garde les dates les plus proches, quel que soit l'ordre reçu (deux créneaux par semaine)", () => {
    const retenues = plafonnerAuVolume([...seances(4)].reverse(), 0, 4);
    expect(retenues.map((s) => s.date)).toEqual(["2026-10-01", "2026-10-02"]);
  });
});

describe("dureeEnHeures et compteDansLeVolume", () => {
  it("calcule la durée d'une séance en heures", () => {
    expect(dureeEnHeures("08:00", "10:30")).toBe(2.5);
    expect(dureeEnHeures("10:00", "08:00")).toBe(0);
  });

  it("une séance à venir, en cours ou effectuée compte ; annulée ou non assurée ne compte pas", () => {
    const maintenant = new Date(2026, 9, 15, 12, 0);
    const base = { date: "2026-10-20", heureFin: "10:00" };
    expect(compteDansLeVolume({ ...base, statut: "prevue" }, maintenant)).toBe(true);
    expect(compteDansLeVolume({ ...base, statut: "effectuee" }, maintenant)).toBe(true);
    expect(compteDansLeVolume({ ...base, statut: "annulee" }, maintenant)).toBe(false);
    expect(compteDansLeVolume({ date: "2026-10-01", heureFin: "10:00", statut: "prevue" }, maintenant)).toBe(false);
  });
});

describe("heuresConsommeesDansLAnnee (passage d'une année à l'autre)", () => {
  const annee = { dateDebut: "2026-10-01", dateFin: "2027-07-31" };
  const maintenant = new Date(2026, 9, 15, 12, 0);
  const seance = (date: string, statut = "effectuee") => ({ date, statut, heureDebut: "08:00", heureFin: "10:00" });

  it("ne compte que les séances datées dans l'année publiée, bornes comprises", () => {
    expect(heuresConsommeesDansLAnnee([seance("2026-10-01"), seance("2027-07-31", "prevue")], annee, maintenant)).toBe(4);
  });

  it("ignore les séances de l'année précédente : le volume de la nouvelle année reste entier", () => {
    const anneePrecedente = Array.from({ length: 20 }, (_, i) => seance(`2026-0${1 + (i % 6)}-${String(10 + i).padStart(2, "0")}`));
    expect(heuresConsommeesDansLAnnee(anneePrecedente, annee, maintenant)).toBe(0);
    const candidates = Array.from({ length: 10 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, heureDebut: "08:00", heureFin: "10:00" }));
    expect(plafonnerAuVolume(candidates, heuresConsommeesDansLAnnee(anneePrecedente, annee, maintenant), 20)).toHaveLength(10);
  });

  it("ne compte ni les séances annulées ni celles de l'année suivante", () => {
    expect(heuresConsommeesDansLAnnee([seance("2026-11-02", "annulee"), seance("2027-10-04", "prevue")], annee, maintenant)).toBe(0);
  });
});
