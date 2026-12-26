import { describe, expect, it } from "vitest";
import { cibleUnique, comprendre, donneesPourModele, normaliser, prediction, repondre, retard, validerReponseModele, type LigneAssistant } from "./assistant.js";

const ligne = (partiel: Partial<LigneAssistant> & { classe: LigneAssistant["classe"]; ue: LigneAssistant["ue"] }): LigneAssistant => ({
  enseignant: "Aimé Mabiala",
  taux: 50,
  tauxContenus: 50,
  heuresSignees: 20,
  heuresEffectuees: 20,
  contenusTraites: 3,
  contenusNonTraites: 3,
  contenusTotal: 6,
  seancesEffectuees: 10,
  seancesNonDocumentees: 0,
  fichesEnAttente: 0,
  fichesContestees: 0,
  heuresRestantesPrevues: 30,
  ...partiel,
});

const L2RT = { id: "c1", nom: "L2 Réseaux & Télécoms", niveau: "L2" };
const L3GL = { id: "c2", nom: "L3 Génie Logiciel", niveau: "L3" };
const SE = { id: "u1", code: "INF231", nom: "Systèmes d'exploitation", volumeHoraire: 40 };
const RES = { id: "u2", code: "INF232", nom: "Réseaux", volumeHoraire: 40 };

const LIGNES = [
  ligne({ classe: L2RT, ue: SE, taux: 75, tauxContenus: 83, heuresSignees: 30, heuresEffectuees: 30, contenusTraites: 5, contenusNonTraites: 1 }),
  ligne({ classe: L3GL, ue: SE, taux: 80, tauxContenus: 40, heuresSignees: 32, heuresEffectuees: 32, contenusTraites: 2, contenusNonTraites: 3, contenusTotal: 5 }),
  ligne({ classe: L2RT, ue: RES, taux: 50, tauxContenus: 50, heuresSignees: 20, heuresEffectuees: 20 }),
];

describe("normaliser", () => {
  it("retire les accents et écrit les niveaux comme les classes", () => {
    expect(normaliser("Où en est Systèmes en Licence 2 ?")).toEqual(["ou", "en", "est", "systemes", "en", "l2"]);
    expect(normaliser("Master 1")).toEqual(["m1"]);
  });
});

describe("comprendre", () => {
  it("trouve l'ECUE et la classe, même au singulier ou sans accent", () => {
    expect(comprendre("Où en est systeme d'exploitation en L2 ?", LIGNES)).toMatchObject({ ueIds: ["u1"], classeIds: ["c1"] });
    expect(comprendre("et le réseau en licence 2 ?", LIGNES)).toMatchObject({ ueIds: ["u2"], classeIds: ["c1"] });
  });

  it("ne prend pas le nom du cours pour celui de la classe", () => {
    expect(comprendre("Où en est Réseaux ?", LIGNES)).toMatchObject({ ueIds: ["u2"], classeIds: [] });
  });

  it("reconnaît une question sur le retard", () => {
    expect(comprendre("Quels cours sont en retard ?", LIGNES)).toMatchObject({ ueIds: [], classeIds: [], parleDeRetard: true });
  });
});

describe("retard et prédiction", () => {
  it("compte les points de retard au-delà du seuil", () => {
    expect(retard({ taux: 80, tauxContenus: 40, contenusTotal: 5, heuresSignees: 32 })).toBe(40); // 80 % des heures, 40 % des contenus
    expect(retard({ taux: 75, tauxContenus: 83, contenusTotal: 6, heuresSignees: 30 })).toBe(0); // en avance
    expect(retard({ taux: 80, tauxContenus: 0, contenusTotal: 0, heuresSignees: 32 })).toBe(0); // pas de contenus notionnels
  });

  it("prévoit la fin à partir du rythme constaté et des séances qui restent", () => {
    // 50 % des contenus en 20 h signées : il faut encore 20 h ; 30 h prévues suffisent.
    expect(prediction(ligne({ classe: L2RT, ue: RES }))).toContain("il sera fini à temps");
    // 40 % en 32 h : il faut encore 48 h ; 8 h prévues ne suffisent pas.
    expect(prediction(ligne({ classe: L3GL, ue: SE, tauxContenus: 40, heuresSignees: 32, heuresRestantesPrevues: 8 }))).toContain("il manque environ 40 h");
    expect(prediction(ligne({ classe: L3GL, ue: SE, tauxContenus: 100 }))).toBe("Tous les contenus notionnels sont traités.");
  });

  it("sans contenus notionnels, compare le volume horaire restant aux séances prévues", () => {
    const sansContenus = { contenusTotal: 0, contenusTraites: 0, contenusNonTraites: 0, tauxContenus: 0 };
    // 40 h au programme, 20 h signées : il reste 20 h.
    expect(prediction(ligne({ classe: L2RT, ue: RES, ...sansContenus, heuresRestantesPrevues: 30 }))).toContain("il sera fini à temps");
    expect(prediction(ligne({ classe: L2RT, ue: RES, ...sansContenus, heuresRestantesPrevues: 10 }))).toContain("il manque environ 10 h");
    expect(prediction(ligne({ classe: L2RT, ue: RES, ...sansContenus, heuresSignees: 40 }))).toBe("Tout le volume horaire est fait.");
  });
});

describe("repondre", () => {
  it("détaille un cours précis, avec les fiches qui attendent la signature", () => {
    const r = repondre("Où en est Systèmes d'exploitation en L2 Réseaux & Télécoms ?", [{ ...LIGNES[0], fichesEnAttente: 1 }, LIGNES[1]], true);
    expect(r.paragraphes[0]).toBe("Systèmes d'exploitation en L2 Réseaux & Télécoms : 75 % du volume horaire est fait.");
    expect(r.paragraphes[1]).toBe("5 contenus notionnels traités sur 6 (83 %), 1 pas encore traité.");
    expect(r.paragraphes.join(" ")).toContain("Une fiche de cours attend la signature de l'enseignant");
    expect(r.paragraphes.join(" ")).toContain("Enseignant : Aimé Mabiala.");
    expect(r.suggestions).toContain("Où en est Systèmes d'exploitation en L3 Génie Logiciel ?");
  });

  it("demande de préciser la classe quand le cours est enseigné dans plusieurs", () => {
    const r = repondre("Où en est Systèmes d'exploitation ?", LIGNES, false);
    expect(r.paragraphes[0]).toContain("J'ai trouvé 2 cours");
    expect(r.paragraphes.join(" ")).not.toContain("Enseignant");
  });

  it("liste les cours en retard, du plus en retard au moins en retard", () => {
    const r = repondre("Quels cours sont en retard ?", LIGNES, true);
    expect(r.paragraphes).toEqual(["1 cours a du retard, du plus en retard au moins en retard :", "Systèmes d'exploitation en L3 Génie Logiciel : 80 % des heures faites, 40 % des contenus traités, en retard."]);
  });

  it("explique ce qu'il sait faire quand la question ne désigne rien", () => {
    const r = repondre("Bonjour", LIGNES, true);
    expect(r.paragraphes[0]).toContain("Je réponds aux questions sur l'avancement des cours");
    expect(r.suggestions[0]).toBe("Quels cours sont en retard ?");
  });

  it("se présente à l'ouverture du panneau (« ? »), même avec un seul cours", () => {
    const lignes = LIGNES.slice(0, 1);
    expect(repondre("?", lignes, false).paragraphes[0]).toContain("Je réponds aux questions sur l'avancement des cours");
  });

  it("le dit quand il n'y a aucun cours à analyser", () => {
    expect(repondre("Où en est Réseaux ?", [], false).paragraphes[0]).toContain("Aucun cours n'est encore planifié");
  });
});

describe("modèle de langage", () => {
  it("vise un cours seulement quand la question le désigne sans ambiguïté", () => {
    expect(cibleUnique("Où en est Systèmes d'exploitation en L2 ?", LIGNES)?.classe.id).toBe("c1");
    expect(cibleUnique("Où en est Systèmes d'exploitation ?", LIGNES)).toBeNull();
  });

  it("ne transmet aucun nom de personne", () => {
    const donnees = donneesPourModele("Où en est Réseaux ?", LIGNES, LIGNES[2], { contenus: [{ titre: "Modèle OSI", statut: "termine" }], fiches: [{ date: "2026-11-12", contenu: "Couches OSI", contenus: ["Modèle OSI"] }] });
    expect(donnees).not.toContain("Mabiala");
    expect(donnees).toContain("2026-11-12");
    expect(donnees).toContain("traité");
    expect(donnees).toContain("Modèle OSI");
  });

  it("accepte une réponse qui reprend les chiffres fournis, et retire la mise en forme", () => {
    const donnees = donneesPourModele("Où en est Réseaux ?", LIGNES, null, null);
    expect(validerReponseModele({ paragraphes: ["**Réseaux** en L2 : 50 % du volume horaire est fait, 20 h faites."] }, donnees)).toEqual(["Réseaux en L2 : 50 % du volume horaire est fait, 20 h faites."]);
  });

  it("refuse une réponse qui invente un chiffre ou n'a pas la forme demandée", () => {
    const donnees = donneesPourModele("Où en est Réseaux ?", LIGNES, null, null);
    expect(validerReponseModele({ paragraphes: ["Réseaux en L2 : 64 % du programme est traité."] }, donnees)).toBeNull();
    expect(validerReponseModele({ texte: "bonjour" }, donnees)).toBeNull();
    expect(validerReponseModele(null, donnees)).toBeNull();
    expect(validerReponseModele({ paragraphes: [] }, donnees)).toBeNull();
  });
});
