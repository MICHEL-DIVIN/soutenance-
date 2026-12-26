/**
 * Matricule étudiant du CFI-CIRAS. Deux formats coexistent, car l'étudiant garde son matricule de la première à la
 * dernière année :
 *
 * 1. Format des listes de la Scolarité depuis 2026-2027 (`FORMAT_MATRICULE_LISTE`) : « LIC-INFO1A-AP-01-26 »
 *    - `LIC`    : cycle (licence) ;
 *    - `INFO1A` : classe (filière, niveau, groupe : INFO1A, INFO2B, TA3…) ;
 *    - `AP`     : initiales, première lettre du nom puis du prénom (ADOUA Presly → AP) ;
 *    - `01`     : numéro d'ordre ;
 *    - `26`     : année.
 *    Il figure déjà sur la liste remise par la Scolarité : l'application le reprend tel quel, sans le recalculer.
 *
 * 2. Ancien format des cartes (`FORMAT_MATRICULE`) : « 24LC05 », « 25RT45 »
 *    - `24` : année d'entrée, les deux derniers chiffres de la fin de l'année académique (rentrée 2023-2024 → 24) ;
 *    - `LC` : code de matricule de la classe d'entrée, deux lettres renseignées par la direction dans la structure
 *             académique (LA, LC : licence informatique ; AP : administration publique ; RT : réseaux et télécoms…) ;
 *    - `05` : numéro d'ordre sur deux chiffres, compté par année et par code (24LA01 et 24LC01 coexistent).
 *
 * L'application n'attribue JAMAIS de matricule (décision du 9 déc. 2026) : il vient toujours de la Scolarité, à
 * l'import comme à la saisie manuelle. `prefixeMatricule`/`formaterMatricule` ne servent plus qu'au jeu de démo.
 */
export const FORMAT_CODE_MATRICULE = /^[A-Z]{2}$/;

/** Ancien format, tel qu'imprimé sur la carte : préfixe (année + code) en groupe 1, numéro d'ordre en groupe 2. */
export const FORMAT_MATRICULE = /^(\d{2}[A-Z]{2})(\d{2,})$/;

/** Format des listes 2026-2027 : cycle, classe, initiales, numéro d'ordre, année - séparés par des tirets. */
export const FORMAT_MATRICULE_LISTE = /^([A-Z]{2,5})-([A-Z][A-Z0-9]{1,11})-([A-Z]{2})-(\d{1,4})-(\d{2})$/;

/**
 * Normalise un matricule saisi ou lu dans un fichier ; `null` si ce n'est pas un matricule étudiant.
 * - ancien format : « 24 lc 05 », « 25-RT-45 » → « 24LC05 », « 25RT45 » ;
 * - format des listes : « lic info1a ap 01 26 », « LIC-INFO1A-AP 01-26 », tirets typographiques (– —) d'un
 *   traitement de texte → « LIC-INFO1A-AP-01-26 ».
 */
export function lireMatricule(brut: string): string | null {
  const compact = brut.replace(/[\s._\-‐‑‒–—]/g, "").toUpperCase();
  if (FORMAT_MATRICULE.test(compact)) return compact;
  const liste = brut
    .trim()
    .toUpperCase()
    .replace(/[\s._\-‐‑‒–—]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const m = FORMAT_MATRICULE_LISTE.exec(liste);
  // numéro sur deux chiffres au moins, comme sur les listes : « …-AP-1-26 » et « …-AP-01-26 » sont le même étudiant
  return m ? `${m[1]}-${m[2]}-${m[3]}-${m[4].padStart(2, "0")}-${m[5]}` : null;
}

/**
 * Matricule de connexion du personnel des deux divisions, sur le modèle de celui des étudiants : « DAP-MB-01-26 ».
 * - `DAP` ou `DSE` : division des affaires pédagogiques, ou division de la scolarité et des examens ;
 * - `MB`  : initiales, première lettre du nom puis du prénom (MBEMBA Bruno → MB) ;
 * - `01`  : numéro d'ordre dans la division, sur deux chiffres au moins ;
 * - `26`  : année de création du compte.
 */
export const FORMAT_MATRICULE_PERSONNEL = /^(DAP|DSE)-([A-Z]{2})-(\d{2,})-(\d{2})$/;

/** Code de la division dans le matricule du personnel. */
export function codeDivision(fonction: "Direction" | "Gestionnaire de scolarité"): "DAP" | "DSE" {
  return fonction === "Direction" ? "DAP" : "DSE";
}

/** Deux initiales en majuscules sans accent ; « X » remplace une lettre manquante. */
export function initiales(nom: string, prenom: string): string {
  const lettre = (t: string) => t.normalize("NFD").replace(/[^A-Za-z]/g, "").charAt(0).toUpperCase() || "X";
  return `${lettre(nom)}${lettre(prenom)}`;
}

/** « DAP-MB-01-26 » : voir `FORMAT_MATRICULE_PERSONNEL`. */
export function formaterMatriculePersonnel(division: "DAP" | "DSE", nom: string, prenom: string, numero: number, annee: number): string {
  return `${division}-${initiales(nom, prenom)}-${String(numero).padStart(2, "0")}-${String(annee % 100).padStart(2, "0")}`;
}

/** Matricule du personnel tapé librement (« dap mb 1 26 ») ramené à sa forme enregistrée ; `null` sinon. */
export function lireMatriculePersonnel(brut: string): string | null {
  const t = brut.trim().toUpperCase().replace(/[\s._\-‐‑‒–—]+/g, "-").replace(/^-+|-+$/g, "");
  const m = /^(DAP|DSE)-([A-Z]{2})-(\d{1,})-(\d{2})$/.exec(t);
  return m ? `${m[1]}-${m[2]}-${m[3].padStart(2, "0")}-${m[4]}` : null;
}

/** Matricule absent : l'application n'en attribue jamais. */
export const MESSAGE_MATRICULE_OBLIGATOIRE = "Le matricule de la liste de la Scolarité est obligatoire : l'application n'en attribue pas.";

/** Message commun à l'import, à la saisie manuelle et à l'API. */
export function MESSAGE_MATRICULE_ILLISIBLE(brut: string): string {
  return `Matricule « ${brut} » illisible : format attendu LIC-INFO1A-AP-01-26 (ou ancienne carte, ex. 24LC05).`;
}

/** Identifiant de connexion tel que l'étudiant le tape : un matricule est normalisé (casse, espaces, tirets),
 * tout autre identifiant (ENS-0001, DIRECTION…) est seulement débarrassé de ses espaces de bord. */
export function normaliserIdentifiant(brut: string): string {
  return lireMatricule(brut) ?? lireMatriculePersonnel(brut) ?? brut.trim();
}

/** « 24LC » : année d'entrée et code de la classe - jeu de démonstration seulement (voir l'en-tête). */
export function prefixeMatricule(annee: { dateFin: string }, classe: { codeMatricule: string | null }): string {
  return `${annee.dateFin.slice(2, 4)}${classe.codeMatricule}`;
}

/** Numéro d'ordre sur deux chiffres ; au-delà de 99 il s'allonge (24LC100) plutôt que de boucler. */
export function formaterMatricule(prefixe: string, numero: number): string {
  return `${prefixe}${String(numero).padStart(2, "0")}`;
}
