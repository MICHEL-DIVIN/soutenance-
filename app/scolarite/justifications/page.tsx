"use client";

import { useMemo, useState } from "react";
import { Filter, Clock, Paperclip, ZoomIn, Download, X, Check, GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { StatusDot } from "@/components/ui/Badge";
import { justificationRequests as initialRequests } from "@/lib/mock-data";

export default function JustificationsPage() {
  const [requests, setRequests] = useState(initialRequests);
  const [selectedId, setSelectedId] = useState(initialRequests[0]?.id ?? null);
  const [comment, setComment] = useState("");
  const [refuseError, setRefuseError] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const selected = requests.find((r) => r.id === selectedId);
  const totalAttachments = useMemo(() => requests.reduce((sum, r) => sum + r.attachments, 0), [requests]);
  const classesConcerned = useMemo(() => new Set(requests.map((r) => r.className)).size, [requests]);

  const advance = (message: string) => {
    if (!selectedId) return;
    const remaining = requests.filter((r) => r.id !== selectedId);
    setRequests(remaining);
    setSelectedId(remaining[0]?.id ?? null);
    setComment("");
    setRefuseError(false);
    setFeedback(message);
    setTimeout(() => setFeedback(null), 3000);
  };

  const accept = () => advance("Justification acceptée — l'absence est couverte.");

  const refuse = () => {
    if (!comment.trim()) {
      setRefuseError(true);
      return;
    }
    advance("Justification refusée — absence non justifiée maintenue, motif enregistré.");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Justifications en Attente</h1>
          <p className="mt-1 text-sm text-ink-muted">Examen et validation des motifs d&apos;absence.</p>
        </div>
        <button
          type="button"
          className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
        >
          <Filter size={16} /> Filtrer
        </button>
      </div>

      {requests.length > 0 && (
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="En attente" value={String(requests.length)} icon={Clock} tone="blue" />
          <StatCard label="Documents joints" value={String(totalAttachments)} icon={Paperclip} tone="purple" />
          <StatCard label="Classes concernées" value={String(classesConcerned)} icon={GraduationCap} tone="teal" />
        </div>
      )}

      {requests.length === 0 ? (
        <Card className="py-12 text-center text-sm text-ink-muted">
          Aucune demande de justification en attente.
        </Card>
      ) : (
        <div className="grid grid-cols-[1.4fr_1fr] gap-4">
          <div className="stagger-in flex flex-col gap-4">
            {requests.map((request) => {
              const active = request.id === selectedId;
              const overnight = /hier|jour/i.test(request.submitted);
              return (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => setSelectedId(request.id)}
                  className="text-left"
                >
                  <Card
                    className={`flex flex-col gap-4 transition-colors ${
                      active ? "ring-1 ring-accent" : "hover:border-ink/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-baseline gap-3">
                        <span className="font-display text-xl font-medium text-ink-muted/50">
                          {request.id.split("-").pop()}
                        </span>
                        <div>
                          <p className="font-display text-base font-medium text-ink">{request.student}</p>
                          <p className="text-xs text-ink-muted">{request.className}</p>
                        </div>
                      </div>
                      <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                        <StatusDot tone={overnight ? "warning" : "neutral"} />
                        {request.submitted}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-4 border-t border-line pt-3.5 text-sm">
                      <div>
                        <p className="text-xs text-ink-muted">Date d&apos;absence</p>
                        <p className="text-ink">{request.absenceDate}</p>
                      </div>
                      <div>
                        <p className="text-xs text-ink-muted">Motif déclaré</p>
                        <p className="font-medium text-ink">{request.reason}</p>
                      </div>
                    </div>
                    <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <Paperclip size={12} />
                      {request.attachments} document{request.attachments > 1 ? "s" : ""} joint
                      {request.attachments > 1 ? "s" : ""}
                    </p>
                  </Card>
                </button>
              );
            })}
          </div>

          {selected && (
            <Card className="flex flex-col gap-4">
              <div>
                <p className="text-base font-semibold text-ink">Détails de la demande</p>
                <p className="text-xs text-ink-muted">
                  {selected.student} • {selected.id}
                </p>
              </div>

              <div className="relative flex flex-1 items-end justify-center rounded-xl bg-paper p-4">
                <div className="w-full space-y-2 opacity-40">
                  <div className="h-4 w-1/2 rounded bg-ink-muted/30" />
                  <div className="h-3 w-3/4 rounded bg-ink-muted/20" />
                  <div className="h-3 w-2/3 rounded bg-ink-muted/20" />
                  <div className="h-3 w-1/2 rounded bg-ink-muted/20" />
                </div>
                <div className="absolute bottom-3 right-3 flex gap-2">
                  <button
                    type="button"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink-muted shadow hover:text-ink"
                  >
                    <ZoomIn size={14} />
                  </button>
                  <button
                    type="button"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink-muted shadow hover:text-ink"
                  >
                    <Download size={14} />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-ink-muted" htmlFor="comment">
                  Commentaire {refuseError ? <span className="text-danger">(motif de refus requis)</span> : "(optionnel pour un acceptation, obligatoire en cas de refus)"}
                </label>
                <textarea
                  id="comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (refuseError) setRefuseError(false);
                  }}
                  placeholder="Ajouter une note..."
                  className={`mt-1 w-full rounded-xl border bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30 ${
                    refuseError ? "border-danger ring-1 ring-danger/30" : "border-border"
                  }`}
                />
                {refuseError && (
                  <p className="mt-1.5 text-xs font-medium text-danger">
                    Un refus doit être motivé — l&apos;étudiant peut faire appel de la décision.
                  </p>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={refuse}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full border border-danger px-4 py-2.5 text-sm font-medium text-danger hover:bg-danger-soft"
                >
                  <X size={16} /> Refuser
                </button>
                <button
                  type="button"
                  onClick={accept}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
                >
                  <Check size={16} /> Accepter
                </button>
              </div>
            </Card>
          )}
        </div>
      )}
      {feedback && (
        <p className="fixed bottom-6 right-6 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          {feedback}
        </p>
      )}
    </div>
  );
}
