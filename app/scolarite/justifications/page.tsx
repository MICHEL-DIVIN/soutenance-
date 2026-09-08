"use client";

import { useMemo, useState } from "react";
import { Filter, Clock, Paperclip, X, Check, GraduationCap, FileText, School } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { StatusDot } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { justificationRequests as initialRequests } from "@/lib/mock-data";

const ALL_CLASSES = "Toutes les classes";

export default function JustificationsPage() {
  const [requests, setRequests] = useState(initialRequests);
  const [selectedId, setSelectedId] = useState(initialRequests[0]?.id ?? null);
  const [comment, setComment] = useState("");
  const [refuseError, setRefuseError] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [classFilter, setClassFilter] = useState(ALL_CLASSES);
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewingAttachment, setViewingAttachment] = useState<{ request: (typeof initialRequests)[number]; page: number } | null>(null);
  const selected = requests.find((r) => r.id === selectedId);
  const totalAttachments = useMemo(() => requests.reduce((sum, r) => sum + r.attachments, 0), [requests]);
  const classesConcerned = useMemo(() => new Set(requests.map((r) => r.className)).size, [requests]);
  const classOptions = useMemo(() => [ALL_CLASSES, ...new Set(requests.map((r) => r.className))], [requests]);
  const visibleRequests = classFilter === ALL_CLASSES ? requests : requests.filter((r) => r.className === classFilter);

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
        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-medium hover:bg-ink/[0.04] ${
              classFilter !== ALL_CLASSES ? "border-accent text-accent" : "border-border text-ink"
            }`}
          >
            <Filter size={16} /> {classFilter === ALL_CLASSES ? "Filtrer" : classFilter}
          </button>
          {filterOpen && (
            <div className="absolute right-0 top-full z-10 mt-2 w-56 rounded-2xl border border-border bg-surface p-2 shadow-lg">
              {classOptions.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setClassFilter(c);
                    setFilterOpen(false);
                  }}
                  className={`block w-full rounded-xl px-3 py-2 text-left text-sm ${
                    classFilter === c ? "bg-accent-soft text-accent" : "text-ink hover:bg-paper"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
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
            {visibleRequests.length === 0 && (
              <Card className="py-8 text-center text-sm text-ink-muted">
                Aucune demande pour {classFilter}.
              </Card>
            )}
            {visibleRequests.map((request) => {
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

              <div>
                <p className="mb-2 text-xs text-ink-muted">
                  {selected.attachments} document{selected.attachments > 1 ? "s" : ""} joint
                  {selected.attachments > 1 ? "s" : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: selected.attachments }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setViewingAttachment({ request: selected, page: i + 1 })}
                      className="flex w-24 flex-col items-center gap-1.5 rounded-xl border border-border bg-paper p-3 text-center hover:border-accent/40 hover:bg-accent-soft"
                    >
                      <FileText size={20} className="text-ink-muted" />
                      <span className="text-[11px] font-medium text-ink">Pièce {i + 1}</span>
                    </button>
                  ))}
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

      <Modal
        open={viewingAttachment !== null}
        onClose={() => setViewingAttachment(null)}
        title={viewingAttachment ? `Pièce ${viewingAttachment.page} — ${viewingAttachment.request.id}` : "Pièce jointe"}
        description={viewingAttachment?.request.student}
      >
        {viewingAttachment && (
          <div className="rounded-2xl border border-border bg-paper p-6">
            <div className="mb-4 flex items-center gap-2 border-b border-line pb-4">
              <School size={18} className="text-accent" />
              <p className="font-display text-sm font-medium text-ink">Justificatif d&apos;absence — eduKa</p>
            </div>
            <div className="flex flex-col gap-3 text-sm text-ink">
              <div className="flex justify-between">
                <span className="text-ink-muted">Étudiant</span>
                <span className="font-medium">{viewingAttachment.request.student}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Classe</span>
                <span className="font-medium">{viewingAttachment.request.className}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Absence</span>
                <span className="font-medium">{viewingAttachment.request.absenceDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Motif déclaré</span>
                <span className="font-medium">{viewingAttachment.request.reason}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Soumis</span>
                <span className="font-medium">{viewingAttachment.request.submitted}</span>
              </div>
            </div>
            <p className="mt-6 border-t border-line pt-4 text-xs text-ink-muted">
              Pièce {viewingAttachment.page} sur {viewingAttachment.request.attachments} jointe à la demande{" "}
              {viewingAttachment.request.id}.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
