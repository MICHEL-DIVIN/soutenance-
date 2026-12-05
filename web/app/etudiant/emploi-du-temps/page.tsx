"use client";

import { VueEmploiDuTemps } from "@/components/seances/VueEmploiDuTemps";
import { ActionBandeau, BandeauAccueil } from "@/components/dashboard/BandeauAccueil";

export default function PageEmploiDuTempsEtudiant() {
  return (
    <>
      <BandeauAccueil
        actions={
          <>
            <ActionBandeau href="/etudiant/presences">Mes présences</ActionBandeau>
            <ActionBandeau href="/etudiant/cahier-de-texte">Cahier de texte</ActionBandeau>
          </>
        }
      />
      <VueEmploiDuTemps perspective="etudiant" />
    </>
  );
}
