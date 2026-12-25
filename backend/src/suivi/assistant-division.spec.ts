import { describe, expect, it } from "vitest";
import { cibleAvecContexte, donneesPourModele, syntheses, validerReponseModele, type LigneAssistant } from "./assistant.js";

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
  ligne({ classe: L2RT, ue: SE, taux: 75, tauxContenus: 83, heuresSignees: 30, contenusTraites: 5, contenusNonTraites: 1, seancesNonDocumentees: 2 }),
  ligne({ classe: L3GL, ue: SE, taux: 80, tauxContenus: 40, heuresSignees: 32, contenusTraites: 2, contenusNonTraites: 3, contenusTotal: 5, enseignant: "Rufin Nganga" }),
  ligne({ classe: L2RT, ue: RES, taux: 50, tauxContenus: 50, heuresSignees: 20, fichesEnAttente: 1 }),
];

describe("assistant de la division : questions de suite", () => {
  it("reprend le cours de la question précédente quand la suite ne nomme que la classe", () => {
    expect(cibleAvecContexte("Et en L3 ?", ["Où en est Systèmes d'exploitation en L2 ?"], LIGNES)?.classe.id).toBe("c2");
  });

  it("reprend la classe quand la suite ne nomme que le cours", () => {
    expect(cibleAvecContexte("Et Réseaux ?", ["Où en est Systèmes d'exploitation en L2 ?"], LIGNES)?.ue.id).toBe("u2");
  });

  it("garde la cible directe quand la question est complète, et ne devine rien sans fil", () => {
    expect(cibleAvecContexte("Réseaux en L2", ["Systèmes d'exploitation en L3"], LIGNES)?.ue.id).toBe("u2");
    expect(cibleAvecContexte("Et en L3 ?", [], LIGNES)).toBeNull();
  });
});

describe("assistant de la division : données transmises", () => {
  it("calcule les synthèses par classe et par enseignant", () => {
    const { parClasse, parEnseignant } = syntheses(LIGNES);
    const l2 = parClasse.find((c) => c.nom === L2RT.nom)!;
    expect(l2).toMatchObject({ nombreDeCours: 2, heuresSignees: 50, heuresPrevuesAuProgramme: 80, pourcentageDuVolumeHoraire: 63, seancesSansFiche: 2, fichesEnAttenteDeSignature: 1 });
    expect(parClasse.find((c) => c.nom === L3GL.nom)!.coursEnRetard).toEqual(["Systèmes d'exploitation"]);
    expect(parEnseignant.map((e) => e.nom).sort()).toEqual(["Aimé Mabiala", "Rufin Nganga"]);
  });

  it("envoie l'historique, les synthèses et l'enseignant à la division seulement", () => {
    const division = JSON.parse(donneesPourModele("Et en L3 ?", LIGNES, null, null, { historique: ["Où en est SE en L2 ?", "SE en L2 : 75 %."] }));
    expect(division.historique).toHaveLength(2);
    expect(division.parClasse).toHaveLength(2);
    expect(division.cours[0]).toMatchObject({ enseignant: "Aimé Mabiala", seancesSansFiche: 2 });
    const enseignant = JSON.parse(donneesPourModele("Où en est SE ?", LIGNES, null, null));
    expect(enseignant.historique).toBeUndefined();
    expect(enseignant.cours[0].enseignant).toBeUndefined();
  });

  it("accepte un chiffre de synthèse cité par le modèle, refuse un chiffre inventé", () => {
    const donnees = donneesPourModele("Où en est la L2 ?", LIGNES, null, null, { historique: [] });
    expect(validerReponseModele({ paragraphes: ["La L2 Réseaux & Télécoms a fait 63 % de son volume horaire."] }, donnees)).not.toBeNull();
    expect(validerReponseModele({ paragraphes: ["La L2 a fait 71 % de son volume horaire."] }, donnees)).toBeNull();
  });

  it("écarte une réponse qui parle de points de retard", () => {
    const donnees = donneesPourModele("Quels cours sont en retard ?", LIGNES, null, null, { historique: [] });
    expect(JSON.parse(donnees).cours[1].enRetard).toBe(true);
    expect(validerReponseModele({ paragraphes: ["Systèmes d'exploitation en L3 a 40 points de retard."] }, donnees)).toBeNull();
    expect(validerReponseModele({ paragraphes: ["Systèmes d'exploitation en L3 est en retard : 80 % des heures faites, 40 % des contenus traités."] }, donnees)).not.toBeNull();
  });
});
