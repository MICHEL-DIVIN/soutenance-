"use client";

import { useState } from "react";
import { AlertTriangle, Send, History, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import {
  incidentSessionOptions,
  incidentTypeOptions,
  urgencyLevels,
  plannedInterventions,
  technicalContacts,
} from "@/lib/mock-data";
import { useSharedIncidents } from "@/lib/shared-incidents";
import { ENSEIGNANT_USER } from "@/lib/nav-config";

const TONE_SELECTED: Record<string, string> = {
  success: "border-success bg-success-soft",
  warning: "border-warning bg-warning-soft",
  danger: "border-danger bg-danger-soft",
};

export default function IncidentsPage() {
  const { incidents, update: setIncidents } = useSharedIncidents();
  const history = incidents.filter((i) => i.source === "Enseignant");
  const [urgency, setUrgency] = useState("moyen");
  const [session, setSession] = useState("");
  const [type, setType] = useState("");
  const [description, setDescription] = useState("");
  const [justSent, setJustSent] = useState(false);

  const canSubmit = session !== "" && type !== "" && description.trim() !== "";

  const submit = () => {
    if (!canSubmit) return;
    setIncidents((prev) => [
      {
        id: crypto.randomUUID(),
        date: "Aujourd'hui, à l'instant",
        type,
        room: session.split(" - ")[0],
        status: "ouvert" as const,
        source: "Enseignant" as const,
        reportedBy: ENSEIGNANT_USER.name,
      },
      ...prev,
    ]);
    setSession("");
    setType("");
    setDescription("");
    setJustSent(true);
    setTimeout(() => setJustSent(false), 2500);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
      <Card className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-danger-soft text-danger">
            <AlertTriangle size={18} />
          </span>
          <h1 className="text-lg font-semibold text-ink">Signaler un incident</h1>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="text-sm text-ink">Session Concernée</label>
            <Select
              className="mt-2"
              value={session}
              onChange={setSession}
              placeholder="Sélectionnez une session..."
              options={incidentSessionOptions.map((option) => ({ value: option, label: option }))}
            />
          </div>
          <div>
            <label className="text-sm text-ink">Type d&apos;incident</label>
            <Select
              className="mt-2"
              value={type}
              onChange={setType}
              placeholder="Sélectionnez un type..."
              options={incidentTypeOptions.map((option) => ({ value: option, label: option }))}
            />
          </div>
        </div>

        <div>
          <p className="mb-3 text-sm text-ink">Niveau d&apos;urgence</p>
          <div className="grid grid-cols-3 gap-4">
            {urgencyLevels.map((level) => (
              <button
                key={level.value}
                type="button"
                onClick={() => setUrgency(level.value)}
                className={`rounded-2xl border p-4 text-center transition-colors ${
                  urgency === level.value
                    ? TONE_SELECTED[level.tone]
                    : "border-border hover:bg-ink/[0.02]"
                }`}
              >
                <p className="font-semibold text-ink">{level.label}</p>
                <p className="text-sm text-ink-muted">{level.detail}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-sm text-ink">Description détaillée</label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez le problème rencontré avec le plus de détails possible..."
            className="mt-2 w-full rounded-xl border border-border bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={submit}
            disabled={!canSubmit}
            className="flex w-fit items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-40"
          >
            <Send size={16} /> Envoyer le rapport
          </button>
          {justSent && <span className="text-sm font-medium text-success">Rapport envoyé.</span>}
        </div>
      </Card>

      <Card className="p-0">
        <div className="flex items-center justify-between px-6 pt-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
              <History size={16} />
            </span>
            <h2 className="text-base font-semibold text-ink">Historique de mes rapports</h2>
          </div>
        </div>
        <table className="data-table mt-6 w-full text-left text-sm">
          <thead>
            <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
              <th className="px-6 py-3 font-medium">Date</th>
              <th className="px-6 py-3 font-medium">Type</th>
              <th className="px-6 py-3 font-medium">Salle</th>
              <th className="px-6 py-3 font-medium">Statut</th>
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="px-6 py-4 text-ink">{row.date}</td>
                <td className="px-6 py-4 font-medium text-ink">{row.type}</td>
                <td className="px-6 py-4 text-ink-muted">{row.room}</td>
                <td className="px-6 py-4">
                  <Badge tone={row.status === "ouvert" ? "danger" : "neutral"}>
                    {row.status === "ouvert" ? "Ouvert" : "Traité"}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="h-2" />
      </Card>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Interventions Prévues
          </p>
          <div className="flex flex-col gap-3">
            {plannedInterventions.map((item) => (
              <div key={item.title} className="flex items-center gap-3 rounded-xl bg-paper p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Wrench size={16} />
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">{item.title}</p>
                  <p className="text-xs text-ink-muted">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Contacts Techniques
          </p>
          <div className="flex flex-col gap-3">
            {technicalContacts.map((contact) => (
              <div key={contact.name} className="flex items-center gap-3">
                <Avatar name={contact.name} />
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink">{contact.name}</p>
                  <p className="text-xs text-ink-muted">{contact.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </aside>
    </div>
  );
}
