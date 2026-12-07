"use client";

import { useState } from "react";
import { CalendarX2 } from "lucide-react";
import type { SeanceVue } from "@/lib/api-types";
import { ajouterJours, dateISO, lundiDe } from "@/lib/dates";
import { useDonnees } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { Alerte, EtatVide, PageHeader } from "@/components/ui/Kit";
import { GrilleEmploiDuTemps, NavigationSemaine } from "./GrilleEmploiDuTemps";
import { ErreurChargement } from "@/components/ui/EcranErreur";

/** CU2 - Consulter son emploi du temps : créneaux publiés et séances de la semaine, avec annulations et reports. */
export function VueEmploiDuTemps({ perspective, onSelection }: { perspective: "etudiant" | "enseignant"; onSelection?: (s: SeanceVue) => void }) {
  const [lundi, setLundi] = useState(() => lundiDe(dateISO()));
  // Filtres UE / classe : réservés à l'enseignant, qui peut assurer plusieurs UE devant plusieurs classes.
  const filtres = useFiltresEnseignement({ actif: perspective === "enseignant" });
  const critere = `${filtres.ueId ? `&ueId=${filtres.ueId}` : ""}${filtres.classeId ? `&classeId=${filtres.classeId}` : ""}`;
  const { donnees, erreur, nature, recharger } = useDonnees<SeanceVue[]>(`seances?du=${lundi}&au=${ajouterJours(lundi, 6)}${critere}`);
  const annulees = donnees?.filter((s) => s.statut === "annulee" || s.statut === "reportee") ?? [];

  return (
    <div>
      <PageHeader
        titre="Emploi du temps"
        cas="CU2"
        description={perspective === "etudiant" ? "Les cours publiés de votre classe, semaine par semaine." : "Vos créneaux publiés, y compris les séances où vous êtes désigné remplaçant."}
        actions={<NavigationSemaine lundi={lundi} onChange={setLundi} />}
      />
      {perspective === "enseignant" && (
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <FiltresEnseignement filtres={filtres} />
        </div>
      )}
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} />
      {annulees.length > 0 && (
        <div className="mb-4">
          <Alerte ton="warning">
            Cette semaine : {annulees.map((s) => `${s.ue.nom} du ${s.date} ${s.statut === "annulee" ? "annulé" : `reporté${s.reporteeVers ? ` au ${s.reporteeVers.date} à ${s.reporteeVers.heureDebut}` : ""}`}`).join(" · ")}
          </Alerte>
        </div>
      )}
      {donnees && donnees.length === 0 ? (
        <EtatVide icone={<CalendarX2 size={20} />} titre="Aucun cours cette semaine" texte="L'emploi du temps n'est peut-être pas encore publié pour cette période." />
      ) : (
        <GrilleEmploiDuTemps seances={donnees ?? []} lundi={lundi} perspective={perspective} onSelection={onSelection} />
      )}
    </div>
  );
}
