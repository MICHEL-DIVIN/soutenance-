"use client";

import { Select } from "@/components/ui/Select";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { libelleUeParId } from "@/lib/lmd";
import { useReferentiel } from "@/lib/client/api";
import type { FiltresEnseignement as Etat } from "@/lib/client/filtres-enseignement";

/**
 * Les deux filtres de l'enseignant sous leur forme habituelle (pastilles de barre d'outils), toujours dans le même
 * ordre : UE puis classe. Ils restent affichés même avec un seul choix : on y lit le contexte au lieu de se demander
 * si un filtre existe. Rend deux éléments à poser dans la rangée de filtres de la page.
 */
export function FiltresEnseignement({ filtres: f }: { filtres: Etat }) {
  const { referentiel } = useReferentiel();
  if (!f.ues || f.ues.length === 0) return null;
  return (
    <>
      <div className="min-w-[190px] flex-1 sm:flex-none"><LibelleFiltre>Unité d’enseignement</LibelleFiltre><Select className="w-full" variant="pill" value={f.ueId} onChange={f.setUE} placeholder="Choisir un ECUE" options={[...(f.ueObligatoire ? [] : [{ value: "", label: "Tous les ECUE" }]), ...f.optionsUE.map((m) => ({ value: m.ue.id, label: `${libelleUeParId(referentiel, m.ue.id, m.ue.nom)}${m.titulaire ? "" : " (non titulaire)"}` }))]} /></div>
      <div className="min-w-[170px] flex-1 sm:flex-none"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="pill" value={f.classeId} onChange={f.setClasse} options={[{ value: "", label: "Toutes les classes" }, ...f.optionsClasses.map((c) => ({ value: c.id, label: c.nom }))]} /></div>
    </>
  );
}
