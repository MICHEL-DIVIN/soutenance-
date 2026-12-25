"use client";

import { BookOpen } from "lucide-react";
import { ArbreProgression, ResumeProgression } from "@/components/suivi/ArbreProgression";
import { ActionsExport, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { AssistantAvancement } from "@/components/suivi/AssistantAvancement";
import { useDonnees } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import type { ProgressionUE } from "@/lib/api-types";
import { ErreurChargement } from "@/components/ui/EcranErreur";

export default function PageProgression() {
  // Le programme se lit UE par UE : l'UE est toujours choisie (la première par défaut), la classe est facultative.
  const filtres = useFiltresEnseignement({ ueObligatoire: true });
  const { ues, ueId, classeId } = filtres;
  const { donnees: progression, erreur, nature, recharger } = useDonnees<ProgressionUE>(ueId ? `progression?ueId=${ueId}${classeId ? `&classeId=${classeId}` : ""}` : null);

  return (
    <div>
      <PageHeader
        titre="Progression du programme"
        cas="CU20 · CU23 · CU24"
        description="Pour un ECUE que vous assurez : contenus notionnels prévus au programme comparés à ceux réellement traités en séance, d'après les fiches signées."
        actions={
          <>
            <AssistantAvancement />
            {ueId && <ActionsExport parametres={{ etat: "progression", ueId, classeId }} />}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap gap-2 print:hidden">
        <FiltresEnseignement filtres={filtres} />
      </div>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={progression !== null} onReessayer={recharger} accueil="/enseignant" />
      {ues && ues.length === 0 && <EtatVide icone={<BookOpen size={20} />} titre="Aucun ECUE assuré" texte="Les ECUE dont vous êtes titulaire apparaîtront ici une fois affectés par la division des affaires pédagogiques." />}
      {ueId && !progression && !erreur && <Chargement />}
      {progression && (
        <div className="flex flex-col gap-6">
          <ResumeProgression progression={progression} />
          <ArbreProgression progression={progression} />
        </div>
      )}
    </div>
  );
}
