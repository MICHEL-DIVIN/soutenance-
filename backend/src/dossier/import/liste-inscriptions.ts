import { erreurFormatTelephone, normaliserTelephone } from "../../auth/securite.js";
import { normaliserLibelle } from "../../common/util/texte.js";
import { lireMatricule, MESSAGE_MATRICULE_ILLISIBLE } from "../matricule.js";
import type { LienFiliation } from "../entities/enums.js";

/**
 * CU9 - lecture de la liste des inscriptions tenue par la secrétaire (CSV enregistré depuis Excel). Fonctions pures,
 * sans base : la confrontation aux classes et aux étudiants déjà connus se fait dans `ImportInscriptionsService`.
 * Les cas traités ici ont été relevés sur de vrais fichiers produits par Excel (voir `fixtures/`).
 */

export const LIGNES_MAX = 2000;
/** Lignes parcourues pour trouver l'en-tête : la secrétaire met souvent un titre au-dessus du tableau. */
const LIGNES_AVANT_ENTETE = 10;

export type ParentImporte = { nom: string; prenom: string; contact: string; lienFiliation: LienFiliation };

/** Le lien de filiation est une liste fermée (« Mère », « Père », « Tuteur ») : la colonne libre du fichier y est
 * ramenée - « maman », « MERE », « mère » donnent « Mère » ; tout autre lien (oncle, grand-mère, tante…) devient
 * « Tuteur », le seul qui puisse se répéter. */
export function lienFiliationDe(texte: string): LienFiliation {
  const cle = normaliserLibelle(texte);
  if (["mere", "maman", "la_mere"].includes(cle)) return "Mère";
  if (["pere", "papa", "le_pere"].includes(cle)) return "Père";
  return "Tuteur";
}

export type SaisieInscription = {
  nom: string;
  prenom: string;
  /** AAAA-MM-JJ ; `null` : les listes de la Scolarité 2026-2027 ne la donnent pas. */
  dateNaissance: string | null;
  /** Vide : liste d'une seule classe, choisie au moment de l'import (la classe est dans le titre de la liste). */
  classe: string;
  /** Normalisé (chiffres et « + ») ; `null` si absent ou illisible. */
  telephone: string | null;
  /** AAAA-MM-JJ ; `null` : date du jour à l'import. */
  dateInscription: string | null;
  parent: ParentImporte | null;
  /** Matricule de la liste (« LIC-INFO1A-AP-01-26 ») ou d'une ancienne carte (« 24LC05 »), repris tel quel.
   * Obligatoire : c'est l'identifiant de connexion de l'étudiant, l'import n'en invente pas. */
  matricule: string;
};

/** `ligne` : numéro de ligne tel qu'Excel l'affiche. `erreurs` rejettent la ligne ; `avertissements` non. */
export type LigneLue = { ligne: number; brut: Record<Colonne, string>; saisie: SaisieInscription | null; erreurs: string[]; avertissements: string[] };

/** Ordre jour/mois des dates écrites avec « / », « - » ou « . » : déduit du fichier entier (voir `ordreDesDates`). */
export type OrdreDates = "JM" | "MJ";

export type ResultatLecture = {
  erreurFichier: string | null;
  lignes: LigneLue[];
  /** Numéro de la ligne d'en-tête dans Excel (1 sans titre au-dessus). */
  ligneEntete: number;
  /** Comment les dates ont été lues, à montrer dans l'aperçu. */
  formatDates: string;
};

const COLONNES = {
  // « NOM (S) » / « PRÉNOM (S) » : en-têtes des listes de la Scolarité 2026-2027.
  nom: ["nom", "noms", "nom_s", "nom_etudiant", "nom_de_l_etudiant"],
  prenom: ["prenom", "prenoms", "prenom_s", "prenom_etudiant", "prenom_de_l_etudiant"],
  dateNaissance: ["date_naissance", "date_de_naissance", "naissance", "ne_le", "nee_le", "ne_e_le", "date_naiss"],
  classe: ["classe", "niveau_classe"],
  telephone: ["telephone", "tel", "contact", "numero", "telephone_etudiant", "tel_etudiant", "numero_de_telephone"],
  dateInscription: ["date_inscription", "date_d_inscription"],
  parentNom: ["parent_nom", "nom_parent", "nom_du_parent", "nom_du_tuteur"],
  parentPrenom: ["parent_prenom", "prenom_parent", "prenom_du_parent", "prenom_du_tuteur"],
  parentTelephone: ["parent_telephone", "telephone_parent", "tel_parent", "contact_parent", "telephone_du_parent", "telephone_du_tuteur"],
  parentLien: ["parent_lien", "lien", "lien_parent", "lien_filiation", "lien_de_parente"],
  matricule: ["matricule", "matricules", "n_matricule", "no_matricule", "num_matricule", "numero_matricule", "numero_de_matricule"],
} as const;

export type Colonne = keyof typeof COLONNES;
/** Les listes de la Scolarité n'ont ni date de naissance ni colonne classe (une liste par classe, nommée dans le
 * titre) : seuls nom, prénom et matricule sont exigés. La classe se choisit alors à l'import. */
export const COLONNES_OBLIGATOIRES: Colonne[] = ["nom", "prenom", "matricule"];

/** En-tête du modèle remis à la secrétaire (page d'import du site). `matricule` : celui de la liste de la
 * Scolarité (« LIC-INFO1A-AP-01-26 »), obligatoire ; `classe` et `date_naissance` sont facultatives. */
export const ENTETE_MODELE = "nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien;matricule";

/** Excel enregistre le CSV en Windows-1252 sauf si l'on choisit « CSV UTF-8 » : on essaie UTF-8 strict, et l'on se
 * replie sur Windows-1252 au premier octet invalide (sinon « Élodie » devient « �lodie »). */
export function decoderFichier(contenu: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(contenu);
  } catch {
    return new TextDecoder("windows-1252").decode(contenu);
  }
}

/** Déplacée dans `common/util/texte.ts` (partagée avec les contrôles de doublons de la structure académique). */
export { normaliserLibelle };

/** Clé d'identité d'un étudiant (doublons, réinscription) : nom et prénom sans casse ni accents + naissance.
 * `null` sans date de naissance : un nom seul ne suffit pas (homonymes), le matricule identifie alors l'étudiant. */
export function cleIdentite(nom: string, prenom: string, dateNaissance: string | null): string | null {
  return dateNaissance ? `${normaliserLibelle(nom)}|${normaliserLibelle(prenom)}|${dateNaissance}` : null;
}

/** Séparateur deviné sur les premières lignes : Excel en français exporte en « ; », ailleurs en « , ». */
function deviner(debut: string): string {
  const compte = (c: string) => debut.split(c).length - 1;
  return [";", ",", "\t"].reduce((a, b) => (compte(b) > compte(a) ? b : a), ";");
}

/**
 * CSV RFC 4180 : champs entre guillemets (avec « "" » échappé et retours à la ligne), BOM UTF-8 ignoré. Rend
 * TOUS les enregistrements, vides compris : leur rang est le numéro de ligne affiché par Excel.
 */
export function lireEnregistrements(texte: string): string[][] {
  const source = texte.replace(/^﻿/, "");
  const sep = deviner(source.split(/\r?\n/, LIGNES_AVANT_ENTETE).join("\n"));
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (guillemets) {
      if (c === '"' && source[i + 1] === '"') {
        champ += '"';
        i++;
      } else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"' && champ === "") guillemets = true;
    else if (c === sep) {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = "";
    } else champ += c;
  }
  if (champ !== "" || ligne.length) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  return lignes;
}

const estVide = (valeurs: string[]) => valeurs.every((v) => v.trim() === "");

/** Enregistrements non vides seulement (lignes faites de séparateurs comprises). */
export function lireCsv(texte: string): string[][] {
  return lireEnregistrements(texte).filter((l) => !estVide(l));
}

const DATE_COURTE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/;

/**
 * Excel écrit les dates selon le réglage régional du poste : 12/03/2005 en France, 3/12/2005 aux États-Unis. Une
 * date seule est souvent ambiguë ; le fichier entier ne l'est presque jamais : un jour supérieur à 12 en première
 * position impose JJ/MM, en seconde position MM/JJ. Sans indice, on suppose l'usage français.
 */
export function ordreDesDates(dates: string[]): { ordre: OrdreDates; certain: boolean } | { erreur: string } {
  let jm = 0;
  let mj = 0;
  for (const d of dates) {
    const r = DATE_COURTE.exec(d.trim().split(/[ T]/)[0]);
    if (!r) continue;
    if (Number(r[1]) > 12) jm++;
    if (Number(r[2]) > 12) mj++;
  }
  if (jm && mj) return { erreur: "Les dates du fichier mélangent jour/mois et mois/jour : uniformisez la colonne (Excel : Format de cellule > Date)." };
  return { ordre: mj ? "MJ" : "JM", certain: jm > 0 || mj > 0 };
}

/** JJ/MM/AAAA (ou MM/JJ/AAAA selon `ordre`), avec « / », « - » ou « . », ou AAAA-MM-JJ ; heure ajoutée ignorée. */
export function lireDate(texte: string, ordre: OrdreDates = "JM"): string | null {
  const t = texte.trim().split(/[ T]/)[0];
  let j: number, m: number, a: number;
  let r = DATE_COURTE.exec(t);
  if (r && r[3].length === 4) [j, m, a] = ordre === "JM" ? [Number(r[1]), Number(r[2]), Number(r[3])] : [Number(r[2]), Number(r[1]), Number(r[3])];
  else if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) [a, m, j] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return d.toISOString().slice(0, 10);
}

function messageDate(brut: string, quoi: string, ordre: OrdreDates): string {
  const r = DATE_COURTE.exec(brut.trim().split(/[ T]/)[0]);
  if (r && r[3].length !== 4) return `${quoi} « ${brut} » : année sur deux chiffres, écrire l'année entière (ex. 2003).`;
  return `${quoi} « ${brut} » illisible (attendu ${ordre === "JM" ? "JJ/MM/AAAA" : "MM/JJ/AAAA"}).`;
}

/**
 * Le téléphone est facultatif : un numéro inutilisable n'empêche jamais l'inscription, il est signalé à compléter.
 * Deux dégâts d'Excel sont reconnus. Un numéro saisi comme un nombre perd son 0 initial (061234567 → 61234567) :
 * au Congo, un numéro de 8 chiffres commençant par 4, 5 ou 6 est un 04/05/06 amputé, le 0 est rétabli. Un numéro
 * long passe en notation scientifique (2.42066E+11) : ses derniers chiffres sont perdus, impossible de le rétablir.
 */
export function lireTelephone(brut: string, quoi: string): { numero: string | null; avertissement: string | null } {
  const t = brut.trim();
  if (!t) return { numero: null, avertissement: null };
  if (/^\d+([.,]\d+)?E\+?\d+$/i.test(t.replace(/\s/g, ""))) {
    return { numero: null, avertissement: `${quoi} « ${t} » abîmé par Excel (notation scientifique, chiffres perdus) : à compléter. Mettez la colonne au format Texte.` };
  }
  const n = normaliserTelephone(t);
  if (!erreurFormatTelephone(n)) return { numero: n, avertissement: null };
  if (/^[456]\d{7}$/.test(n)) return { numero: normaliserTelephone(`0${n}`), avertissement: `${quoi} « ${t} » : 0 initial effacé par Excel, rétabli (0${n}).` };
  return { numero: null, avertissement: `${quoi} « ${t} » illisible ou non congolais (9 chiffres, ex. 06 123 45 67) : à compléter.` };
}

function positions(entete: string[]): Record<Colonne, number> {
  const libelles = entete.map(normaliserLibelle);
  const position = {} as Record<Colonne, number>;
  for (const cle of Object.keys(COLONNES) as Colonne[]) position[cle] = libelles.findIndex((e) => (COLONNES[cle] as readonly string[]).includes(e));
  return position;
}

/**
 * Lit le fichier et contrôle chaque ligne isolément (format, champs obligatoires). Ne lève jamais : un problème de
 * fichier est rendu dans `erreurFichier`, un problème de ligne dans `LigneLue.erreurs`. `aujourdhui` (AAAA-MM-JJ)
 * borne les dates de naissance.
 */
export function analyserListe(texte: string, aujourdhui: string): ResultatLecture {
  const vide = (erreurFichier: string, ligneEntete = 1): ResultatLecture => ({ erreurFichier, lignes: [], ligneEntete, formatDates: "" });
  const tableau = lireEnregistrements(texte);

  // En-tête : la première des 10 premières lignes qui porte le nom, le prénom et au moins une autre colonne connue
  // (le titre « LISTE DES ÉTUDIANTS - LIC 1 INFO A » placé au-dessus est sauté).
  const candidates = tableau.slice(0, LIGNES_AVANT_ENTETE).map((valeurs, i) => {
    const p = positions(valeurs);
    return { i, p, trouvees: (Object.keys(COLONNES) as Colonne[]).filter((c) => p[c] >= 0).length, valeurs };
  });
  const entete = candidates.find((c) => c.p.nom >= 0 && c.p.prenom >= 0 && c.trouvees >= 3) ?? null;
  if (!entete) {
    const libelles = candidates.flatMap((c) => c.valeurs.map(normaliserLibelle));
    if (libelles.some((l) => /^noms?_et_prenoms?$/.test(l))) {
      return vide("La colonne « NOM ET PRÉNOMS » mélange nom et prénom : séparez-la en deux colonnes « Nom » et « Prénom » (Excel : Données > Convertir).");
    }
    return vide(`En-tête introuvable : il faut au moins les colonnes matricule, nom et prenom. En-tête du modèle : ${ENTETE_MODELE}`);
  }
  const position = entete.p;
  const ligneEntete = entete.i + 1;
  const manquantes = COLONNES_OBLIGATOIRES.filter((c) => position[c] < 0);
  if (manquantes.length) {
    return vide(`Colonne obligatoire absente de l'en-tête (ligne ${ligneEntete}) : ${manquantes.map((c) => COLONNES[c][0]).join(", ")}.`, ligneEntete);
  }

  // Une ligne sans aucune donnée reconnue (vide, ou seulement « N° » numéroté d'avance) est ignorée sans bruit.
  const brutes = tableau
    .map((valeurs, i) => {
      const brut = {} as Record<Colonne, string>;
      for (const cle of Object.keys(COLONNES) as Colonne[]) brut[cle] = position[cle] >= 0 ? (valeurs[position[cle]] ?? "").trim() : "";
      return { numero: i + 1, brut };
    })
    .slice(entete.i + 1)
    .filter(({ brut }) => Object.values(brut).some((v) => v !== ""));
  if (brutes.length === 0) return vide("Le fichier ne contient aucune inscription sous la ligne d'en-tête.", ligneEntete);
  if (brutes.length > LIGNES_MAX) return vide(`Le fichier dépasse ${LIGNES_MAX} lignes : découpez-le par classe.`, ligneEntete);

  const ordre = ordreDesDates(brutes.flatMap(({ brut }) => [brut.dateNaissance, brut.dateInscription]));
  if ("erreur" in ordre) return vide(ordre.erreur, ligneEntete);
  // Liste sans aucune date (listes de la Scolarité) : rien à annoncer dans l'aperçu.
  const aucuneDate = brutes.every(({ brut }) => !brut.dateNaissance && !brut.dateInscription);
  const formatDates = aucuneDate ? "" : `${ordre.ordre === "JM" ? "JJ/MM/AAAA" : "MM/JJ/AAAA (Excel réglé à l'américaine)"}${ordre.certain ? "" : ", supposé : aucune date du fichier ne permet de trancher"}`;

  const lignes = brutes.map(({ numero, brut }): LigneLue => {
    const erreurs: string[] = [];
    const avertissements: string[] = [];

    for (const c of COLONNES_OBLIGATOIRES) {
      if (brut[c]) continue;
      erreurs.push(c === "matricule" ? "Matricule vide : ligne refusée, le matricule de la liste de la Scolarité est obligatoire." : `Colonne « ${COLONNES[c][0]} » vide.`);
    }
    const dateNaissance = brut.dateNaissance ? lireDate(brut.dateNaissance, ordre.ordre) : null;
    if (brut.dateNaissance && !dateNaissance) erreurs.push(messageDate(brut.dateNaissance, "Date de naissance", ordre.ordre));
    else if (dateNaissance && (dateNaissance > aujourdhui || dateNaissance < "1900-01-01")) erreurs.push(`Date de naissance « ${brut.dateNaissance} » impossible.`);
    const dateInscription = brut.dateInscription ? lireDate(brut.dateInscription, ordre.ordre) : null;
    if (brut.dateInscription && !dateInscription) erreurs.push(messageDate(brut.dateInscription, "Date d'inscription", ordre.ordre));

    const tel = lireTelephone(brut.telephone, "Téléphone");
    if (tel.avertissement) avertissements.push(tel.avertissement);

    // Un matricule illisible rejette la ligne : en attribuer un autre en silence donnerait à l'étudiant un
    // identifiant différent de celui de sa carte.
    const matricule = brut.matricule ? lireMatricule(brut.matricule) : null;
    if (brut.matricule && !matricule) erreurs.push(MESSAGE_MATRICULE_ILLISIBLE(brut.matricule));

    // Un parent inexploitable est écarté, l'étudiant reste inscrit : le parent s'ajoute ensuite dans le dossier.
    let parent: ParentImporte | null = null;
    if (brut.parentNom || brut.parentPrenom || brut.parentTelephone) {
      const telParent = lireTelephone(brut.parentTelephone, "Téléphone du parent");
      if (!brut.parentNom) avertissements.push("Parent sans nom : non enregistré.");
      else if (!brut.parentTelephone) avertissements.push("Parent sans téléphone : non enregistré, il ne pourrait recevoir aucun SMS d'absence.");
      else if (!telParent.numero) avertissements.push(`${telParent.avertissement} Parent non enregistré.`);
      else {
        if (telParent.avertissement) avertissements.push(telParent.avertissement);
        parent = { nom: brut.parentNom, prenom: brut.parentPrenom, contact: telParent.numero, lienFiliation: lienFiliationDe(brut.parentLien) };
      }
    }

    const saisie: SaisieInscription | null = erreurs.length
      ? null
      : { nom: brut.nom, prenom: brut.prenom, dateNaissance, classe: brut.classe, telephone: tel.numero, dateInscription, parent, matricule: matricule! };
    return { ligne: numero, brut, saisie, erreurs, avertissements };
  });
  return { erreurFichier: null, lignes, ligneEntete, formatDates };
}
