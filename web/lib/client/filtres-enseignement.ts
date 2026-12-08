"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDonnees } from "@/lib/client/api";

export type MesUE = { ue: { id: string; code: string; nom: string; semestreLmd?: number | null }; titulaire: boolean; classes: { id: string; nom: string }[] }[];
export type FiltresEnseignement = ReturnType<typeof useFiltresEnseignement>;

/**
 * Filtres « UE » et « classe » communs à toutes les pages de l'enseignant (séances, emploi du temps, assiduité,
 * progression, fiches de cours) : un enseignant peut assurer plusieurs UE, chacune devant une ou plusieurs classes.
 * Même logique que sur le mobile, pour que les deux écrans se comportent de la même façon :
 *  - les classes proposées sont celles de l'UE choisie (ou toutes les siennes si aucune UE n'est choisie) ;
 *  - les UE proposées sont celles qui sont enseignées à la classe choisie ;
 *  - une classe qui n'appartient plus à l'UE choisie est abandonnée d'elle-même.
 *
 * `ueObligatoire` : la page ne sait montrer qu'une UE à la fois (la progression) - pas de « Toutes les UE »,
 * la première UE est prise d'office.
 * `actif: false` : la page est partagée avec l'étudiant (emploi du temps) ; rien n'est demandé au serveur.
 */
export function useFiltresEnseignement({ ueObligatoire = false, actif = true }: { ueObligatoire?: boolean; actif?: boolean } = {}) {
  const searchParams = useSearchParams();
  const { donnees: ues } = useDonnees<MesUE>(actif ? "enseignant/ues" : null);
  const [ueChoisie, setUeChoisie] = useState(() => searchParams.get("ueId") ?? "");
  const [classeChoisie, setClasseChoisie] = useState(() => searchParams.get("classeId") ?? "");
  // Resynchronise depuis l'URL quand elle change (navigation via un lien avec ueId/classeId, retour arrière) -
  // ajustement pendant le rendu plutôt que dans un effet (pattern React officiel pour dériver un état d'une
  // prop externe qui change) : pas de rendu supplémentaire en cascade.
  const paramsActuels = searchParams.toString();
  const [derniersParams, setDerniersParams] = useState(paramsActuels);
  if (paramsActuels !== derniersParams) {
    setDerniersParams(paramsActuels);
    setUeChoisie(searchParams.get("ueId") ?? "");
    setClasseChoisie(searchParams.get("classeId") ?? "");
  }
  const liste = ues ?? [];

  const ueId = liste.some((m) => m.ue.id === ueChoisie) ? ueChoisie : ueObligatoire ? (liste[0]?.ue.id ?? "") : "";

  const optionsClasses = ueId
    ? (liste.find((m) => m.ue.id === ueId)?.classes ?? [])
    : [...new Map(liste.flatMap((m) => m.classes).map((c) => [c.id, c])).values()];
  const classeId = optionsClasses.some((c) => c.id === classeChoisie) ? classeChoisie : "";

  const optionsUE = ueObligatoire || !classeId ? liste : liste.filter((m) => m.classes.some((c) => c.id === classeId));

  return { ues, ueId, classeId, ueObligatoire, optionsUE, optionsClasses, setUE: setUeChoisie, setClasse: setClasseChoisie };
}
