import type { Niveau, Parcours, Semestre, SemestreAnnee, UE, UniteEnseignement } from "./domain";

/**
 * Structure LMD vue par le web : cycles, filières, parcours, niveaux (catalogue « niv_L1 » à « niv_M2 ») et
 * semestres (S1 à S10, propres à une filière, un cycle et un niveau, et facultativement à un parcours ; identifiants
 * lus dans le référentiel, jamais écrits en dur). Une UE appartient à un seul semestre ; un ECUE se déroule dans le
 * semestre de son UE (RG3).
 * Ces fonctions lisent le référentiel, elles ne calculent rien de leur côté.
 */

type RefLmd = {
  niveaux: Niveau[];
  semestres: Semestre[];
  unites: UniteEnseignement[];
  parcours: Parcours[];
  annees: { id: string; libelle: string; semestres?: SemestreAnnee[] }[];
};

/** « S5 » pour le semestre numéro 5. */
export const libelleNumero = (numero: number) => `S${numero}`;

/** Libellé court d'un niveau : « L3 » pour « Licence 3 » (ou le libellé tel quel s'il ne suit pas ce modèle). */
export function abregeNiveau(niveau: Pick<Niveau, "libelle"> | undefined): string {
  if (!niveau) return "-";
  const m = /^(Licence|Master)\s+(\d)$/i.exec(niveau.libelle.trim());
  return m ? `${m[1][0].toUpperCase()}${m[2]}` : niveau.libelle;
}

export function niveauDe(ref: Pick<RefLmd, "niveaux">, niveauId: string | null | undefined): Niveau | undefined {
  return niveauId ? ref.niveaux.find((n) => n.id === niveauId) : undefined;
}

/** Niveaux triés dans l'ordre du cursus (Licence 1 d'abord). */
export function niveauxTries(ref: Pick<RefLmd, "niveaux">): Niveau[] {
  return [...ref.niveaux].sort((a, b) => a.ordre - b.ordre);
}

export function semestreDuCatalogue(ref: Pick<RefLmd, "semestres">, semestreId: string | null | undefined): Semestre | undefined {
  return semestreId ? ref.semestres.find((s) => s.id === semestreId) : undefined;
}

/** « S5 · L3 » pour un sélecteur de semestre. */
export function libelleSemestreCatalogue(ref: Pick<RefLmd, "niveaux">, s: Semestre): string {
  return `${libelleNumero(s.numero)} · ${abregeNiveau(niveauDe(ref, s.niveauId))}`;
}

/** Les semestres d'un parcours, du S1 au S10. */
export function semestresDuParcours(ref: Pick<RefLmd, "semestres">, parcoursId: string | null | undefined): Semestre[] {
  return parcoursId ? ref.semestres.filter((s) => s.parcoursId === parcoursId).sort((a, b) => a.numero - b.numero) : [];
}

/** Les deux semestres d'un niveau dans un parcours (S5 et S6 de Génie logiciel pour la Licence 3). */
export function semestresDuNiveau(ref: Pick<RefLmd, "semestres">, niveauId: string, parcoursId: string): Semestre[] {
  return semestresDuParcours(ref, parcoursId).filter((s) => s.niveauId === niveauId);
}

/** UE qui regroupe un ECUE. */
export function uniteDe(ref: Pick<RefLmd, "unites">, ue: Pick<UE, "uniteId"> | null | undefined): UniteEnseignement | undefined {
  return ue ? ref.unites.find((u) => u.id === ue.uniteId) : undefined;
}

/** Semestre d'une UE (une UE appartient à un seul semestre, modèle du CFI), sous forme de liste vide ou à un élément. */
export function semestresDeUnite(ref: Pick<RefLmd, "semestres">, unite: Pick<UniteEnseignement, "semestreId"> | null | undefined): Semestre[] {
  const s = semestreDuCatalogue(ref, unite?.semestreId);
  return s ? [s] : [];
}

/** « S5 · S6 » : les numéros des semestres d'une UE. */
export function libelleSemestresUnite(ref: Pick<RefLmd, "semestres">, unite: Pick<UniteEnseignement, "semestreId"> | null | undefined): string {
  const liste = semestresDeUnite(ref, unite);
  return liste.length ? liste.map((s) => libelleNumero(s.numero)).join(" · ") : "-";
}

/** Semestre d'un ECUE : celui de son UE. */
export function semestreDeEcue(ref: Pick<RefLmd, "unites" | "semestres">, ue: Pick<UE, "uniteId"> | null | undefined): Semestre | undefined {
  return semestresDeUnite(ref, uniteDe(ref, ue))[0];
}

/** Numéro du semestre d'un ECUE (5 pour S5), `null` si son UE est introuvable. */
export function numeroSemestreEcue(ref: Pick<RefLmd, "unites" | "semestres">, ue: Pick<UE, "uniteId"> | null | undefined): number | null {
  return semestreDeEcue(ref, ue)?.numero ?? null;
}

/** Libellé d'un ECUE dans une liste de choix : « S5 · Réseaux », ou le nom seul si son semestre est inconnu. */
export function libelleUe(ref: Pick<RefLmd, "unites" | "semestres">, u: Pick<UE, "nom" | "uniteId">): string {
  const n = numeroSemestreEcue(ref, u);
  return n ? `${libelleNumero(n)} · ${u.nom}` : u.nom;
}

/** Ordre des listes d'ECUE : par semestre (S1 d'abord), puis par nom. */
export function trierUes<T extends Pick<UE, "nom" | "uniteId">>(ref: Pick<RefLmd, "unites" | "semestres">, ues: T[]): T[] {
  return [...ues].sort((a, b) => (numeroSemestreEcue(ref, a) ?? 99) - (numeroSemestreEcue(ref, b) ?? 99) || a.nom.localeCompare(b.nom, "fr"));
}

/** Libellé d'une classe pour une ligne de détail : « Licence 3 · Génie logiciel ». */
export function detailClasse(ref: Pick<RefLmd, "niveaux" | "parcours">, c: { niveauId: string | null; parcoursId: string | null }): string {
  const niveau = niveauDe(ref, c.niveauId)?.libelle ?? "-";
  const parcours = ref.parcours.find((p) => p.id === c.parcoursId)?.nom ?? "-";
  return `${niveau} · ${parcours}`;
}

/** Un semestre d'une année, aplati avec son année et ce que dit le catalogue (type, niveau). */
export type SemestreDate = Omit<SemestreAnnee, "niveauId" | "anneeId"> & { anneeId: string; type: Semestre["type"] | null; niveauId: string | null; libelle: string };

/** Les semestres datés des années du référentiel (un par parcours et par numéro), du plus tôt au plus tard. */
export function semestresDates(ref: Pick<RefLmd, "annees" | "semestres">, anneeId?: string): SemestreDate[] {
  return ref.annees
    .filter((a) => !anneeId || a.id === anneeId)
    .flatMap((a) =>
      (a.semestres ?? []).map((s) => {
        const cat = semestreDuCatalogue(ref, s.semestreId);
        return { ...s, anneeId: a.id, parcoursId: s.parcoursId ?? cat?.parcoursId ?? null, type: cat?.type ?? null, niveauId: cat?.niveauId ?? s.niveauId ?? null, libelle: libelleNumero(s.numero) };
      })
    )
    .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || a.numero - b.numero);
}

/** Semestre daté d'une année pour un semestre d'un parcours (S5 de Génie logiciel en 2026-2027), s'il est ouvert. */
export function semestreAnneeDe(ref: Pick<RefLmd, "annees" | "semestres">, anneeId: string, semestreId: string): SemestreDate | undefined {
  return semestresDates(ref, anneeId).find((s) => s.semestreId === semestreId);
}

/** Période du calendrier : les semestres d'une année qui partagent les mêmes dates (S1 · S3 · S5 en même temps, pour
 * tous les parcours qui les ont). Le libellé ne répète pas un numéro. */
export type PeriodeSemestres = { id: string; ids: string[]; anneeId: string; libelle: string; dateDebut: string; dateFin: string };

export function periodesSemestres(ref: Pick<RefLmd, "annees" | "semestres">, anneeId?: string): PeriodeSemestres[] {
  const groupes = new Map<string, SemestreDate[]>();
  for (const s of semestresDates(ref, anneeId)) {
    const cle = `${s.anneeId}|${s.dateDebut}|${s.dateFin}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), s]);
  }
  return [...groupes.values()].map((liste) => ({
    id: liste[0].id,
    ids: liste.map((s) => s.id),
    anneeId: liste[0].anneeId,
    libelle: [...new Set(liste.map((s) => s.libelle))].join(" · "),
    dateDebut: liste[0].dateDebut,
    dateFin: liste[0].dateFin,
  }));
}

/** Libellé « S5 · Réseaux » d'un ECUE connu seulement par son identifiant et son nom (vue renvoyée par l'API). */
export function libelleUeParId(ref: (Pick<RefLmd, "unites" | "semestres"> & { ues: UE[] }) | null | undefined, id: string, nom: string): string {
  const ue = ref?.ues.find((u) => u.id === id);
  return ref && ue ? libelleUe(ref, ue) : nom;
}

/** Semestres d'une classe du catalogue : ceux de sa filière, de son cycle et de son niveau, communs à la filière ou
 * propres à son parcours (S5 et S6 pour une Licence 3). Vide si la classe n'a pas de filière ou de niveau. */
export function semestresDeClasse(
  ref: Pick<RefLmd, "semestres">,
  c: { filiereId: string | null; cycleId: string | null; niveauId: string | null; parcoursId: string | null } | null | undefined,
): Semestre[] {
  if (!c?.filiereId || !c.niveauId) return [];
  return ref.semestres
    .filter((s) => s.filiereId === c.filiereId && s.niveauId === c.niveauId && (!c.cycleId || s.cycleId === c.cycleId) && (s.parcoursId === null || s.parcoursId === c.parcoursId))
    .sort((a, b) => a.numero - b.numero);
}
