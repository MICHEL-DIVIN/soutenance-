"use client";

import { useState } from "react";
import { Search, Clock, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { LineProgressChart } from "@/components/charts/LineProgressChart";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import {
  semesterProgress,
  ecueDetails,
  pedagogicalAlerts,
  pedagogicalActivity,
} from "@/lib/mock-data";

const STATUS_TONE = {
  "en-cours": "accent",
  complete: "success",
  "en-retard": "danger",
} as const;

const STATUS_LABEL = {
  "en-cours": "En Cours",
  complete: "Complété",
  "en-retard": "En Retard",
};

export default function AvancementPedagogiquePage() {
  const [query, setQuery] = useState("");

  const filtered = ecueDetails.filter((row) =>
    row.ecue.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Avancement Pédagogique Global</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Suivi de la progression des cours pour le Semestre 1 - 2025/2026
          </p>
        </div>

        <div className="grid grid-cols-[1.6fr_1fr] gap-4">
          <Card>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink">Projection Globale Semestre</h2>
                <p className="text-sm text-ink-muted">Progression Réelle vs. Prévue</p>
              </div>
              <div className="flex items-center gap-4 text-xs text-ink-muted">
                <span className="flex items-center gap-1.5">
                  <StatusDot tone="neutral" /> Réelle
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-3 rounded-full border border-dashed border-accent" /> Prévue
                </span>
              </div>
            </div>
            <LineProgressChart
              labels={semesterProgress.labels}
              actual={semesterProgress.actual}
              projected={semesterProgress.projected}
              showAxis
              annotation={`Fin de semestre projetée : ${semesterProgress.projectedEndDate}`}
            />
          </Card>

          <div className="flex flex-col gap-4">
            <StatCard
              label="Heures Totales"
              value={String(semesterProgress.totalHoursDone)}
              suffix={`/ ${semesterProgress.totalHoursPlanned}`}
              icon={Clock}
            />
            <StatCard
              label="Heures en Retard"
              value={`${semesterProgress.hoursLate}h`}
              suffix={`Réparties sur ${semesterProgress.hoursLateSubjects} matières`}
              icon={AlertTriangle}
              tone="danger"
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
              {filtered.map((row) => (
                <tr key={row.ecue} className="border-t border-line">
                  <td className="px-6 py-4 font-medium text-ink">{row.ecue}</td>
                  <td className="px-6 py-4 text-ink-muted">{row.teacher}</td>
                  <td className="px-6 py-4 text-right text-ink">{row.planned}h</td>
                  <td className="px-6 py-4 text-right text-ink">{row.done}h</td>
                  <td className="px-6 py-4">
                    <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                  </td>
                </tr>
              ))}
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
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-muted" />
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
