"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { GrilleHoraire, type BlocHoraire, type ColonneHoraire } from "@/components/ui/GrilleHoraire";
import { TONE_COLORS } from "@/components/ui/ToneBadge";
import type { CreneauVue, SeanceVue } from "@/lib/api-types";
import { JOURS, LIBELLE_STATUT_SEANCE } from "@/lib/domain";
import { ajouterJours, dateISO, formatDateCourte, heureHM, jourDeLaSemaine, lundiDe, parseDate } from "@/lib/dates";
import { attribuerTeintes } from "@/lib/teintes";

export function NavigationSemaine({ lundi, onChange }: { lundi: string; onChange: (lundi: string) => void }) {
  const samedi = ajouterJours(lundi, 5);
  const format = (date: string, inclureMois: boolean) => parseDate(date).toLocaleDateString("fr-FR", inclureMois ? { day: "numeric", month: "long" } : { day: "numeric" });
  const memeMois = parseDate(lundi).getMonth() === parseDate(samedi).getMonth();
  const courante = lundiDe(dateISO()) === lundi;

  return (
    <div className="flex items-center gap-2 print:hidden">
      <button type="button" onClick={() => onChange(ajouterJours(lundi, -7))} aria-label="Semaine précédente" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition-colors hover:bg-paper hover:text-ink">
        <ChevronLeft size={16} />
      </button>
      <p className="min-w-[190px] text-center text-sm font-semibold text-ink">Semaine du {format(lundi, !memeMois)} au {format(samedi, true)}</p>
      <button type="button" onClick={() => onChange(ajouterJours(lundi, 7))} aria-label="Semaine suivante" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition-colors hover:bg-paper hover:text-ink">
        <ChevronRight size={16} />
      </button>
      {!courante && <button type="button" onClick={() => onChange(lundiDe(dateISO()))} className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft">Cette semaine</button>}
    </div>
  );
}

/** Prévue/en cours/effectuée : un simple trait de couleur à gauche identifie la matière (teinte stable sur le
 * code UE, voir `attribuerTeintes`) — fond neutre, pas un aplat pastel par matière (jugé trop voyant/« IA » à
 * l'essai) : la couleur reste un repère, jamais la couleur dominante du bloc. Annulée/reportée restent
 * l'exception, fond teinté compris : un changement par rapport au plan normal doit se voir avant tout.
 * `line-through` réservé à `annulee`. */
const STYLE_STATUT_ANOMALIE: Partial<Record<SeanceVue["statut"], string>> = {
  annulee: "border border-l-[3px] border-danger/25 border-l-danger bg-danger-soft/70 line-through decoration-danger/50",
  reportee: "border border-l-[3px] border-warning/30 border-l-warning bg-warning-soft/80",
};

/** Grille du semestre : les créneaux publiés, identiques chaque semaine, placés par jour (pas de dates). La
 * colonne du jour est mise en évidence ; la séance de la semaine en cours de chaque créneau (si fournie) sert à
 * signaler une annulation, un report ou un remplacement, et à ouvrir la séance au clic. */
export function GrilleEmploiDuTemps({
  creneaux,
  seancesSemaine,
  perspective,
  semestreEnCours,
  onSelection,
}: {
  creneaux: CreneauVue[];
  /** Séances de la semaine en cours, indexées par créneau — vide si le semestre affiché n'est pas en cours. */
  seancesSemaine: Map<string, SeanceVue>;
  perspective: "etudiant" | "enseignant";
  semestreEnCours: boolean;
  onSelection?: (seance: SeanceVue) => void;
}) {
  const jourCourant = jourDeLaSemaine(dateISO());

  const colonnes: ColonneHoraire[] = JOURS.map((jour) => {
    const active = jour === jourCourant;
    return { cle: jour, libelle: jour, sousLibelle: active ? "Aujourd'hui" : undefined, active };
  });

  const teintesParUe = attribuerTeintes(creneaux.map((c) => c.ue.code));
  const blocs: BlocHoraire[] = creneaux.map((c) => {
    const seance = seancesSemaine.get(c.id);
    const anomalie = seance ? STYLE_STATUT_ANOMALIE[seance.statut] : undefined;
    const teinte = TONE_COLORS[teintesParUe.get(c.ue.code)!];
    return {
      id: c.id,
      colonne: c.jour,
      heureDebut: c.heureDebut,
      heureFin: c.heureFin,
      titre: `${c.ue.nom} · ${c.heureDebut}–${c.heureFin} · ${perspective === "enseignant" ? c.classe.nom : c.enseignant.nom} · ${c.salle.nom}${seance && anomalie ? ` · cette semaine : ${LIBELLE_STATUT_SEANCE[seance.statut]}` : ""}`,
      className: anomalie ?? "border border-l-[3px] border-border bg-surface",
      style: anomalie ? undefined : { borderLeftColor: teinte.fg },
      onClick: onSelection && seance ? () => onSelection(seance) : undefined,
      contenu: (
        <>
          <div className="flex items-center gap-1.5">
            {seance?.statut === "en_cours" && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden="true" />}
            <p className="truncate text-[11px] font-semibold leading-tight text-ink">{c.ue.nom}</p>
          </div>
          <p className="tabular truncate text-[10px] leading-tight text-ink-muted">{c.heureDebut}–{c.heureFin}</p>
          <p className="truncate text-[10px] leading-tight text-ink-muted">{perspective === "enseignant" ? c.classe.nom : c.enseignant.nom} · {c.salle.nom}</p>
          {seance?.statut === "annulee" && <p className="truncate text-[10px] font-medium leading-tight text-danger">Annulé cette semaine</p>}
          {seance?.statut === "reportee" && (
            <p className="truncate text-[10px] font-medium leading-tight text-warning">
              Reporté{seance.reporteeVers ? ` au ${formatDateCourte(seance.reporteeVers.date)}` : " cette semaine"}
            </p>
          )}
          {seance?.remplacant && <p className="truncate text-[10px] font-medium leading-tight text-warning">Remplacement : {seance.remplacant.nom}</p>}
        </>
      ),
    };
  });

  return <GrilleHoraire colonnes={colonnes} blocs={blocs} heureActuelle={semestreEnCours ? heureHM() : undefined} />;
}
