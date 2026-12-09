import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { analyserListe, cleIdentite, decoderFichier, lireCsv, lireDate, lireTelephone, LIGNES_MAX, normaliserLibelle, ordreDesDates } from "./liste-inscriptions.js";

const AUJOURDHUI = "2026-10-08";
// Le matricule est obligatoire : il ouvre chaque ligne des tests (`lire` l'ajoute), le reste suit le modèle.
const ENTETE = "matricule;nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien";

describe("lireCsv", () => {
  it("devine le point-virgule d'Excel en français et ignore le BOM", () => {
    expect(lireCsv("﻿nom;prenom\r\nA;B\r\n")).toEqual([["nom", "prenom"], ["A", "B"]]);
  });

  it("devine la virgule", () => {
    expect(lireCsv("nom,prenom\nA,B")).toEqual([["nom", "prenom"], ["A", "B"]]);
  });

  it("lit les champs entre guillemets, avec séparateur, guillemet échappé et retour à la ligne", () => {
    expect(lireCsv('a;b\n"x;y";"il dit ""oui""\nfin"')).toEqual([["a", "b"], ["x;y", 'il dit "oui"\nfin']]);
  });

  it("saute les lignes vides, y compris celles faites de séparateurs seuls", () => {
    expect(lireCsv("a;b\n\n;\nc;d\n")).toEqual([["a", "b"], ["c", "d"]]);
  });
});

describe("lireDate", () => {
  it("accepte JJ/MM/AAAA, J/M/AAAA, les tirets et les points", () => {
    expect(lireDate("12/03/2005")).toBe("2005-03-12");
    expect(lireDate("1/2/2005")).toBe("2005-02-01");
    expect(lireDate("12-03-2005")).toBe("2005-03-12");
    expect(lireDate("12.03.2005")).toBe("2005-03-12");
  });

  it("accepte AAAA-MM-JJ et ignore une heure ajoutée par Excel", () => {
    expect(lireDate("2005-03-12")).toBe("2005-03-12");
    expect(lireDate("2005-03-12 00:00:00")).toBe("2005-03-12");
  });

  it("refuse une date impossible ou illisible", () => {
    expect(lireDate("31/02/2005")).toBeNull();
    expect(lireDate("12/13/2005")).toBeNull();
    expect(lireDate("mars 2005")).toBeNull();
  });
});

describe("normaliserLibelle / cleIdentite", () => {
  it("ignore casse, accents et ponctuation", () => {
    expect(normaliserLibelle("  Date de naissance ")).toBe("date_de_naissance");
    expect(normaliserLibelle("L1 GL")).toBe(normaliserLibelle("l1-gl"));
    expect(cleIdentite("MOUKALA", "Grâce", "2005-03-12")).toBe(cleIdentite("Moukala", "grace", "2005-03-12"));
  });

  it("n'identifie personne sans date de naissance (homonymes) : le matricule prend le relais", () => {
    expect(cleIdentite("MOUKALA", "Grâce", null)).toBeNull();
  });
});

describe("analyserListe", () => {
  const lire = (...lignes: string[]) => analyserListe([ENTETE, ...lignes.map((l, i) => `24LC${String(i + 1).padStart(2, "0")};${l}`)].join("\r\n"), AUJOURDHUI);

  it("lit une ligne complète", () => {
    const { erreurFichier, lignes } = lire("MOUKALA;Grâce;12/03/2005;L1 GL;+242 06 123 45 67;MOUKALA;Jean;05 123 45 67;Père");
    expect(erreurFichier).toBeNull();
    expect(lignes[0]).toMatchObject({
      ligne: 2,
      erreurs: [],
      saisie: {
        nom: "MOUKALA",
        prenom: "Grâce",
        dateNaissance: "2005-03-12",
        classe: "L1 GL",
        telephone: "+242061234567",
        dateInscription: null,
        parent: { nom: "MOUKALA", prenom: "Jean", contact: "+242051234567", lienFiliation: "Père" },
        matricule: "24LC01",
      },
    });
  });

  it("accepte un étudiant sans téléphone et sans parent", () => {
    const { lignes } = lire("NGOMA;Paul;01/01/2004;L1 GL;;;;;");
    expect(lignes[0].erreurs).toEqual([]);
    expect(lignes[0].saisie).toMatchObject({ telephone: null, parent: null });
  });

  it("accepte des colonnes dans un autre ordre, avec des intitulés voisins, et sans colonnes facultatives", () => {
    const { lignes } = analyserListe("Classe,Prénom,NOM,Date de naissance,N° matricule\nL2 GL,Paul,NGOMA,2004-01-01,24LC07", AUJOURDHUI);
    expect(lignes[0].saisie).toMatchObject({ nom: "NGOMA", prenom: "Paul", classe: "L2 GL", dateNaissance: "2004-01-01", telephone: null, matricule: "24LC07" });
  });

  it("lit une liste de la Scolarité : titre, sans date de naissance ni colonne classe", () => {
    const r = analyserListe(
      ["LISTE DES ÉTUDIANTS - LIC 1 INFO A;;;;;;", "N°;MATRICULE;NOM (S);PRÉNOM (S);GENRE;STATUT;CATÉGORIE", "01;LIC-INFO1A-AP-01-26;ADOUA;Presly Amour;F;Nouveau;Payant", "02;LIC-INFO1A-BM-02-26;BOUKA;Michel;M;Nouveau;Boursier"].join("\r\n"),
      AUJOURDHUI,
    );
    expect(r.erreurFichier).toBeNull();
    expect(r.ligneEntete).toBe(2);
    expect(r.lignes.map((l) => l.erreurs)).toEqual([[], []]);
    expect(r.lignes[0].saisie).toMatchObject({ nom: "ADOUA", prenom: "Presly Amour", matricule: "LIC-INFO1A-AP-01-26", classe: "", dateNaissance: null });
  });

  it("refuse un fichier sans en-tête reconnaissable", () => {
    expect(analyserListe("nom;prenom\nA;B", AUJOURDHUI).erreurFichier).toContain("En-tête introuvable");
  });

  it("nomme la colonne obligatoire qui manque à un en-tête reconnu : le matricule", () => {
    expect(analyserListe("nom;prenom;date_naissance;classe\nA;B;01/01/2004;L1 GL", AUJOURDHUI).erreurFichier).toContain("absente de l'en-tête (ligne 1) : matricule");
  });

  it("explique qu'une colonne « NOM ET PRÉNOMS » doit être séparée", () => {
    expect(analyserListe("N°;NOM ET PRENOMS;Classe\n1;MOUKALA Grâce;L1 GL", AUJOURDHUI).erreurFichier).toContain("séparez-la en deux colonnes");
  });

  it("refuse un fichier vide ou trop long", () => {
    expect(analyserListe(ENTETE, AUJOURDHUI).erreurFichier).toContain("aucune inscription");
    const trop = [ENTETE, ...Array.from({ length: LIGNES_MAX + 1 }, () => "24LC01;A;B;01/01/2004;L1 GL")].join("\n");
    expect(analyserListe(trop, AUJOURDHUI).erreurFichier).toContain(String(LIGNES_MAX));
  });

  it("signale chaque champ obligatoire vide et ne produit pas de saisie ; date et classe sont facultatives", () => {
    const { lignes } = lire(";Paul;;");
    expect(lignes[0].saisie).toBeNull();
    expect(lignes[0].erreurs).toEqual(["Colonne « nom » vide."]);
  });

  it("refuse une ligne sans matricule : l'import n'en attribue pas", () => {
    const [l] = analyserListe([ENTETE, ";MBONGO;Esther;05/07/2005;L1 GL"].join("\r\n"), AUJOURDHUI).lignes;
    expect(l.saisie).toBeNull();
    expect(l.erreurs).toEqual(["Matricule vide : ligne refusée, le matricule de la liste de la Scolarité est obligatoire."]);
  });

  it("refuse une date de naissance future", () => {
    expect(lire("A;B;01/01/2030;L1 GL").lignes[0].erreurs[0]).toContain("impossible");
  });

  it("rétablit le 0 initial effacé par Excel, avec un avertissement", () => {
    const [l] = lire("A;B;01/01/2004;L1 GL;61234567").lignes;
    expect(l.saisie?.telephone).toBe("+242061234567");
    expect(l.avertissements[0]).toContain("0 initial effacé par Excel");
  });

  it("inscrit sans téléphone un étudiant dont le numéro est illisible", () => {
    const [l] = lire("A;B;01/01/2004;L1 GL;06 12").lignes;
    expect(l.erreurs).toEqual([]);
    expect(l.saisie?.telephone).toBeNull();
    expect(l.avertissements[0]).toContain("illisible");
  });

  it("écarte un parent sans nom ou sans téléphone, sans rejeter l'étudiant", () => {
    const sansTel = lire("A;B;01/01/2004;L1 GL;;MOUKALA;Jean;;Père").lignes[0];
    expect(sansTel.saisie?.parent).toBeNull();
    expect(sansTel.avertissements[0]).toContain("Parent sans téléphone");
    expect(lire("A;B;01/01/2004;L1 GL;;;Jean;051234567;Père").lignes[0].avertissements[0]).toContain("Parent sans nom");
  });

  it("explique une année sur deux chiffres", () => {
    expect(lire("A;B;05/07/03;L1 GL").lignes[0].erreurs[0]).toContain("année sur deux chiffres");
  });

  it("trouve l'en-tête sous un titre, ignore les lignes sans donnée et garde les numéros de ligne d'Excel", () => {
    const lignes = ["LISTE DES INSCRITS;;;;;", ";;;;;", "N°;nom;prenom;date_naissance;classe;matricule", "1;A;B;01/01/2004;L1 GL;24LC01", ";;;;;", "3;;;;;", "4;C;D;02/02/2004;L1 GL;24LC02"];
    const r = analyserListe(lignes.join("\r\n"), AUJOURDHUI);
    expect(r.ligneEntete).toBe(3);
    expect(r.lignes.map((l) => l.ligne)).toEqual([4, 7]);
  });

  it("ramène le lien à la liste fermée (« Tuteur » par défaut)", () => {
    // Lien absent ou hors liste : « Tuteur », seul lien fermé qui puisse se répéter (« Mère »/« Père » sont uniques).
    expect(lire("A;B;01/01/2004;L1 GL;;MOUKALA;Jean;051234567;").lignes[0].saisie?.parent?.lienFiliation).toBe("Tuteur");
    expect(lire("A;B;01/01/2004;L1 GL;;MOUKALA;Jean;051234567;MAMAN").lignes[0].saisie?.parent?.lienFiliation).toBe("Mère");
  });
});

describe("decoderFichier", () => {
  it("lit l'UTF-8", () => {
    expect(decoderFichier(Buffer.from("Élodie", "utf-8"))).toBe("Élodie");
  });

  it("se replie sur Windows-1252, l'encodage par défaut d'Excel en français", () => {
    expect(decoderFichier(Buffer.from([0xc9, 0x6c, 0x6f, 0x64, 0x69, 0x65]))).toBe("Élodie");
  });
});

describe("ordreDesDates", () => {
  it("déduit JJ/MM ou MM/JJ du fichier entier", () => {
    expect(ordreDesDates(["12/03/2005", "25/01/2004"])).toEqual({ ordre: "JM", certain: true });
    expect(ordreDesDates(["3/12/2005", "1/25/2004"])).toEqual({ ordre: "MJ", certain: true });
    expect(ordreDesDates(["01/02/2005", "2005-03-04"])).toEqual({ ordre: "JM", certain: false });
  });

  it("refuse un fichier qui mélange les deux", () => {
    expect(ordreDesDates(["25/01/2004", "1/25/2004"])).toHaveProperty("erreur");
  });
});

describe("lireTelephone", () => {
  it("reconnaît un numéro détruit par la notation scientifique d'Excel", () => {
    expect(lireTelephone("2.42066E+11", "Téléphone")).toMatchObject({ numero: null, avertissement: expect.stringContaining("notation scientifique") });
    expect(lireTelephone("2,42066E+11", "Téléphone").numero).toBeNull();
  });
});

/**
 * Fichiers produits par Excel 16 le 8 octobre 2026 (`fixtures/`), à partir d'un même classeur saisi comme le fait
 * une secrétaire : titre au-dessus du tableau, colonnes en plus (N°, Sexe, Lieu de naissance), dates en cellules
 * date, numéros tapés comme des nombres, ligne numérotée d'avance mais vide, ligne vide, doublon.
 */
describe("fichiers réels enregistrés par Excel", () => {
  // Ces classeurs datent d'avant le matricule obligatoire : une colonne « Matricule » leur est ajoutée à la lecture
  // (fichiers d'origine intacts), remplie sur chaque ligne qui porte un nom.
  const avecMatricule = (texte: string) => {
    const lignes = texte.split("\r\n");
    const sep = lignes[2].includes(";") ? ";" : ",";
    return lignes
      .map((l, i) => {
        if (!l) return l;
        if (i === 2) return `${l}${sep}Matricule`;
        return l.split(sep)[1]?.trim() ? `${l}${sep}24LC${String(i + 1).padStart(2, "0")}` : `${l}${sep}`;
      })
      .join("\r\n");
  };
  const lireFixture = (nom: string) => analyserListe(avecMatricule(decoderFichier(readFileSync(new URL(`./fixtures/${nom}`, import.meta.url)))), AUJOURDHUI);
  const resume = (nom: string) =>
    Object.fromEntries(lireFixture(nom).lignes.map((l) => [l.ligne, l.saisie ? `${l.saisie.nom} ${l.saisie.dateNaissance} ${l.saisie.telephone ?? "-"}` : `REJET ${l.erreurs[0]}`]));

  for (const fichier of ["excel-dates-fr.csv", "excel-csv-utf8.csv"]) {
    it(`${fichier} : en-tête sous le titre, dates JJ/MM, téléphones réparés ou signalés`, () => {
      const r = lireFixture(fichier);
      expect(r.erreurFichier).toBeNull();
      expect(r.ligneEntete).toBe(3);
      expect(r.formatDates).toBe("JJ/MM/AAAA");
      expect(resume(fichier)).toEqual({
        4: "MOUKALA 2005-03-12 +242061234567",
        5: "NGOMA 2004-01-25 -",
        6: "ÉLENGA 2003-11-02 +242065554433",
        7: "KOUBA 2004-07-30 -",
        10: "MABIALA 2003-07-05 +242066778899",
        11: "REJET Date de naissance « 05/07/03 » : année sur deux chiffres, écrire l'année entière (ex. 2003).",
        12: "moukala 2005-03-12 -",
        13: "SITA 2002-02-04 -",
      });
      expect(r.lignes.find((x) => x.ligne === 4)!.saisie?.parent).toEqual({ nom: "MOUKALA", prenom: "Jean", contact: "+242051234567", lienFiliation: "Père" });
      expect(r.lignes.find((x) => x.ligne === 7)!.avertissements[0]).toContain("notation scientifique");
    });
  }

  it("excel-dates-us.csv : un Excel réglé à l'américaine donne les mêmes dates de naissance", () => {
    const r = lireFixture("excel-dates-us.csv");
    expect(r.formatDates).toBe("MM/JJ/AAAA (Excel réglé à l'américaine)");
    const fr = resume("excel-dates-fr.csv");
    const us = resume("excel-dates-us.csv");
    for (const ligne of [4, 5, 6, 7, 12, 13]) expect(us[ligne]).toBe(fr[ligne]);
  });
});

describe("colonne matricule (carte déjà imprimée)", () => {
  const lire = (...lignes: string[]) => analyserListe(["nom;prenom;date_naissance;classe;matricule", ...lignes].join("\r\n"), AUJOURDHUI);

  it("reprend le matricule de la carte, espaces et minuscules tolérés", () => {
    expect(lire("BOUTSINDI;Divin Michel;05/05/2004;L1 GL;24 lc 05").lignes[0].saisie?.matricule).toBe("24LC05");
  });

  it("refuse la ligne quand la case matricule est vide", () => {
    const [l] = lire("MBONGO;Esther;05/07/2005;L1 GL;").lignes;
    expect(l.saisie).toBeNull();
    expect(l.erreurs[0]).toContain("Matricule vide");
  });

  it("rejette la ligne si le matricule est illisible, plutôt que d'en donner un autre", () => {
    const [l] = lire("A;B;01/01/2004;L1 GL;CIRAS-12").lignes;
    expect(l.saisie).toBeNull();
    expect(l.erreurs[0]).toContain("LIC-INFO1A-AP-01-26");
    expect(l.erreurs[0]).toContain("24LC05");
  });

  it("reconnaît les en-têtes des listes de la Scolarité : « NOM (S) », « PRÉNOM (S) », « MATRICULE »", () => {
    const r = analyserListe(["N°;MATRICULE;NOM (S);PRÉNOM (S);GENRE;date_naissance;classe", "01;LIC-TA3-AP-47-26;ADOUA;Presly Amour;Féminin;05/05/2004;LIC 3 AP"].join("\r\n"), AUJOURDHUI);
    expect(r.erreurFichier).toBeNull();
    expect(r.lignes[0].saisie).toMatchObject({ nom: "ADOUA", prenom: "Presly Amour", matricule: "LIC-TA3-AP-47-26", classe: "LIC 3 AP" });
  });

  it("reprend le matricule au format des listes 2026-2027, tel quel", () => {
    const { lignes } = lire("ADOUA;Presly Amour;05/05/2004;LIC 3 AP;LIC-TA3-AP-47-26", "AKOLI;Norcia Prefina;12/03/2005;LIC 1 AP;lic ta1 an 15 26");
    expect(lignes.map((l) => l.saisie?.matricule)).toEqual(["LIC-TA3-AP-47-26", "LIC-TA1-AN-15-26"]);
    expect(lignes.every((l) => l.erreurs.length === 0)).toBe(true);
  });
});
