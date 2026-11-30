"use client";

import { ListChecks, NotebookText } from "lucide-react";
import { VueEmploiDuTemps } from "@/components/seances/VueEmploiDuTemps";
import { ActionBandeau, BandeauAccueil } from "@/components/dashboard/BandeauAccueil";

export default function PageEmploiDuTempsEtudiant() {
  return (
    <>
      <BandeauAccueil
        actions={
          <>
            <ActionBandeau href="/etudiant/presences"><ListChecks size={16} /> Mes présences</ActionBandeau>
            <ActionBandeau href="/etudiant/cahier-de-texte"><NotebookText size={16} /> Cahier de texte</ActionBandeau>
          </>
        }
      />
      <VueEmploiDuTemps perspective="etudiant" />
    </>
  );
}
