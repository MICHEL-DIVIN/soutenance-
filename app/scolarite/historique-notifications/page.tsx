"use client";

import { useState } from "react";
import { Filter, Download, ChevronLeft, ChevronRight, RotateCcw, Check } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { smsLog as initialSmsLog, deliveryOverview as initialDeliveryOverview } from "@/lib/mock-data";

const STATUS_TONE = {
  delivre: "success",
  "en-attente": "neutral",
  echoue: "danger",
} as const;

const STATUS_LABEL = {
  delivre: "Délivré",
  "en-attente": "En attente",
  echoue: "Échoué",
};

export default function HistoriqueNotificationsPage() {
  const [smsLog, setSmsLog] = useState(initialSmsLog);
  const [deliveryOverview, setDeliveryOverview] = useState(initialDeliveryOverview);
  const [justRetried, setJustRetried] = useState(false);

  const failedCount = smsLog.filter((e) => e.status === "echoue").length;

  const retryFailed = () => {
    if (failedCount === 0) return;
    setSmsLog((prev) => prev.map((e) => (e.status === "echoue" ? { ...e, status: "delivre" as const } : e)));
    setDeliveryOverview((prev) => ({
      ...prev,
      delivered: prev.delivered + prev.failed,
      failed: 0,
      failedToday: 0,
    }));
    setJustRetried(true);
    setTimeout(() => setJustRetried(false), 3000);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              <Filter size={16} /> Filtres
            </button>
            <button
              type="button"
              className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              Tous les types
            </button>
            <button
              type="button"
              className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              Tous les statuts
            </button>
          </div>
          <button
            type="button"
            className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            <Download size={16} /> Exporter Log
          </button>
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <p className="text-base font-semibold text-ink">Registre SMS</p>
            <p className="text-xs text-ink-muted">Dernière mise à jour : Aujourd&apos;hui, 10:42</p>
          </div>
          <table className="data-table mt-6 w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 pb-3 font-medium">Étudiant</th>
                <th className="px-6 pb-3 font-medium">Date &amp; Heure</th>
                <th className="px-6 pb-3 font-medium">Type</th>
                <th className="px-6 pb-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {smsLog.map((entry, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={entry.student} size="sm" />
                      <div>
                        <p className="font-medium text-ink">{entry.student}</p>
                        <p className="text-xs text-ink-muted">{entry.className}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-ink-muted">{entry.dateTime}</td>
                  <td className="px-6 py-4">
                    <Badge tone={entry.type === "Absence" ? "danger" : entry.type === "Retard" ? "warning" : "accent"}>
                      {entry.type}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    <span className="flex items-center gap-2">
                      <StatusDot tone={STATUS_TONE[entry.status]} />
                      <span className="text-ink">{STATUS_LABEL[entry.status]}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-line px-6 py-4 text-sm text-ink-muted">
            <span>Affichage 1-4 sur 128</span>
            <div className="flex gap-2">
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink hover:bg-ink/[0.04]"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink hover:bg-ink/[0.04]"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </Card>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Aperçu Livraison (Aujourd&apos;hui)</p>
          <div className="flex flex-col gap-4">
            <DeliveryBar tone="success" label="Délivrés" value={deliveryOverview.delivered} />
            <DeliveryBar tone="neutral" label="En attente" value={deliveryOverview.pending} />
            <DeliveryBar tone="danger" label="Échoués" value={deliveryOverview.failed} />
          </div>
        </Card>

        <Card className="border-accent bg-accent text-white">
          {deliveryOverview.failedToday > 0 ? (
            <>
              <p className="text-sm font-semibold">Problèmes de livraison ?</p>
              <p className="mt-2 text-sm text-white/75">
                {deliveryOverview.failedToday} messages ont échoué aujourd&apos;hui. Souhaitez-vous relancer l&apos;envoi ?
              </p>
              <button
                type="button"
                onClick={retryFailed}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-paper px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper/90"
              >
                <RotateCcw size={16} /> Relancer les échecs
              </button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm font-medium">
              <Check size={16} /> Aucun message en échec actuellement.
            </p>
          )}
        </Card>
        {justRetried && (
          <p className="rounded-xl bg-success-soft px-4 py-2.5 text-sm font-medium text-success">
            Tous les messages en échec ont été relancés avec succès.
          </p>
        )}
      </aside>
    </div>
  );
}

function DeliveryBar({
  tone,
  label,
  value,
}: {
  tone: "success" | "neutral" | "danger";
  label: string;
  value: number;
}) {
  const barColor = {
    success: "bg-success",
    neutral: "bg-ink-muted",
    danger: "bg-danger",
  }[tone];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-ink-muted">
          <StatusDot tone={tone} /> {label}
        </span>
        <span className="font-semibold text-ink">{value}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
