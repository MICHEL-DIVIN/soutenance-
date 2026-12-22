"use client";

import { Select } from "@/components/ui/Select";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import type { Referentiel } from "@/lib/api-types";
import { LIBELLE_NIVEAU, NIVEAUX } from "@/lib/domain";

/** Filtre de classe en cascade (département → niveau → classe), partagé par les listes d'étudiants, de séances… */
export type FiltreClasses = { departementId: string; niveau: string; classeId: string };
export const AUCUNE_CLASSE: FiltreClasses = { departementId: "", niveau: "", classeId: "" };

/** Minuscules sans accents : « Élodie » se trouve en tapant « elodie ». */
export function normaliser(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Vrai si l'un des textes contient la recherche (insensible à la casse et aux accents). Recherche vide : vrai. */
export function correspond(recherche: string, ...textes: (string | null | undefined)[]): boolean {
  const m = normaliser(recherche.trim());
  return !m || textes.some((t) => t != null && normaliser(t).includes(m));
}

/** Classes proposées et règle de rétention d'une ligne, pour la valeur courante du filtre. */
export function classesFiltrees(referentiel: Referentiel | null | undefined, valeur: FiltreClasses) {
  const classes = referentiel?.classes ?? [];
  const proposees = classes
    .filter((c) => (!valeur.departementId || c.departementId === valeur.departementId) && (!valeur.niveau || c.niveau === valeur.niveau))
    .sort((a, b) => a.nom.localeCompare(b.nom));
  const ids = new Set(proposees.map((c) => c.id));
  const actif = Boolean(valeur.departementId || valeur.niveau || valeur.classeId);
  const retientId = (classeId: string | null | undefined) => !actif || (!!classeId && (valeur.classeId ? classeId === valeur.classeId : ids.has(classeId)));
  // Certaines vues ne portent que le nom de la classe (justificatifs).
  const idParNom = new Map(classes.map((c) => [c.nom, c.id]));
  const retientNom = (nom: string | null | undefined) => retientId(nom ? idParNom.get(nom) : null);
  return { proposees, actif, retientId, retientNom };
}

/** Nouvelle valeur après un changement ; une classe qui ne correspond plus au département ou au niveau est abandonnée. */
function appliquer(referentiel: Referentiel | null | undefined, valeur: FiltreClasses, cle: keyof FiltreClasses, nouvelle: string): FiltreClasses {
  const suivant = { ...valeur, [cle]: nouvelle };
  if (cle !== "classeId" && suivant.classeId) {
    const classe = referentiel?.classes.find((c) => c.id === suivant.classeId);
    if (classe && ((suivant.departementId && classe.departementId !== suivant.departementId) || (suivant.niveau && classe.niveau !== suivant.niveau))) suivant.classeId = "";
  }
  return suivant;
}

/** Les trois listes déroulantes, à poser dans une `BarreFiltres`. Le département n'apparaît que s'il y en a plusieurs. */
export function ChampsFiltreClasses({ referentiel, valeur, onChange }: { referentiel: Referentiel | null | undefined; valeur: FiltreClasses; onChange: (v: FiltreClasses) => void }) {
  const departements = referentiel?.departements ?? [];
  const classes = referentiel?.classes ?? [];
  const niveaux = NIVEAUX.filter((n) => classes.some((c) => c.niveau === n));
  const { proposees } = classesFiltrees(referentiel, valeur);
  const changer = (cle: keyof FiltreClasses) => (v: string) => onChange(appliquer(referentiel, valeur, cle, v));
  return (
    <>
      {departements.length > 1 && (
        <div className="w-full min-w-[170px] sm:w-auto">
          <LibelleFiltre>Département</LibelleFiltre>
          <Select className="w-full" variant="pill" value={valeur.departementId} onChange={changer("departementId")} options={[{ value: "", label: "Tous" }, ...departements.map((d) => ({ value: d.id, label: d.nom }))]} />
        </div>
      )}
      <div className="w-full min-w-[130px] sm:w-auto">
        <LibelleFiltre>Niveau</LibelleFiltre>
        <Select className="w-full" variant="pill" value={valeur.niveau} onChange={changer("niveau")} options={[{ value: "", label: "Tous" }, ...niveaux.map((n) => ({ value: n, label: LIBELLE_NIVEAU[n] }))]} />
      </div>
      <div className="w-full min-w-[190px] sm:w-auto">
        <LibelleFiltre>Classe</LibelleFiltre>
        <Select className="w-full" variant="pill" value={valeur.classeId} onChange={changer("classeId")} options={[{ value: "", label: "Toutes les classes" }, ...proposees.map((c) => ({ value: c.id, label: c.nom }))]} />
      </div>
    </>
  );
}
