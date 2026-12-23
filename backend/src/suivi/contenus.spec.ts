import { describe, expect, it } from "vitest";
import { cleTitre, composerContenuTraite, contenusCites, dureeHeures, enseignantSignataire, tauxContenus, tauxHoraire, texteLibre, titresCites } from "./contenus.js";

const PROGRAMME = [
  { id: "cnt_1", titre: "Modèle OSI" },
  { id: "cnt_2", titre: "Adressage IPv4" },
  { id: "cnt_3", titre: "Routage" },
];

describe("contenu traité d'une fiche", () => {
  it("écrit une ligne « • titre » par contenu coché, puis le texte libre", () => {
    expect(composerContenuTraite(["Modèle OSI", " Routage "], "  Exercices sur les couches. ")).toBe("• Modèle OSI\n• Routage\nExercices sur les couches.");
    expect(composerContenuTraite([], "Révision")).toBe("Révision");
  });

  it("reconnaît les contenus cités sans casse ni espaces de bord", () => {
    const texte = "•   modèle osi  \n  • ADRESSAGE IPv4\nLe routage sera vu plus tard.";
    expect([...titresCites(texte)]).toEqual(["modèle osi", "adressage ipv4"]);
    expect(contenusCites(texte, PROGRAMME).map((c) => c.id)).toEqual(["cnt_1", "cnt_2"]);
    expect(cleTitre("  Routage ")).toBe("routage");
  });

  it("ne compte pas un titre cité sans puce, ni une puce qui ne correspond à aucun contenu", () => {
    expect(contenusCites("Routage\n• Notion inconnue", PROGRAMME)).toEqual([]);
  });

  it("rend le texte libre sans les lignes des contenus connus", () => {
    expect(texteLibre("• Modèle OSI\n• Autre chose\nExercices", PROGRAMME)).toBe("• Autre chose\nExercices");
  });
});

describe("avancement d'un ECUE", () => {
  it("rapporte les heures signées au volume horaire, plafonné à 100 %", () => {
    expect(tauxHoraire(10, 40)).toBe(25);
    expect(tauxHoraire(50, 40)).toBe(100);
    expect(tauxHoraire(10, 0)).toBe(0);
  });

  it("compte la part des contenus notionnels traités", () => {
    expect(tauxContenus(1, 3)).toBe(33);
    expect(tauxContenus(0, 0)).toBe(0);
  });

  it("mesure la durée d'une séance en heures", () => {
    expect(dureeHeures({ heureDebut: "08:00", heureFin: "10:30" })).toBe(2.5);
  });
});

describe("enseignant qui signe la fiche", () => {
  it("est le remplaçant s'il y en a un, sinon l'enseignant du créneau", () => {
    expect(enseignantSignataire({ remplacantId: "usr_r", emploiDuTemps: { enseignantId: "usr_t" } })).toBe("usr_r");
    expect(enseignantSignataire({ remplacantId: null, emploiDuTemps: { enseignantId: "usr_t" } })).toBe("usr_t");
  });
});
