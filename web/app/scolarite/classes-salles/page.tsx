"use client";

import { GestionStructure } from "@/components/structure/GestionStructure";

/** La division de la scolarité et des examens crée, modifie et supprime les classes et les salles ; la division des
 * affaires pédagogiques les utilise pour l'emploi du temps. */
export default function PageClassesSalles() {
  return (
    <GestionStructure
      titre="Classes et salles"
      description="Une classe du catalogue se rattache à une filière, un cycle, un niveau et un parcours. Elle est ouverte pour chaque année avec sa salle (ou itinérante) et son effectif maximal ; ses séances ont lieu dans cette salle. Les salles sont celles de l'établissement. La division des affaires pédagogiques les utilise pour construire l'emploi du temps."
      sections={["classe", "classeAnnee", "salle"]}
      modifiables={["classe", "classeAnnee", "salle"]}
    />
  );
}
