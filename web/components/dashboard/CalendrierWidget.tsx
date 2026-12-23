"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { useReferentiel } from "@/lib/client/api";
import { dateISO } from "@/lib/dates";
import { periodesSemestres } from "@/lib/lmd";
import { joursFeriesCongo, matriceMois, moisCourant, moisLibelle, moisSuivant } from "@/lib/calendrier";

const JOURS_ENTETE = ["L", "M", "M", "J", "V", "S", "D"];

type Evenement = { date: string; libelle: string; tone: "ferie" | "jalon" };

/** Jours fériés légaux + jalons de semestre - mini-calendrier réel, aucune donnée inventée : les jalons viennent
 * des semestres datés du référentiel, les fériés
 * sont calculés (voir `lib/calendrier.ts`). Volontairement scopé au calendrier académique institutionnel,
 * jamais à l'emploi du temps d'une classe précise (une autre page) - pas de séances ici. */
export function CalendrierWidget({ className = "" }: { className?: string }) {
  const [mois, setMois] = useState(moisCourant());
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const { referentiel } = useReferentiel();

  const ferieParDate = useMemo(() => {
    const [anneeVisible] = mois.split("-").map(Number);
    return new Map([...joursFeriesCongo(anneeVisible - 1), ...joursFeriesCongo(anneeVisible), ...joursFeriesCongo(anneeVisible + 1)].map((f) => [f.date, f.libelle]));
  }, [mois]);

  const evenementsDuJourChoisi: Evenement[] = !jourChoisi
    ? []
    : [
        ...(referentiel ? periodesSemestres(referentiel) : []).flatMap((sem): Evenement[] => [
          ...(sem.dateDebut === jourChoisi ? [{ date: jourChoisi, libelle: `Début ${sem.libelle}`, tone: "jalon" as const }] : []),
          ...(sem.dateFin === jourChoisi ? [{ date: jourChoisi, libelle: `Fin ${sem.libelle}`, tone: "jalon" as const }] : []),
        ]),
        ...(ferieParDate.get(jourChoisi) ? [{ date: jourChoisi, libelle: ferieParDate.get(jourChoisi)!, tone: "ferie" as const }] : []),
      ].sort((a, b) => a.libelle.localeCompare(b.libelle));

  const semaines = useMemo(() => matriceMois(mois), [mois]);

  return (
    <Card className={`w-full max-w-[272px] shrink-0 self-start p-4 ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">{moisLibelle(mois)}</h2>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => {
              setMois(moisSuivant(mois, -1));
              setJourChoisi(null);
            }}
            className="flex h-6 w-6 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => {
              setMois(moisSuivant(mois, 1));
              setJourChoisi(null);
            }}
            className="flex h-6 w-6 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {JOURS_ENTETE.map((j, i) => (
          <span key={i} className="pb-1 text-[9px] font-medium uppercase text-ink-muted">
            {j}
          </span>
        ))}
        {semaines.flatMap((semaine) =>
          semaine.map((c) => {
            const ferie = ferieParDate.get(c.date);
            const selectionne = c.date === jourChoisi;
            return (
              <button
                key={c.date}
                type="button"
                title={ferie}
                onClick={() => setJourChoisi(selectionne ? null : c.date)}
                className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] transition-colors ${c.horsMois ? "text-ink-muted/40" : ferie ? "font-semibold text-danger" : "text-ink"} ${
                  c.aujourdhui && !selectionne ? "border border-accent font-semibold" : ""
                } ${selectionne ? "bg-accent font-semibold text-white" : "hover:bg-paper"}`}
              >
                {Number(c.date.slice(-2))}
              </button>
            );
          }),
        )}
      </div>
      {jourChoisi && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-1.5 text-[11px] font-medium text-ink-muted">{jourChoisi === dateISO() ? "Aujourd'hui" : jourChoisi}</p>
          {evenementsDuJourChoisi.length === 0 ? (
            <p className="text-xs text-ink-muted">Rien de prévu.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {evenementsDuJourChoisi.map((e, k) => (
                <li key={k} className={`truncate text-xs ${e.tone === "ferie" ? "font-medium text-danger" : "text-ink"}`}>
                  {e.libelle}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
