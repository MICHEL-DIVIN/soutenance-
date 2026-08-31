"use client";

import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { hoursTracking } from "@/lib/mock-data";

const TABS = ["Matrices d'heures", "Rapports par entité"] as const;

export default function MatricesRapportsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);

  return (
    <div className="flex flex-col gap-6">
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
              <h2 className="text-lg font-semibold text-ink">Suivi des Heures par ECUE</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Vue détaillée de la planification et de l&apos;exécution des volumes horaires.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
              >
                <Download size={16} /> PDF
              </button>
              <button
                type="button"
                className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
              >
                <FileSpreadsheet size={16} /> Excel
              </button>
            </div>
          </div>

          <div className="mt-6 flex gap-4">
            <div>
              <label className="text-xs text-ink-muted">Semestre</label>
              <select className="mt-1 block rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink">
                <option>Semestre 1 (2025)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-ink-muted">Département</label>
              <select className="mt-1 block rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink">
                <option>Tous les départements</option>
              </select>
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
        <p className="text-sm text-ink-muted">Aucun rapport par entité disponible pour le moment.</p>
      )}
    </div>
  );
}
