"use client";

import { Select } from "@/components/ui/Select";
import type { FiltresEnseignement as Etat } from "@/lib/client/filtres-enseignement";

/**
 * Les deux filtres de l'enseignant sous leur forme habituelle (pastilles de barre d'outils), toujours dans le même
 * ordre : UE puis classe. Ils restent affichés même avec un seul choix : on y lit le contexte au lieu de se demander
 * si un filtre existe. Rend deux éléments à poser dans la rangée de filtres de la page.
 */
export function FiltresEnseignement({ filtres: f }: { filtres: Etat }) {
  if (!f.ues || f.ues.length === 0) return null;
  return (
    <>
      <Select
        variant="pill"
        value={f.ueId}
        onChange={f.setUE}
        placeholder="Choisir une UE"
        options={[
          ...(f.ueObligatoire ? [] : [{ value: "", label: "Toutes les UE" }]),
          ...f.optionsUE.map((m) => ({ value: m.ue.id, label: `${m.ue.code} ${m.ue.nom}${m.titulaire ? "" : " (remplacement)"}` })),
        ]}
      />
      <Select variant="pill" value={f.classeId} onChange={f.setClasse} options={[{ value: "", label: "Toutes les classes" }, ...f.optionsClasses.map((c) => ({ value: c.id, label: c.nom }))]} />
    </>
  );
}
