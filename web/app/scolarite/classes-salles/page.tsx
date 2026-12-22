"use client";

import { GestionStructure } from "@/components/structure/GestionStructure";

/** La division de la scolarité et des examens crée, modifie et supprime les classes et les salles (RG14) ;
 * la division des affaires pédagogiques les utilise pour l'emploi du temps. */
export default function PageClassesSalles() {
  return (
    <GestionStructure
      titre="Classes et salles"
      description="Classes (filière et niveau, rattachées à un département) et salles de l'établissement. La division des affaires pédagogiques les utilise pour construire l'emploi du temps."
      sections={["classe", "salle"]}
      modifiables={["classe", "salle"]}
    />
  );
}
