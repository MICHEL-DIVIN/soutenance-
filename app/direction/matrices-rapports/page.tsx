"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, BookOpen, Clock, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { ToneBadge, TONE_ROTATION } from "@/components/ui/ToneBadge";
import { Select } from "@/components/ui/Select";
import { downloadCSV } from "@/lib/csv";
import { useSharedEcuePrograms, ecueDoneHours, type Ecue } from "@/lib/shared-ecue";

const TABS = ["Matrices d'heures", "Rapports par entité"] as const;
const SEMESTERS = ["Tous", "S1", "S2"] as const;

type TrackingRow = {
  code: string;
  ecue: string;
  teacher: string;
  planned: number;
  done: number;
  remaining: number;
  progress: number;
};

/** Une ligne par groupe (CM/TD/TP) réellement affecté — pas par ECUE — pour
 * refléter la vraie granularité des affectations (plusieurs enseignants
 * peuvent se partager une même ECUE). Les heures faites de l'ECUE sont
 * réparties entre ses groupes au prorata de leur volume horaire, faute de
 * suivi par groupe individuel dans le modèle de données. */
function trackingRows(ecuePrograms: Ecue[]): TrackingRow[] {
  return ecuePrograms.flatMap((ecue) => {
    const doneTotal = ecueDoneHours(ecue);
    const totalGroupHours = ecue.groups.reduce((s, g) => s + g.hours, 0) || 1;
    return ecue.groups.map((g) => {
      const done = Math.round(doneTotal * (g.hours / totalGroupHours) * 10) / 10;
      const remaining = Math.max(0, g.hours - done);
      const progress = g.hours > 0 ? Math.round((done / g.hours) * 100) : 0;
      return {
        code: `${ecue.code}-${g.label}`,
        ecue: `${ecue.name} (${g.label})`,
        teacher: g.teacher,
        planned: g.hours,
        done,
        remaining,
        progress,
      };
    });
  });
}

export default function MatricesRapportsPage() {
  const { ecuePrograms } = useSharedEcuePrograms();
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  const [semester, setSemester] = useState<(typeof SEMESTERS)[number]>("Tous");
  const [department, setDepartment] = useState("Tous les départements");

  const departmentOptions = useMemo(
    () => ["Tous les départements", ...Array.from(new Set(ecuePrograms.map((e) => e.department)))],
    [ecuePrograms]
  );

  const filteredEcuePrograms = useMemo(
    () =>
      ecuePrograms.filter(
        (e) =>
          (semester === "Tous" || e.semester === semester) &&
          (department === "Tous les départements" || e.department === department)
      ),
    [ecuePrograms, semester, department]
  );

  const hoursTracking = useMemo(() => trackingRows(filteredEcuePrograms), [filteredEcuePrograms]);

  const totalPlanned = useMemo(() => hoursTracking.reduce((sum, r) => sum + r.planned, 0), [hoursTracking]);
  const avgProgress = useMemo(
    () => (hoursTracking.length ? Math.round(hoursTracking.reduce((sum, r) => sum + r.progress, 0) / hoursTracking.length) : 0),
    [hoursTracking]
  );

  const exportExcel = () => {
    downloadCSV(
      "matrices-heures",
      ["ECUE", "Code", "Enseignant", "Heures planifiées", "Heures faites", "Heures restantes", "Progression (%)"],
      hoursTracking.map((r) => [r.ecue, r.code, r.teacher, r.planned, r.done, r.remaining, r.progress])
    );
  };

  const byTeacher = useMemo(() => {
    const map = new Map<string, { planned: number; done: number; remaining: number; ecues: string[] }>();
    for (const row of hoursTracking) {
      const entry = map.get(row.teacher) ?? { planned: 0, done: 0, remaining: 0, ecues: [] };
      entry.planned += row.planned;
      entry.done += row.done;
      entry.remaining += row.remaining;
      entry.ecues.push(row.ecue);
      map.set(row.teacher, entry);
    }
    return Array.from(map.entries()).map(([teacher, data]) => ({ teacher, ...data }));
  }, [hoursTracking]);

  return (
    <div className="flex flex-col gap-6">
      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="ECUE suivies" value={String(hoursTracking.length)} icon={BookOpen} tone="blue" />
        <StatCard label="Heures planifiées" value={String(totalPlanned)} suffix="h" icon={Clock} tone="purple" />
        <StatCard label="Progression moyenne" value={String(avgProgress)} suffix="%" icon={TrendingUp} tone="teal" />
      </div>

      <div className="flex gap-6 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === t ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === TABS[0] ? (
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-xl font-medium text-ink">Suivi des Heures par ECUE</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Vue détaillée de la planification et de l&apos;exécution des volumes horaires.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
              >
                <Download size={16} /> PDF
              </button>
              <button
                type="button"
                onClick={exportExcel}
                className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
              >
                <FileSpreadsheet size={16} /> Excel
              </button>
            </div>
          </div>

          <div className="mt-6 flex gap-4">
            <div>
              <p className="mb-1 text-xs text-ink-muted">Semestre</p>
              <Select
                value={semester}
                onChange={(v) => setSemester(v as (typeof SEMESTERS)[number])}
                options={SEMESTERS.map((s) => ({ value: s, label: s === "Tous" ? "Tous les semestres" : s }))}
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-ink-muted">Département</p>
              <Select
                value={department}
                onChange={setDepartment}
                options={departmentOptions.map((d) => ({ value: d, label: d }))}
              />
            </div>
          </div>

          <table className="data-table mt-6 w-full text-left text-sm">
            <thead>
              <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                <th className="py-3 font-medium">ECUE / Module</th>
                <th className="py-3 font-medium">Enseignant</th>
                <th className="py-3 text-right font-medium">Heures Planifiées</th>
                <th className="py-3 text-right font-medium">Heures Faites</th>
                <th className="py-3 text-right font-medium">Heures Restantes</th>
                <th className="py-3 text-right font-medium">Progression</th>
              </tr>
            </thead>
            <tbody>
              {hoursTracking.map((row) => (
                <tr key={row.code} className="border-t border-line">
                  <td className="py-4">
                    <p className="font-medium text-ink">{row.ecue}</p>
                    <p className="text-xs text-ink-muted">{row.code}</p>
                  </td>
                  <td className="py-4">
                    <div className="flex items-center gap-2">
                      <Avatar name={row.teacher} size="sm" />
                      <span className="text-ink">{row.teacher}</span>
                    </div>
                  </td>
                  <td className="py-4 text-right text-ink">{row.planned}h</td>
                  <td className="py-4 text-right text-ink">{row.done}h</td>
                  <td className="py-4 text-right font-semibold text-ink">{row.remaining}h</td>
                  <td className="py-4">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-paper">
                        <div
                          className={`h-full rounded-full ${
                            row.progress === 100 ? "bg-success" : row.progress < 40 ? "bg-danger" : "bg-accent"
                          }`}
                          style={{ width: `${row.progress}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs text-ink-muted">{row.progress}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {byTeacher.map((entry, i) => {
            const tone = TONE_ROTATION[i % TONE_ROTATION.length];
            const rate = entry.planned ? Math.round((entry.done / entry.planned) * 100) : 0;
            return (
              <Card key={entry.teacher} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <ToneBadge icon={BookOpen} tone={tone} />
                  <div>
                    <p className="text-sm font-semibold text-ink">{entry.teacher}</p>
                    <p className="text-xs text-ink-muted">
                      {entry.ecues.length} ECUE{entry.ecues.length > 1 ? "s" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-2xl font-medium text-ink">{entry.done}h</span>
                  <span className="text-sm text-ink-muted">/ {entry.planned}h réalisées</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${rate}%` }} />
                </div>
                <p className="text-xs text-ink-muted">{entry.remaining}h restantes sur {entry.ecues.join(", ")}</p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
