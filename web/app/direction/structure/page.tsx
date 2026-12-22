"use client";

import { GestionStructure } from "@/components/structure/GestionStructure";

/** La division des affaires pédagogiques gère départements, années et semestres ; elle consulte les
 * classes et les salles, créées par la division de la scolarité et des examens (RG14). */
export default function PageStructure() {
  return (
    <GestionStructure
      titre="Structure académique"
      description="Départements, années académiques et semestres. Les classes et les salles, créées par la division de la scolarité et des examens, sont consultées ici pour l'emploi du temps. Les UE, leurs ECUE et leurs chapitres se gèrent dans « UE et ECUE »."
      sections={["departement", "classe", "salle", "annee", "semestre"]}
      modifiables={["departement", "annee", "semestre"]}
    />
  );
}
