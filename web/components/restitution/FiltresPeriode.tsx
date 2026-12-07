"use client";

import { inputClasses } from "@/components/ui/Modal";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { Select } from "@/components/ui/Select";
import { useReferentiel } from "@/lib/client/api";
import { anneeDe, periodeDe } from "@/lib/client/periodes";

const LIBELLE_CYCLE = { licence: "licence", master: "master" } as const;

/**
 * Période d'un écran de suivi : l'année académique, puis le semestre (ou toute l'année), et enfin les dates exactes
 * pour un besoin précis. Choisir une année ou un semestre remplit les dates ; les listes suivent les dates saisies
 * (« Dates personnalisées » quand elles ne correspondent à aucun semestre).
 */
export function FiltresPeriode({ du, au, onChange }: { du: string; au: string; onChange: (du: string, au: string) => void; compact?: boolean }) {
  const { referentiel } = useReferentiel();
  const aujourdhui = referentiel?.aujourdhui ?? "";
  const annee = referentiel && du ? anneeDe(referentiel, du) : null;
  const semestres = referentiel && annee ? referentiel.semestres.filter((s) => s.anneeId === annee.id).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || a.cycle.localeCompare(b.cycle)) : [];
  const deuxCycles = new Set(semestres.map((s) => s.cycle)).size > 1;
  const correspond = (p: { dateDebut: string; dateFin: string }) => {
    const attendu = periodeDe(p, aujourdhui);
    return attendu.du === du && attendu.au === au;
  };
  const semestreChoisi = semestres.find(correspond);
  const choixSemestre = semestreChoisi ? semestreChoisi.id : annee && correspond(annee) ? "annee" : "perso";

  return (
    <div className="flex flex-wrap items-end gap-3 print:hidden">
      {referentiel && referentiel.annees.length > 0 && (
        <>
          <div className="min-w-[150px]">
            <LibelleFiltre>Année académique</LibelleFiltre>
            <Select
              variant="pill"
              className="w-full"
              value={annee?.id ?? ""}
              placeholder="Année"
              onChange={(id) => {
                const a = referentiel.annees.find((x) => x.id === id);
                if (!a) return;
                const p = periodeDe(a, aujourdhui);
                onChange(p.du, p.au);
              }}
              options={[...referentiel.annees]
                .sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))
                .map((a) => ({ value: a.id, label: a.id === referentiel.anneeCouranteId ? `${a.libelle} (en cours)` : a.libelle }))}
            />
          </div>
          {annee && (
            <div className="min-w-[170px]">
              <LibelleFiltre>Semestre</LibelleFiltre>
              <Select
                variant="pill"
                className="w-full"
                value={choixSemestre}
                onChange={(v) => {
                  const cible = v === "annee" ? annee : semestres.find((s) => s.id === v);
                  if (!cible) return;
                  const p = periodeDe(cible, aujourdhui);
                  onChange(p.du, p.au);
                }}
                options={[
                  { value: "annee", label: "Toute l'année" },
                  ...semestres.map((s) => ({ value: s.id, label: deuxCycles ? `${s.libelle} · ${LIBELLE_CYCLE[s.cycle]}` : s.libelle })),
                  ...(choixSemestre === "perso" ? [{ value: "perso", label: "Dates personnalisées", disabled: true }] : []),
                ]}
              />
            </div>
          )}
        </>
      )}
      <div>
        <LibelleFiltre>Du … au …</LibelleFiltre>
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <input aria-label="Date de début" type="date" className={`${inputClasses} w-auto rounded-full bg-surface py-2`} value={du} max={au} onChange={(e) => onChange(e.target.value, au)} />
          <span>au</span>
          <input aria-label="Date de fin" type="date" className={`${inputClasses} w-auto rounded-full bg-surface py-2`} value={au} min={du} onChange={(e) => onChange(du, e.target.value)} />
        </div>
      </div>
    </div>
  );
}
