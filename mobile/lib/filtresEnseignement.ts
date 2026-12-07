import { useState } from "react";
import { useApi } from "@/lib/api";
import type { MesUE } from "@/lib/types";

export type FiltresEnseignement = ReturnType<typeof useFiltresEnseignement>;

/**
 * Filtres « UE » et « classe » communs à tous les écrans de l'enseignant (séances, emploi du temps, assiduité,
 * progression, fiches de cours) : un enseignant peut assurer plusieurs UE, chacune devant une ou plusieurs classes.
 *
 * Les deux filtres se contraignent l'un l'autre, sans état incohérent possible :
 *  - les classes proposées sont celles de l'UE choisie (ou toutes les siennes si aucune UE n'est choisie) ;
 *  - les UE proposées sont celles qui sont enseignées à la classe choisie ;
 *  - une classe qui n'appartient plus à l'UE choisie est abandonnée d'elle-même.
 *
 * `ueObligatoire` : l'écran ne sait montrer qu'une UE à la fois (la progression) - pas de choix « Toutes les UE »,
 * la première UE est prise d'office.
 */
export function useFiltresEnseignement({ ueObligatoire = false, ueInitiale = "", classeInitiale = "" }: { ueObligatoire?: boolean; ueInitiale?: string; classeInitiale?: string } = {}) {
  const { donnees: ues } = useApi<MesUE>("enseignant/ues");
  const [ueChoisie, setUeChoisie] = useState(ueInitiale);
  const [classeChoisie, setClasseChoisie] = useState(classeInitiale);
  const liste = ues ?? [];

  const ueId = liste.some((m) => m.ue.id === ueChoisie) ? ueChoisie : ueObligatoire ? (liste[0]?.ue.id ?? "") : "";

  const optionsClasses = ueId
    ? (liste.find((m) => m.ue.id === ueId)?.classes ?? [])
    : [...new Map(liste.flatMap((m) => m.classes).map((c) => [c.id, c])).values()];
  const classeId = optionsClasses.some((c) => c.id === classeChoisie) ? classeChoisie : "";

  // Hors mode « une UE à la fois », choisir une classe restreint les UE à celles qui lui sont enseignées.
  const optionsUE = ueObligatoire || !classeId ? liste : liste.filter((m) => m.classes.some((c) => c.id === classeId));

  return {
    /** null tant que la liste n'est pas chargée. */
    ues,
    ueId,
    classeId,
    ueObligatoire,
    optionsUE,
    optionsClasses,
    ueCourante: liste.find((m) => m.ue.id === ueId)?.ue ?? null,
    setUE: setUeChoisie,
    setClasse: setClasseChoisie,
  };
}
