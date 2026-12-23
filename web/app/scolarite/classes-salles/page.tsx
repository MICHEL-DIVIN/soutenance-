"use client";

import { GestionStructure } from "@/components/structure/GestionStructure";

/** La division de la scolarité et des examens crée, modifie et supprime les classes et les salles ; la division des
 * affaires pédagogiques les utilise pour l'emploi du temps. */
export default function PageClassesSalles() {
  return (
    <GestionStructure
      titre="Classes et salles"
      description="Une classe est un parcours suivi à un niveau (le niveau doit être couvert par le parcours), dans une salle attitrée où ont lieu toutes ses séances. Les salles sont celles de l'établissement. La division des affaires pédagogiques les utilise pour construire l'emploi du temps."
      sections={["classe", "salle"]}
      modifiables={["classe", "salle"]}
    />
  );
}
