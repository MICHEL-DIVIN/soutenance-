import type { Referentiel, SemestreAnnee } from "./types";

// Structure LMD lue dans GET /referentiel : l'application mobile est un projet Expo séparé, qui ne peut pas
// importer web/lib (voir la note en tête de lib/types.ts).
//
// Catalogue fixe des niveaux « Licence 1 » à « Master 2 » (ids "niv_L1" à "niv_M2"). Les semestres S1 à S10 sont
// propres à chaque parcours (identifiants lus dans le référentiel, jamais écrits en dur), chacun au niveau d'ordre
// ceil(numero / 2). Une classe a un parcours (qui donne la filière), un niveau et une salle ; une année porte un
// semestre daté par parcours et par numéro (`annees[].semestres`).

type RefLmd = Pick<Referentiel, "niveaux" | "semestres" | "annees" | "anneeCouranteId" | "aujourdhui">;
type RefClasse = Pick<Referentiel, "classes" | "niveaux"> & Partial<Pick<Referentiel, "parcours" | "filieres">>;

/** « Licence 3 », ou `null` si le niveau est inconnu. */
export function libelleNiveau(referentiel: Pick<Referentiel, "niveaux">, niveauId: string | null | undefined): string | null {
  return referentiel.niveaux?.find((n) => n.id === niveauId)?.libelle ?? null;
}

/** Classe du référentiel avec ses libellés : niveau (« Licence 1 »), parcours et filière (via le parcours). */
export function infosClasse(referentiel: RefClasse, classeId: string | null | undefined) {
  const classe = referentiel.classes.find((c) => c.id === classeId);
  if (!classe) return null;
  const parcours = referentiel.parcours?.find((p) => p.id === classe.parcoursId) ?? null;
  const filiere = parcours ? (referentiel.filieres?.find((f) => f.id === parcours.filiereId) ?? null) : null;
  return { ...classe, niveau: libelleNiveau(referentiel, classe.niveauId), parcours: parcours?.nom ?? null, filiere: filiere?.nom ?? null };
}

/** Étiquette prête à afficher : « S5 ». */
export const libelleSemestre = (s: Pick<SemestreAnnee, "numero">) => `S${s.numero}`;

/** Semestres de l'année courante (avec leurs dates) qui relèvent d'un niveau : pour un parcours donné, deux au plus
 * (impair et pair) ; sans parcours, ceux de tous les parcours à ce niveau. */
export function semestresDuNiveau(referentiel: RefLmd, niveauId: string, parcoursId?: string | null): SemestreAnnee[] {
  const annee = referentiel.annees.find((a) => a.id === referentiel.anneeCouranteId);
  const duNiveau = new Set(
    (referentiel.semestres ?? []).filter((s) => s.niveauId === niveauId && (!parcoursId || s.parcoursId === parcoursId)).map((s) => s.id)
  );
  return (annee?.semestres ?? []).filter((s) => duNiveau.has(s.semestreId)).sort((a, b) => a.numero - b.numero);
}

/** Choix du semestre « courant » dans une liste datée : en cours en priorité, sinon le plus proche à venir, sinon le
 * dernier passé. */
function courant(liste: SemestreAnnee[], aujourdhui: string): SemestreAnnee | null {
  const enCours = liste.find((s) => s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin);
  if (enCours) return enCours;
  const avenir = liste.filter((s) => s.dateDebut > aujourdhui).sort((a, b) => (a.dateDebut > b.dateDebut ? 1 : -1));
  if (avenir[0]) return avenir[0];
  return [...liste].sort((a, b) => (a.dateFin > b.dateFin ? -1 : 1))[0] ?? null;
}

/** Semestre en cours pour un niveau (S1 ou S2 pour une Licence 1, S9 ou S10 pour un Master 2), dans un parcours s'il
 * est donné. Les semestres d'une même année n'ont pas forcément les mêmes dates d'un niveau ou d'un parcours à
 * l'autre : on regarde toujours le niveau et le parcours. */
export function semestreCourantDuNiveau(referentiel: RefLmd, niveauId: string | null | undefined, parcoursId?: string | null): SemestreAnnee | null {
  if (!niveauId) return null;
  return courant(semestresDuNiveau(referentiel, niveauId, parcoursId), referentiel.aujourdhui);
}

/** Semestre en cours d'une classe du référentiel (par son parcours et son niveau). */
export function semestreCourantDeClasse(referentiel: RefLmd & Pick<Referentiel, "classes">, classeId: string | null | undefined): SemestreAnnee | null {
  const classe = referentiel.classes.find((c) => c.id === classeId);
  return classe ? semestreCourantDuNiveau(referentiel, classe.niveauId, classe.parcoursId) : null;
}

/** Pour un enseignant, dont les classes peuvent relever de plusieurs niveaux et parcours : début de la période « ce semestre »
 * pour ses propres statistiques, assez tôt pour ne rater les séances d'aucun niveau. */
export function debutPeriodeTousNiveaux(referentiel: RefLmd): string | undefined {
  const debuts = (referentiel.niveaux ?? []).map((n) => semestreCourantDuNiveau(referentiel, n.id)?.dateDebut).filter((d): d is string => Boolean(d));
  return debuts.length ? debuts.reduce((a, b) => (a < b ? a : b)) : undefined;
}

/** Semestres d'un ECUE : ceux de son UE, du plus petit numéro au plus grand (RG3, un ECUE se déroule dans les
 * semestres de son UE). */
export function semestresDeEcue(referentiel: Pick<Referentiel, "semestres"> & Partial<Pick<Referentiel, "ues" | "unites">>, ecueId: string) {
  const ecue = referentiel.ues?.find((e) => e.id === ecueId);
  const unite = ecue ? referentiel.unites?.find((u) => u.id === ecue.uniteId) : undefined;
  const ids = new Set(unite?.semestreIds ?? []);
  return referentiel.semestres.filter((s) => ids.has(s.id)).sort((a, b) => a.numero - b.numero);
}

/** Premier semestre d'un ECUE (le seul, le plus souvent). */
export function semestreDeEcue(referentiel: Pick<Referentiel, "semestres"> & Partial<Pick<Referentiel, "ues" | "unites">>, ecueId: string) {
  return semestresDeEcue(referentiel, ecueId)[0] ?? null;
}
