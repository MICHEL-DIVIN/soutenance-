"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useReferentiel } from "@/lib/client/api";
import { TYPES_SUSPENDANT_COURS } from "@/lib/domain";
import { dateISO, formatDateCourte } from "@/lib/dates";
import { joursFeriesCongo, matriceMois, moisCourant, moisLibelle, moisSuivant } from "@/lib/calendrier";

const JOURS_ENTETE = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

type Evenement = { date: string; libelle: string; tone: "ferie" | "jalon" | "conge" | "academique" };

/** CU37 (calendrier académique) + jours fériés légaux + jalons de semestre — mini-calendrier réel, aucune
 * donnée inventée : les événements viennent de `referentiel.evenementsAcademiques`/`semestres`, les fériés
 * sont calculés (voir `lib/calendrier.ts`). Volontairement scopé au calendrier académique institutionnel,
 * jamais à l'emploi du temps d'une classe précise (CU11, une autre page) — pas de séances ici. */
export function CalendrierWidget({ className = "" }: { className?: string }) {
  const [mois, setMois] = useState(moisCourant());
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const { referentiel } = useReferentiel();

  const ferieParDate = useMemo(() => {
    const [anneeVisible] = mois.split("-").map(Number);
    return new Map([...joursFeriesCongo(anneeVisible - 1), ...joursFeriesCongo(anneeVisible), ...joursFeriesCongo(anneeVisible + 1)].map((f) => [f.date, f.libelle]));
  }, [mois]);

  // CU37 : congés, sessions d'examens... — une plage de dates, pas un jour précis, donc testée par
  // chevauchement plutôt que par égalité stricte. Liste courte (quelques dizaines d'événements par an au
  // plus) : pas besoin de mémoïser ce filtre, recalculé à chaque rendu.
  const evenementCeJour = (date: string) => (referentiel?.evenementsAcademiques ?? []).filter((e) => e.dateDebut <= date && date <= e.dateFin);

  const evenementsDuJourChoisi: Evenement[] = !jourChoisi
    ? []
    : [
        ...(referentiel?.semestres ?? []).flatMap((sem): Evenement[] => [
          ...(sem.dateDebut === jourChoisi ? [{ date: jourChoisi, libelle: `Début ${sem.libelle}`, tone: "jalon" as const }] : []),
          ...(sem.dateFin === jourChoisi ? [{ date: jourChoisi, libelle: `Fin ${sem.libelle}`, tone: "jalon" as const }] : []),
        ]),
        ...(ferieParDate.get(jourChoisi) ? [{ date: jourChoisi, libelle: ferieParDate.get(jourChoisi)!, tone: "ferie" as const }] : []),
        ...evenementCeJour(jourChoisi).map((e): Evenement => ({ date: jourChoisi, libelle: e.libelle, tone: TYPES_SUSPENDANT_COURS.includes(e.type) ? "conge" : "academique" })),
      ].sort((a, b) => a.libelle.localeCompare(b.libelle));

  const semaines = useMemo(() => matriceMois(mois), [mois]);

  return (
    <Card
      className="w-full max-w-[296px] shrink-0 self-start rounded-lg border border-border p-5"
      style={{ boxShadow: "none" }}
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">{moisLibelle(mois)}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => {
              setMois(moisSuivant(mois, -1));
              setJourChoisi(null);
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-ink-muted transition-colors hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => {
              setMois(moisSuivant(mois, 1));
              setJourChoisi(null);
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-ink-muted transition-colors hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {JOURS_ENTETE.map((j) => (
          <span key={j} className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
            {j}
          </span>
        ))}
        {semaines.flatMap((semaine) =>
          semaine.map((c) => {
            const ferie = ferieParDate.get(c.date);
            const evenements = evenementCeJour(c.date);
            const congeCeJour = evenements.some((e) => TYPES_SUSPENDANT_COURS.includes(e.type));
            const jalonCeJour = (referentiel?.semestres ?? []).some((s) => s.dateDebut === c.date || s.dateFin === c.date);
            const selectionne = c.date === jourChoisi;
            const aEvenement = Boolean(ferie || evenements.length || jalonCeJour);
            const couleurPoint = ferie || congeCeJour ? "bg-danger" : "bg-[var(--tone-purple)]";
            return (
              <button
                key={c.date}
                type="button"
                title={ferie ?? evenements[0]?.libelle}
                aria-label={`${Number(c.date.slice(-2))} ${moisLibelle(c.date.slice(0, 7))}`}
                aria-current={c.aujourdhui ? "date" : undefined}
                aria-pressed={selectionne}
                onClick={() => setJourChoisi(selectionne ? null : c.date)}
                className={`relative mx-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${c.horsMois ? "text-ink-muted/40" : ferie || congeCeJour ? "font-semibold text-danger" : "text-ink"} ${
                  c.aujourdhui && !selectionne ? "border border-accent font-semibold" : ""
                } ${selectionne ? "bg-accent font-semibold text-white hover:bg-accent" : "hover:bg-paper"}`}
              >
                {Number(c.date.slice(-2))}
                {aEvenement && (
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0.5 h-1 w-1 rounded-full ${selectionne ? "bg-white" : couleurPoint}`}
                  />
                )}
              </button>
            );
          }),
        )}
      </div>
      <div className="mt-4 flex items-center gap-4 border-t border-line pt-3 text-[10px] text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-danger" />
          Férié / congé
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--tone-purple)]" />
          Événement
        </span>
      </div>
      {jourChoisi && (
        <div className="mt-3 pt-1">
          <p className="mb-2 text-xs font-semibold text-ink">{jourChoisi === dateISO() ? "Aujourd'hui" : formatDateCourte(jourChoisi)}</p>
          {evenementsDuJourChoisi.length === 0 ? (
            <p className="text-xs text-ink-muted">Aucun événement prévu.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {evenementsDuJourChoisi.map((e, k) => (
                <li key={k} className="flex items-start gap-2 text-xs leading-5">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${e.tone === "ferie" || e.tone === "conge" ? "bg-danger" : "bg-[var(--tone-purple)]"}`}
                  />
                  <span className={`min-w-0 ${e.tone === "ferie" || e.tone === "conge" ? "font-medium text-danger" : e.tone === "academique" ? "font-medium text-[var(--tone-purple)]" : "text-ink"}`}>
                    {e.libelle}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
