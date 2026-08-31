"use client";

import { useState } from "react";
import { Download, Check, AlertCircle, Circle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { Users, Fingerprint, ShieldAlert } from "lucide-react";
import { biometricStats, enrollmentList } from "@/lib/mock-data";

const TABS = ["Tous", "Enrôlés", "En attente"] as const;

const STATUS_TONE = {
  complet: "success",
  "non-enrole": "neutral",
  incomplet: "danger",
} as const;

const STATUS_LABEL = {
  complet: "Complet",
  "non-enrole": "Non Enrôlé",
  incomplet: "Incomplet",
};

export default function EmpreintesBiometriquesPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("En attente");
  const [rows, setRows] = useState(enrollmentList);
  const [stats, setStats] = useState(biometricStats);

  const filtered = rows.filter((row) => {
    if (tab === "Tous") return true;
    if (tab === "Enrôlés") return row.status === "complet";
    return row.status !== "complet";
  });

  const enroll = (matricule: string) => {
    setRows((prev) =>
      prev.map((r) => (r.matricule === matricule ? { ...r, indexLeft: true, indexRight: true, status: "complet" } : r))
    );
    setStats((prev) => ({
      ...prev,
      enrolled: prev.enrolled + 1,
      pending: prev.pending - 1,
      enrolledRate: Math.round(((prev.enrolled + 1) / prev.totalStudents) * 100),
    }));
  };

  const deactivate = (matricule: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.matricule === matricule ? { ...r, indexLeft: false, indexRight: false, status: "non-enrole" } : r
      )
    );
    setStats((prev) => ({
      ...prev,
      enrolled: prev.enrolled - 1,
      pending: prev.pending + 1,
      enrolledRate: Math.round(((prev.enrolled - 1) / prev.totalStudents) * 100),
    }));
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Gestion Biométrique</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Statut d&apos;enrôlement par classe - Année Académique 2023-2024
          </p>
        </div>
        <div className="flex gap-3">
          <select className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm text-ink">
            <option>Licence 3 Informatique</option>
          </select>
          <button
            type="button"
            className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            <Download size={16} /> Rapport
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Total Étudiants" value={String(stats.totalStudents)} icon={Users} />
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Enrôlés</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Fingerprint size={16} />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-ink">{stats.enrolled}</span>
            <span className="text-sm text-ink-muted">{stats.enrolledRate}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent-soft">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${stats.enrolledRate}%` }}
            />
          </div>
        </Card>
        <StatCard
          label="En attente"
          value={String(stats.pending)}
          suffix="Action requise"
          icon={ShieldAlert}
        />
      </div>

      <Card className="p-0">
        <div className="flex items-center justify-between px-6 pt-6">
          <p className="text-base font-semibold text-ink">Liste d&apos;Enrôlement</p>
          <div className="flex gap-2">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === t
                    ? "bg-accent text-white"
                    : "border border-border text-ink hover:bg-ink/[0.04]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <table className="data-table mt-6 w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-ink-muted">
              <th className="px-6 pb-3 font-medium">Matricule</th>
              <th className="px-6 pb-3 font-medium">Nom complet</th>
              <th className="px-6 pb-3 font-medium">Index Gauche</th>
              <th className="px-6 pb-3 font-medium">Index Droit</th>
              <th className="px-6 pb-3 font-medium">Statut</th>
              <th className="px-6 pb-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.matricule} className="border-t border-line">
                <td className="px-6 py-4 text-ink-muted">{row.matricule}</td>
                <td className="px-6 py-4 font-medium text-ink">{row.name}</td>
                <td className="px-6 py-4">
                  {row.indexLeft ? (
                    <Check size={16} className="text-success" />
                  ) : (
                    <Circle size={16} className="text-ink-muted" />
                  )}
                </td>
                <td className="px-6 py-4">
                  {row.indexRight ? (
                    <Check size={16} className="text-success" />
                  ) : row.status === "incomplet" ? (
                    <AlertCircle size={16} className="text-danger" />
                  ) : (
                    <Circle size={16} className="text-ink-muted" />
                  )}
                </td>
                <td className="px-6 py-4">
                  <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                </td>
                <td className="px-6 py-4">
                  {row.status === "complet" && (
                    <button
                      type="button"
                      onClick={() => deactivate(row.matricule)}
                      className="text-sm font-medium text-danger hover:underline"
                    >
                      Désactiver
                    </button>
                  )}
                  {row.status === "non-enrole" && (
                    <button
                      type="button"
                      onClick={() => enroll(row.matricule)}
                      className="rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/90"
                    >
                      Enrôler
                    </button>
                  )}
                  {row.status === "incomplet" && (
                    <button
                      type="button"
                      onClick={() => enroll(row.matricule)}
                      className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                    >
                      Reprendre
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex items-center justify-between border-t border-line px-6 py-4 text-sm text-ink-muted">
          <span>Affichage 1-{filtered.length} sur {stats.pending} en attente</span>
        </div>
      </Card>
    </div>
  );
}
