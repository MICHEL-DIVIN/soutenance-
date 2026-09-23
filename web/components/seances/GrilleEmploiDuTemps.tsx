"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { SeanceVue } from "@/lib/api-types";
import { JOURS, LIBELLE_STATUT_SEANCE } from "@/lib/domain";
import { ajouterJours, dateISO, lundiDe, minutes, parseDate } from "@/lib/dates";
import { Card } from "@/components/ui/Card";

const DEBUT_GRILLE = 7 * 60 + 30;
const FIN_GRILLE = 19 * 60 + 30;
const PX_PAR_MINUTE = 0.9;

export function NavigationSemaine({ lundi, onChange }: { lundi: string; onChange: (lundi: string) => void }) {
  const samedi = ajouterJours(lundi, 5);
  const format = (d: string, mois: boolean) => parseDate(d).toLocaleDateString("fr-FR", mois ? { day: "numeric", month: "long" } : { day: "numeric" });
  const memeMois = parseDate(lundi).getMonth() === parseDate(samedi).getMonth();
  const courante = lundiDe(dateISO()) === lundi;
  return (
    <div className="flex items-center gap-2 print:hidden">
      <button type="button" onClick={() => onChange(ajouterJours(lundi, -7))} aria-label="Semaine précédente" className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink">
        <ChevronLeft size={16} />
      </button>
      <p className="min-w-[190px] text-center text-sm font-semibold text-ink">
        Semaine du {format(lundi, !memeMois)} au {format(samedi, true)}
      </p>
      <button type="button" onClick={() => onChange(ajouterJours(lundi, 7))} aria-label="Semaine suivante" className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink">
        <ChevronRight size={16} />
      </button>
      {!courante && (
        <button type="button" onClick={() => onChange(lundiDe(dateISO()))} className="rounded-full px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft">
          Cette semaine
        </button>
      )}
    </div>
  );
}

const STYLE_STATUT = {
  prevue: "border-l-accent bg-surface",
  en_cours: "border-l-accent bg-accent-soft ring-1 ring-accent/40",
  effectuee: "border-l-success bg-success-soft/60",
  annulee: "border-l-danger bg-danger-soft/70 line-through decoration-danger/60",
  reportee: "border-l-warning bg-warning-soft/70",
} as const;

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
  const hauteur = (FIN_GRILLE - DEBUT_GRILLE) * PX_PAR_MINUTE;
  const heures = Array.from({ length: 13 }, (_, i) => 8 + i);

  return (
    <Card className="overflow-x-auto p-0">
      <div className="min-w-[860px]">
        <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))] border-b border-line">
          <span />
          {JOURS.map((jour, i) => {
            const date = ajouterJours(lundi, i);
            const estAujourdhui = date === aujourdhui;
            return (
              <div key={jour} className={`px-2 py-3 text-center ${estAujourdhui ? "text-accent" : "text-ink"}`}>
                <p className="text-xs font-semibold uppercase tracking-wide">{jour}</p>
                <p className={`tabular mt-0.5 text-lg font-medium ${estAujourdhui ? "" : "text-ink-muted"}`}>{parseDate(date).getDate()}</p>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))]">
          <div className="relative" style={{ height: hauteur }}>
            {heures.map((h) => (
              <span key={h} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-ink-muted" style={{ top: (h * 60 - DEBUT_GRILLE) * PX_PAR_MINUTE }}>
                {h}h
              </span>
            ))}
          </div>
          {JOURS.map((jour, i) => {
            const date = ajouterJours(lundi, i);
            const duJour = seances.filter((s) => s.date === date);
            return (
              <div key={jour} className={`relative border-l border-line ${date === aujourdhui ? "bg-accent-soft/30" : ""}`} style={{ height: hauteur }}>
                {heures.map((h) => (
                  <span key={h} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: (h * 60 - DEBUT_GRILLE) * PX_PAR_MINUTE }} />
                ))}
                {duJour.map((s) => {
                  const top = Math.max(0, (minutes(s.heureDebut) - DEBUT_GRILLE) * PX_PAR_MINUTE);
                  const height = Math.max(34, (minutes(s.heureFin) - minutes(s.heureDebut)) * PX_PAR_MINUTE - 3);
                  const Contenu = onSelection ? "button" : "div";
                  return (
                    <Contenu
                      key={s.id}
                      type={onSelection ? "button" : undefined}
                      onClick={onSelection ? () => onSelection(s) : undefined}
                      title={`${s.ue.code} ${s.ue.nom} — ${LIBELLE_STATUT_SEANCE[s.statut]}`}
                      className={`absolute inset-x-1 overflow-hidden rounded-xl border-l-[3px] px-2 py-1.5 text-left shadow-[0_1px_3px_rgba(30,42,59,0.08)] ${STYLE_STATUT[s.statut]} ${onSelection ? "hover:brightness-[0.98]" : ""}`}
                      style={{ top, height }}
                    >
                      <p className="tabular text-[10px] font-medium text-ink-muted">
                        {s.heureDebut}–{s.heureFin}
                        {s.statut !== "prevue" && ` · ${LIBELLE_STATUT_SEANCE[s.statut]}`}
                      </p>
                      <p className="truncate text-xs font-semibold text-ink">{s.ue.nom}</p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {s.salle.nom}
                        {s.salle.exceptionnelle && " (exceptionnelle)"} · {perspective === "enseignant" ? s.classe.nom : s.enseignant.nom}
                      </p>
                      {s.remplacant && <p className="truncate text-[11px] font-medium text-warning">Remplacement : {s.remplacant.nom}</p>}
                      {s.reporteeVers && <p className="truncate text-[11px] font-medium text-warning">Reportée au {s.reporteeVers.date}</p>}
                    </Contenu>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
