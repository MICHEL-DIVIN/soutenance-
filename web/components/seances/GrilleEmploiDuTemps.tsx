"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { GrilleHoraire, type BlocHoraire, type ColonneHoraire } from "@/components/ui/GrilleHoraire";
import type { SeanceVue } from "@/lib/api-types";
import { JOURS, LIBELLE_STATUT_SEANCE } from "@/lib/domain";
import { ajouterJours, dateISO, formatDateCourte, heureHM, lundiDe, parseDate } from "@/lib/dates";
import { attribuerTeintes, styleBlocTeinte } from "@/lib/teintes";

export function NavigationSemaine({ lundi, onChange }: { lundi: string; onChange: (lundi: string) => void }) {
  const samedi = ajouterJours(lundi, 5);
  const format = (date: string, inclureMois: boolean) => parseDate(date).toLocaleDateString("fr-FR", inclureMois ? { day: "numeric", month: "long" } : { day: "numeric" });
  const memeMois = parseDate(lundi).getMonth() === parseDate(samedi).getMonth();
  const courante = lundiDe(dateISO()) === lundi;

  return (
    <div className="flex items-center gap-2 print:hidden">
      <button type="button" onClick={() => onChange(ajouterJours(lundi, -7))} aria-label="Semaine précédente" className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink">
        <ChevronLeft size={16} />
      </button>
      <p className="min-w-[190px] text-center text-sm font-semibold text-ink">Semaine du {format(lundi, !memeMois)} au {format(samedi, true)}</p>
      <button type="button" onClick={() => onChange(ajouterJours(lundi, 7))} aria-label="Semaine suivante" className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink">
        <ChevronRight size={16} />
      </button>
      {!courante && <button type="button" onClick={() => onChange(lundiDe(dateISO()))} className="rounded-full px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft">Cette semaine</button>}
    </div>
  );
}

/** Prévue/en cours/effectuée : chaque matière a son bloc à peine teinté, bordure fine de la même teinte tout autour
 * (teinte stable sur le code UE, voir `attribuerTeintes` et `styleBlocTeinte`). Pas de trait coloré sur le bord
 * gauche, jugé trop « IA » à l'essai. Annulée/reportée restent l'exception, en rouge ou orange : un changement par
 * rapport au plan normal doit se voir avant tout. `line-through` réservé à `annulee`. */
const STYLE_STATUT_ANOMALIE: Partial<Record<SeanceVue["statut"], string>> = {
  annulee: "border border-danger/30 bg-danger-soft/70 line-through decoration-danger/50",
  reportee: "border border-warning/40 bg-warning-soft/80",
};

export function GrilleEmploiDuTemps({
  seances,
  lundi,
  perspective,
  onSelection,
}: {
  seances: SeanceVue[];
  lundi: string;
  perspective: "etudiant" | "enseignant";
  onSelection?: (seance: SeanceVue) => void;
}) {
  const aujourdhui = dateISO();

  const colonnes: ColonneHoraire[] = JOURS.map((jour, index) => {
    const date = ajouterJours(lundi, index);
    return { cle: date, libelle: jour.slice(0, 3), sousLibelle: String(parseDate(date).getDate()), active: date === aujourdhui };
  });

  const teintesParUe = attribuerTeintes(seances.map((s) => s.ue.code));
  const blocs: BlocHoraire[] = seances.map((s) => {
    const anomalie = STYLE_STATUT_ANOMALIE[s.statut];
    const teinte = teintesParUe.get(s.ue.code)!;
    return {
      id: s.id,
      colonne: s.date,
      heureDebut: s.heureDebut,
      heureFin: s.heureFin,
      titre: `${s.ue.nom} · ${LIBELLE_STATUT_SEANCE[s.statut]}`,
      className: anomalie ?? "border",
      style: anomalie ? undefined : styleBlocTeinte(teinte),
      onClick: onSelection ? () => onSelection(s) : undefined,
      contenu: (
        <>
          <div className="flex items-center gap-1.5">
            {s.statut === "en_cours" && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden="true" />}
            <p className="truncate text-[11px] font-semibold leading-tight text-ink">{s.ue.nom}</p>
          </div>
          <p className="tabular truncate text-[10px] leading-tight text-ink-muted">{s.heureDebut}–{s.heureFin}</p>
          <p className="truncate text-[10px] leading-tight text-ink-muted">{perspective === "enseignant" ? s.classe.nom : s.enseignant.nom} · {s.salle.nom}</p>
          {s.remplacant && <p className="truncate text-[10px] font-medium leading-tight text-warning">Remplacement : {s.remplacant.nom}</p>}
          {s.reporteeVers && <p className="truncate text-[10px] font-medium leading-tight text-warning">Reportée au {formatDateCourte(s.reporteeVers.date)}</p>}
        </>
      ),
    };
  });

  return <GrilleHoraire colonnes={colonnes} blocs={blocs} heureActuelle={heureHM()} />;
}
