"use client";

import { useState } from "react";
import { Search, Clock, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { LineProgressChart } from "@/components/charts/LineProgressChart";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { semesterProgress, pedagogicalAlerts, pedagogicalActivity, academicYear } from "@/lib/mock-data";
import { useSharedEcuePrograms, ecueDoneHours, ecueStatus } from "@/lib/shared-ecue";
import { semesterStatus } from "@/lib/calendar";

const STATUS_TONE = {
  "en-cours": "accent",
  complete: "success",
} as const;

const STATUS_LABEL = {
  "en-cours": "En Cours",
  complete: "Complété",
};

export default function AvancementPedagogiquePage() {
  const { ecuePrograms } = useSharedEcuePrograms();
  const [query, setQuery] = useState("");

  const filtered = ecuePrograms.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()));

  // Remplace les totaux figés de semesterProgress par la somme réelle des
  // heures faites/prévues sur tous les ECUE (même source que le tableau
  // "Détails par ECUE" juste en dessous) - les deux ne pouvaient auparavant
  // pas se contredire moins facilement puisqu'ils venaient de deux endroits.
  const totalHoursDone = ecuePrograms.reduce((sum, e) => sum + ecueDoneHours(e), 0);
  const totalHoursPlanned = ecuePrograms.reduce((sum, e) => sum + e.hours, 0);
  const unfinishedCount = ecuePrograms.filter((e) => ecueStatus(e) !== "complete").length;
  const projectedEndDate = new Date(`${academicYear.semester2.end}T00:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Avancement Pédagogique Global</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Suivi de la progression des cours pour le {semesterStatus(new Date(), academicYear).label} -{" "}
            {academicYear.current}
          </p>
        </div>

        <div className="grid grid-cols-[1.6fr_1fr] gap-4">
          <Card>
            <div className="mb-6">
              <h2 className="text-base font-semibold text-ink">Projection Globale Semestre</h2>
              <p className="text-sm text-ink-muted">Progression Réelle vs. Prévue</p>
            </div>
            <LineProgressChart
              labels={semesterProgress.labels}
              actual={semesterProgress.actual}
              projected={semesterProgress.projected}
              showAxis
              annotation={`Fin de semestre : ${projectedEndDate}`}
            />
          </Card>

          <div className="stagger-in flex flex-col gap-4">
            <StatCard
              label="Heures Totales"
              value={String(totalHoursDone)}
              suffix={`/ ${totalHoursPlanned}`}
              icon={Clock}
            />
            <StatCard
              label="Heures Restantes"
              value={`${Math.max(0, totalHoursPlanned - totalHoursDone)}h`}
              suffix={`Sur ${unfinishedCount} ECUE non terminés`}
              icon={AlertTriangle}
              tone={unfinishedCount > 0 ? "danger" : "green"}
            />
          </div>
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <h2 className="text-base font-semibold text-ink">Détails par ECUE</h2>
            <div className="relative w-64">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrer par ECUE..."
                className="w-full rounded-full border border-border bg-paper py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>
          </div>

          <table className="data-table mt-6 w-full text-left text-sm">
            <thead>
              <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 py-3 font-medium">ECUE</th>
                <th className="px-6 py-3 font-medium">Enseignant</th>
                <th className="px-6 py-3 text-right font-medium">Heures Prévues</th>
                <th className="px-6 py-3 text-right font-medium">Heures Réalisées</th>
                <th className="px-6 py-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ecue) => {
                const status = ecueStatus(ecue);
                return (
                  <tr key={ecue.code} className="border-t border-line">
                    <td className="px-6 py-4">
                      <p className="font-medium text-ink">{ecue.name}</p>
                      <p className="text-xs text-ink-muted">{ecue.code}</p>
                    </td>
                    <td className="px-6 py-4 text-ink-muted">{ecue.teacher}</td>
                    <td className="px-6 py-4 text-right text-ink">{ecue.hours}h</td>
                    <td className="px-6 py-4 text-right text-ink">{ecueDoneHours(ecue)}h</td>
                    <td className="px-6 py-4">
                      <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-ink-muted">
                    Aucun ECUE pour ce filtre.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Alertes Pédagogiques</p>
          <ul className="flex flex-col gap-3">
            {pedagogicalAlerts.map((alert) => (
              <li
                key={alert.title}
                className={`rounded-xl border-l-2 p-3 text-sm ${
                  alert.tone === "danger" ? "border-danger bg-danger-soft/60" : "border-line bg-paper"
                }`}
              >
                <p className="font-medium text-ink">{alert.title}</p>
                <p className="mt-1 text-xs text-ink-muted">{alert.detail}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Activités Récentes</p>
          <ul className="flex flex-col gap-4">
            {pedagogicalActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <StatusDot tone="accent" />
                <div>
                  <p className="text-sm font-medium text-ink">{activity.text}</p>
                  <p className="text-xs text-ink-muted">{activity.meta}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </aside>
    </div>
  );
}
