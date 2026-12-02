"use client";

import { useMemo, useState } from "react";
import { CalendarX2 } from "lucide-react";
import type { CreneauVue, SeanceVue } from "@/lib/api-types";
import type { Semestre } from "@/lib/domain";
import { ajouterJours, dateISO, formatDateCourte, lundiDe } from "@/lib/dates";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { Alerte, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { GrilleEmploiDuTemps } from "./GrilleEmploiDuTemps";

const contient = (s: Semestre, date: string) => s.dateDebut <= date && date <= s.dateFin;

function SelecteurSemestre({ ordre, onChange }: { ordre: 1 | 2; onChange: (ordre: 1 | 2) => void }) {
  return (
    <div role="group" aria-label="Semestre affiché" className="inline-flex rounded-md border border-border bg-surface p-0.5 print:hidden">
      {([1, 2] as const).map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={ordre === o}
          onClick={() => onChange(o)}
          className={`cursor-pointer rounded px-3 py-1.5 text-sm font-medium transition-colors ${ordre === o ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-paper hover:text-ink"}`}
        >
          Semestre {o}
        </button>
      ))}
    </div>
  );
}

/** CU2 — Consulter son emploi du temps : la grille des créneaux publiés du semestre (identique chaque semaine au
 * CFI-CIRAS), avec un rappel des annulations, reports et remplacements de la semaine en cours. */
export function VueEmploiDuTemps({ perspective, onSelection }: { perspective: "etudiant" | "enseignant"; onSelection?: (s: SeanceVue) => void }) {
  const aujourdhui = dateISO();
  const lundi = lundiDe(aujourdhui);
  const { referentiel } = useReferentiel();
  const [ordreChoisi, setOrdreChoisi] = useState<1 | 2 | null>(null);
  // Filtres UE / classe : réservés à l'enseignant, qui peut assurer plusieurs UE devant plusieurs classes.
  const filtres = useFiltresEnseignement({ actif: perspective === "enseignant" });
  const critere = `${filtres.ueId ? `&ueId=${filtres.ueId}` : ""}${filtres.classeId ? `&classeId=${filtres.classeId}` : ""}`;
  const { donnees: creneaux, erreur } = useDonnees<CreneauVue[]>("creneaux");
  const { donnees: seances } = useDonnees<SeanceVue[]>(`seances?du=${lundi}&au=${ajouterJours(lundi, 6)}${critere}`);

  // Semestres de l'année courante ; « pertinents » = ceux où l'on a des créneaux (cycle licence ou master).
  const semestresAnnee = useMemo(() => (referentiel?.semestres ?? []).filter((s) => s.anneeId === referentiel?.anneeCouranteId), [referentiel]);
  const pertinents = useMemo(() => {
    const ids = new Set((creneaux ?? []).map((c) => c.semestreId));
    const avecCours = semestresAnnee.filter((s) => ids.has(s.id));
    return avecCours.length > 0 ? avecCours : semestresAnnee;
  }, [creneaux, semestresAnnee]);

  const ordreParDefaut: 1 | 2 =
    pertinents.find((s) => contient(s, aujourdhui))?.ordre ?? semestresAnnee.find((s) => s.id === referentiel?.semestreCourantId)?.ordre ?? 1;
  const ordre = ordreChoisi ?? ordreParDefaut;
  const semestresAffiches = pertinents.filter((s) => s.ordre === ordre);
  const idsAffiches = new Set(semestresAffiches.map((s) => s.id));
  const semestreEnCours = semestresAffiches.some((s) => contient(s, aujourdhui));

  const affiches = (creneaux ?? []).filter(
    (c) => idsAffiches.has(c.semestreId) && (!filtres.ueId || c.ueId === filtres.ueId) && (!filtres.classeId || c.classeId === filtres.classeId),
  );

  // Séances de la semaine en cours : n'ont de sens que sur le semestre en cours.
  const seancesSemaine = semestreEnCours ? (seances ?? []) : [];
  // Une séance de report (reportDe) peut partager le créneau d'origine : on garde la séance « régulière ».
  const parCreneau = new Map(seancesSemaine.filter((s) => !s.reportDe).map((s) => [s.emploiDuTempsId, s]));
  const anomalies = seancesSemaine.filter((s) => s.statut === "annulee" || s.statut === "reportee");
  const idsCreneaux = new Set((creneaux ?? []).map((c) => c.id));
  // Un enseignant désigné remplaçant n'a pas ce créneau dans les siens : on le lui signale à part.
  const remplacements = perspective === "enseignant" ? seancesSemaine.filter((s) => s.remplacant && !idsCreneaux.has(s.emploiDuTempsId)) : [];

  const periode = semestresAffiches.length === 1 ? `${formatDateCourte(semestresAffiches[0].dateDebut)} → ${formatDateCourte(semestresAffiches[0].dateFin)}` : null;

  return (
    <div>
      <PageHeader
        titre="Emploi du temps"
        cas="CU2"
        description={perspective === "etudiant" ? "Les cours publiés de votre classe pour le semestre, identiques chaque semaine." : "Vos créneaux publiés pour le semestre, identiques chaque semaine."}
        actions={
          <div className="flex flex-col items-end gap-1">
            <SelecteurSemestre ordre={ordre} onChange={setOrdreChoisi} />
            {periode && <p className="tabular text-[11px] text-ink-muted">{periode}</p>}
          </div>
        }
      />
      {perspective === "enseignant" && (
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <FiltresEnseignement filtres={filtres} />
        </div>
      )}
      {erreur && <Alerte>{erreur}</Alerte>}
      {(anomalies.length > 0 || remplacements.length > 0) && (
        <div className="mb-4">
          <Alerte ton="warning">
            Cette semaine :{" "}
            {[
              ...anomalies.map((s) => `${s.ue.nom} du ${formatDateCourte(s.date)} ${s.statut === "annulee" ? "annulé" : `reporté${s.reporteeVers ? ` au ${formatDateCourte(s.reporteeVers.date)} à ${s.reporteeVers.heureDebut}` : ""}`}`),
              ...remplacements.map((s) => `vous remplacez ${s.titulaire.nom} en ${s.ue.nom} (${s.classe.nom}) le ${formatDateCourte(s.date)} à ${s.heureDebut}`),
            ].join(" · ")}
          </Alerte>
        </div>
      )}
      {!creneaux || !referentiel ? (
        erreur ? null : <Chargement />
      ) : affiches.length === 0 ? (
        <EtatVide icone={<CalendarX2 size={20} />} titre="Aucun cours publié pour ce semestre" texte="L'emploi du temps de ce semestre n'est peut-être pas encore publié." />
      ) : (
        <GrilleEmploiDuTemps creneaux={affiches} seancesSemaine={parCreneau} perspective={perspective} semestreEnCours={semestreEnCours} onSelection={onSelection} />
      )}
    </div>
  );
}
