"use client";

import { useState } from "react";
import { Megaphone, Send, History, Filter, CalendarClock, Info } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

// La sévérité est un signal, pas un simple filtre neutre — chaque niveau
// porte la même teinte que son statut équivalent ailleurs dans l'app
// (Faible = success, Critique = danger), pas un bleu générique de sélection.
// Classes écrites en toutes lettres (pas interpolées) pour que Tailwind les
// détecte au build.
const SEVERITY_CLASSES = {
  Faible: "bg-success-soft text-success",
  Moyen: "bg-warning-soft text-warning",
  Critique: "bg-danger-soft text-danger",
} as const;
import {
  bureauIncidentSessionOptions,
  bureauIncidentTypeOptions,
  bureauSeverityLevels,
  bureauIncidentHistory as initialHistory,
  planningExceptionSessions,
} from "@/lib/mock-data";

export default function BureauIncidentsPage() {
  const [severity, setSeverity] = useState<(typeof bureauSeverityLevels)[number]>("Moyen");
  const [session, setSession] = useState(bureauIncidentSessionOptions[0]);
  const [type, setType] = useState(bureauIncidentTypeOptions[0]);
  const [description, setDescription] = useState(
    "Vidéoprojecteur HS. Câble HDMI semble endommagé, aucune source détectée."
  );
  const [history, setHistory] = useState(initialHistory);
  const [justSent, setJustSent] = useState(false);

  const [exceptionSession, setExceptionSession] = useState(planningExceptionSessions[0]);
  const [newRoom, setNewRoom] = useState("");
  const [newTime, setNewTime] = useState("");
  const [motif, setMotif] = useState("");
  const [exceptionSent, setExceptionSent] = useState(false);
  const [exceptionError, setExceptionError] = useState(false);

  const submitIncident = () => {
    if (!description.trim()) return;
    setHistory((prev) => [
      { date: "Aujourd'hui, à l'instant", type, room: session.split(" - ")[0], status: "ouvert" as const },
      ...prev,
    ]);
    setDescription("");
    setJustSent(true);
    setTimeout(() => setJustSent(false), 2500);
  };

  const submitException = () => {
    if (!newRoom && !newTime) {
      setExceptionError(true);
      return;
    }
    setExceptionError(false);
    setExceptionSent(true);
    setTimeout(() => setExceptionSent(false), 2500);
    setNewRoom("");
    setNewTime("");
    setMotif("");
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Gestion des Incidents</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Signalez et suivez les anomalies liées aux cours et au matériel.
          </p>
        </div>

        <Card className="flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-danger-soft text-danger">
              <Megaphone size={18} />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-ink">Signaler un incident</h2>
              <p className="text-sm text-ink-muted">Déclarez une panne de matériel ou un problème urgent en salle.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="text-sm text-ink">Séance concernée</label>
              <select
                value={session}
                onChange={(e) => setSession(e.target.value)}
                className="mt-2 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {bureauIncidentSessionOptions.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-ink">Type d&apos;incident</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="mt-2 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              >
                {bureauIncidentTypeOptions.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-sm text-ink">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-2 w-full rounded-xl border border-border bg-paper p-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="mb-2 text-sm text-ink">Sévérité :</p>
              <div className="flex gap-2">
                {bureauSeverityLevels.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSeverity(level)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      severity === level
                        ? SEVERITY_CLASSES[level]
                        : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {justSent && <span className="text-sm font-medium text-success">Signalement envoyé.</span>}
              <button
                type="button"
                onClick={submitIncident}
                className="flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
              >
                <Send size={16} /> Soumettre
              </button>
            </div>
          </div>
        </Card>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent">
                <History size={16} />
              </span>
              <h2 className="text-base font-semibold text-ink">Historique de mes signalements</h2>
            </div>
            <button type="button" className="text-ink-muted hover:text-ink">
              <Filter size={16} />
            </button>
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
              {history.map((row, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-6 py-4 text-ink">{row.date}</td>
                  <td className="px-6 py-4 font-medium text-ink">{row.type}</td>
                  <td className="px-6 py-4 text-ink-muted">{row.room}</td>
                  <td className="px-6 py-4">
                    <Badge tone={row.status === "ouvert" ? "accent" : "neutral"}>
                      {row.status === "ouvert" ? "Ouvert" : "Traité"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="py-4 text-center">
            <button type="button" className="text-sm font-medium text-accent hover:underline">
              Voir tout l&apos;historique
            </button>
          </div>
        </Card>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card className="flex flex-col gap-5">
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
              <CalendarClock size={18} />
            </span>
            <Badge tone="warning">En attente</Badge>
          </div>
          <div>
            <h2 className="text-base font-semibold text-ink">Exception de planification</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Demander un changement de salle ou d&apos;heure pour une séance à venir.
            </p>
          </div>

          <div>
            <label className="text-xs text-ink-muted">Séance cible</label>
            <select
              value={exceptionSession}
              onChange={(e) => setExceptionSession(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink"
            >
              {planningExceptionSessions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-ink-muted">Nouvelle Salle</label>
              <input
                value={newRoom}
                onChange={(e) => {
                  setNewRoom(e.target.value);
                  if (exceptionError) setExceptionError(false);
                }}
                placeholder="Ex: 201"
                className={`mt-1 w-full rounded-xl border bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted ${
                  exceptionError ? "border-danger ring-1 ring-danger/30" : "border-border"
                }`}
              />
            </div>
            <div>
              <label className="text-xs text-ink-muted">Nouvelle Heure</label>
              <input
                type="time"
                value={newTime}
                onChange={(e) => {
                  setNewTime(e.target.value);
                  if (exceptionError) setExceptionError(false);
                }}
                className={`mt-1 w-full rounded-xl border bg-paper px-3 py-2.5 text-sm text-ink ${
                  exceptionError ? "border-danger ring-1 ring-danger/30" : "border-border"
                }`}
              />
            </div>
          </div>
          {exceptionError && (
            <p className="text-xs font-medium text-danger">Indiquez une nouvelle salle ou une nouvelle heure.</p>
          )}

          <div>
            <label className="text-xs text-ink-muted">Motif</label>
            <input
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Raison de la demande brève"
              className="mt-1 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <button
            type="button"
            onClick={submitException}
            className="rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            Soumettre la demande
          </button>
          {exceptionSent && (
            <p className="text-sm font-medium text-success">Demande envoyée à la Direction Pédagogique.</p>
          )}
        </Card>

        <Card className="flex gap-3 border-l-4 border-l-ink">
          <Info size={18} className="mt-0.5 shrink-0 text-ink-muted" />
          <div>
            <p className="text-sm font-semibold text-ink">Délai de traitement</p>
            <p className="mt-1 text-sm text-ink-muted">
              Les incidents matériels sont généralement traités sous 4h par l&apos;équipe IT. Les exceptions
              de planning nécessitent 24h.
            </p>
          </div>
        </Card>
      </aside>
    </div>
  );
}
