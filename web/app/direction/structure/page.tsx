"use client";

import { GestionStructure } from "@/components/structure/GestionStructure";

/** La division des affaires pédagogiques saisit la structure LMD (cycles, filières, parcours et niveaux couverts) ;
 * elle consulte les classes et les salles, créées par la division de la scolarité et des examens. */
export default function PageStructure() {
  return (
    <GestionStructure
      titre="Structure académique"
      description="Cycles, filières, parcours et semestres : chaque semestre appartient à une filière, un cycle et un niveau (Licence 1 à Master 2), et au besoin à un parcours. Les classes, leurs ouvertures annuelles et les salles, créées par la division de la scolarité et des examens, sont consultées ici pour l'emploi du temps. Les années et les dates de leurs semestres se saisissent dans le calendrier académique ; les UE, leurs ECUE et leurs contenus notionnels dans « UE et ECUE »."
      sections={["cycle", "filiere", "parcours", "semestre", "classe", "classeAnnee", "salle"]}
      modifiables={["cycle", "filiere", "parcours", "semestre"]}
    />
  );
}
