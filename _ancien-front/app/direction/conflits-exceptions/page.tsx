"use client";

import { useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, UserX, CalendarClock, Send } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import {
  schedulingConflicts as initialConflicts,
  teacherExceptions as initialExceptions,
  upcomingPriorities,
} from "@/lib/mock-data";
import { useSharedScheduleRequests } from "@/lib/shared-schedule-requests";

const TABS = ["Conflits de planification", "Exceptions"] as const;

type Conflict = (typeof initialConflicts)[number];
type Exception = (typeof initialExceptions)[number];

const EXCEPTION_ICON = { Absence: UserX, Indisponibilité: CalendarClock } as const;

export default function ConflitsExceptionsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  const [conflicts, setConflicts] = useState<Conflict[]>(initialConflicts);
  const [exceptions, setExceptions] = useState<Exception[]>(initialExceptions);
  const [resolveTarget, setResolveTarget] = useState<Conflict | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState(false);
  const [resolvedLog, setResolvedLog] = useState<{ title: string; note: string; at: string }[]>([]);
  const { requests: scheduleRequests, update: setScheduleRequests } = useSharedScheduleRequests();

  const dismissScheduleRequest = (id: string) => {
    setScheduleRequests((prev) => prev.filter((r) => r.id !== id));
  };

  const acknowledgeException = (exception: Exception) => {
    const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    setExceptions((prev) => prev.filter((e) => e.id !== exception.id));
    setResolvedLog((prev) => [
      { title: exception.teacher, note: `Exception prise en compte - ${exception.type.toLowerCase()}`, at: now },
      ...prev,
    ]);
  };

  const openResolve = (conflict: Conflict) => {
    setResolveTarget(conflict);
    setNote("");
    setNoteError(false);
  };

  const confirmResolve = () => {
    if (!resolveTarget) return;
    if (!note.trim()) {
      setNoteError(true);
      return;
    }
    const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    setConflicts((prev) => prev.filter((c) => c.id !== resolveTarget.id));
    setResolvedLog((prev) => [{ title: resolveTarget.title, note, at: now }, ...prev]);
    setResolveTarget(null);
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Conflits &amp; Exceptions</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Gérez les chevauchements d&apos;emploi du temps et les exceptions enseignants.
          </p>
        </div>

        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard label="Conflits actifs" value={String(conflicts.length)} icon={AlertTriangle} tone="danger" />
          <StatCard label="Exceptions en attente" value={String(exceptions.length)} icon={UserX} tone="orange" />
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {conflicts.map((conflict) => (
              <Card key={conflict.id} className="flex flex-col gap-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-danger-soft text-danger">
                      {conflict.type === "teacher" ? <AlertTriangle size={18} /> : <Building2 size={18} />}
                    </span>
                    <div>
                      <p className="font-semibold text-ink">{conflict.title}</p>
                      <p className="text-xs font-medium text-danger">{conflict.label}</p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-paper px-2.5 py-1 text-xs text-ink-muted">
                    {conflict.dateRange}
                  </span>
                </div>

                <div className="flex flex-col divide-y divide-line rounded-xl bg-paper px-4">
                  {conflict.rows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-3 text-sm">
                      <span className="text-ink-muted">{row.label}</span>
                      <span className="font-semibold text-ink">{row.value}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => openResolve(conflict)}
                  className="w-fit rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                >
                  Résoudre
                </button>
              </Card>
            ))}
            {conflicts.length === 0 && (
              <p className="sm:col-span-2 py-8 text-center text-sm text-ink-muted">
                Aucun conflit de planification en cours.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {exceptions.map((exception) => {
              const Icon = EXCEPTION_ICON[exception.type];
              return (
                <Card key={exception.id} className="flex flex-col gap-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-warning-soft text-warning">
                        <Icon size={18} />
                      </span>
                      <div>
                        <p className="font-semibold text-ink">{exception.teacher}</p>
                        <p className="text-xs font-medium text-warning">{exception.type}</p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-paper px-2.5 py-1 text-xs text-ink-muted">
                      {exception.dateRange}
                    </span>
                  </div>
                  <p className="rounded-xl bg-paper px-4 py-3 text-sm text-ink-muted">{exception.reason}</p>
                  <button
                    type="button"
                    onClick={() => acknowledgeException(exception)}
                    className="w-fit rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                  >
                    Accuser réception
                  </button>
                </Card>
              );
            })}
            {exceptions.length === 0 && (
              <p className="sm:col-span-2 py-8 text-center text-sm text-ink-muted">
                Aucune exception enseignant en attente.
              </p>
            )}
          </div>
        )}
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-6 lg:w-80">
        {scheduleRequests.length > 0 && (
          <Card className="border-accent/30 bg-accent-soft/40">
            <div className="mb-4 flex items-center gap-2">
              <Send size={14} className="text-accent" />
              <p className="text-sm font-semibold text-ink">
                Demandes de Bureau de Classe ({scheduleRequests.length})
              </p>
            </div>
            <div className="flex flex-col gap-3">
              {scheduleRequests.map((r) => (
                <div key={r.id} className="rounded-xl border border-border bg-surface p-3">
                  <p className="text-sm font-medium text-ink">{r.session}</p>
                  <p className="text-xs text-ink-muted">
                    {r.newRoom && `Nouvelle salle : ${r.newRoom}`}
                    {r.newRoom && r.newTime && " · "}
                    {r.newTime && `Nouvelle heure : ${r.newTime}`}
                  </p>
                  {r.motif && <p className="mt-1 text-xs text-ink-muted">Motif : {r.motif}</p>}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-ink-muted">{r.requestedAt}</span>
                    <button
                      type="button"
                      onClick={() => dismissScheduleRequest(r.id)}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      Traitée
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Priorités à Venir</p>
          <div className="flex flex-col gap-3">
            {upcomingPriorities.map((priority) => (
              <div key={priority.title} className="rounded-xl border border-border p-4">
                <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                  {priority.badge}
                </span>
                <p className="mt-2 text-sm font-medium text-ink">{priority.title}</p>
                <p className="text-xs text-ink-muted">{priority.detail}</p>
              </div>
            ))}
          </div>
        </Card>

        {resolvedLog.length > 0 && (
          <Card>
            <p className="mb-4 text-sm font-semibold text-ink">Résolutions Récentes</p>
            <div className="flex flex-col gap-3">
              {resolvedLog.map((entry, i) => (
                <div key={i} className="flex gap-3 border-l-2 border-success pl-3">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" />
                  <div>
                    <p className="text-sm font-medium text-ink">{entry.title}</p>
                    <p className="text-xs text-ink-muted">{entry.note}</p>
                    <p className="text-xs text-ink-muted">{entry.at}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </aside>

      <Modal
        open={!!resolveTarget}
        onClose={() => setResolveTarget(null)}
        title="Résoudre le conflit"
        description={resolveTarget?.title}
      >
        <FormField label="Action corrective">
          <textarea
            rows={3}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError) setNoteError(false);
            }}
            placeholder={
              resolveTarget?.type === "room"
                ? "Ex : Séance déplacée en Amphi C (capacité suffisante)."
                : "Ex : Cours du Prof. Ndiaye déplacé à 10h00, salle A201."
            }
            className={`${inputClasses} ${noteError ? "border-danger ring-1 ring-danger/30" : ""}`}
          />
          {noteError && (
            <p className="text-xs font-medium text-danger">
              L&apos;action corrective doit être précisée pour tracer la résolution.
            </p>
          )}
        </FormField>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setResolveTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={confirmResolve}>Marquer comme résolu</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
