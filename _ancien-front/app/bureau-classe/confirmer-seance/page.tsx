"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PenLine, Users, Clock, Check, Circle, UserCheck2, Link2, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import {
  parseAttendance,
  useSharedSessions,
  sessionArchive,
  TODAY_ISO,
  type FicheChapter,
} from "@/lib/shared-sessions";
import { mandateInfo, recentScans } from "@/lib/mock-data";

function formatDayLabel(iso: string): string {
  const label = new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const COURSE_TYPES = ["CM", "TD", "TP", "TPE"] as const;

export default function ConfirmerSeancePage() {
  return (
    <Suspense fallback={null}>
      <ConfirmerSeanceContent />
    </Suspense>
  );
}

function ConfirmerSeanceContent() {
  const { sessions: liveSessions, submitFiche } = useSharedSessions();
  const allSessions = [...liveSessions, ...sessionArchive];
  const distinctDates = Array.from(new Set(allSessions.map((s) => s.date))).sort();

  const [viewDate, setViewDate] = useState(TODAY_ISO);
  const dateIndex = distinctDates.indexOf(viewDate);
  const isToday = viewDate === TODAY_ISO;
  const daySessions = allSessions.filter((s) => s.date === viewDate).sort((a, b) => a.time.localeCompare(b.time));

  const searchParams = useSearchParams();
  const requestedId = searchParams.get("session");
  const initialSession =
    daySessions.find((s) => s.id === requestedId) ?? daySessions.find((s) => s.ficheStatus === "non-effectuee") ?? daySessions[0];
  const [selectedId, setSelectedId] = useState<string | null>(initialSession?.id ?? null);
  const selected = daySessions.find((s) => s.id === selectedId) ?? initialSession;

  const [editing, setEditing] = useState(false);
  const [courseType, setCourseType] = useState<(typeof COURSE_TYPES)[number]>(initialSession?.defaultType ?? "TP");
  const [chapters, setChapters] = useState<FicheChapter[]>(initialSession?.defaultChapters ?? []);
  const [studentsPresent, setStudentsPresent] = useState("");
  const [actualEnd, setActualEnd] = useState(initialSession?.endTime ?? "");
  const [remarks, setRemarks] = useState("");
  const [resource, setResource] = useState("");
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const changeDay = (delta: number) => {
    const next = distinctDates[dateIndex + delta];
    if (!next) return;
    setViewDate(next);
    setSelectedId(null);
    setEditing(false);
  };

  const selectSession = (session: (typeof allSessions)[number]) => {
    setSelectedId(session.id);
    setCourseType(session.defaultType);
    setChapters(session.defaultChapters);
    setStudentsPresent("");
    setActualEnd(session.endTime);
    setRemarks("");
    setResource("");
    setAttendanceError(null);
    setEditing(false);
  };

  const startEdit = () => {
    if (!selected?.fiche) return;
    setEditing(true);
    setCourseType(selected.fiche.courseType);
    setChapters(selected.fiche.chapters);
    setStudentsPresent(String(selected.fiche.studentsPresent));
    setActualEnd(selected.fiche.actualEnd);
    setRemarks(selected.fiche.remarks);
    setResource(selected.fiche.resource);
    setAttendanceError(null);
  };

  const confirm = () => {
    if (!selected) return;
    const attendance = parseAttendance(studentsPresent, selected.groupSize);
    if (attendance === null) {
      setAttendanceError(`Indiquez un nombre entier compris entre 0 et ${selected.groupSize}.`);
      return;
    }
    submitFiche(selected.id, "Bureau de Classe", mandateInfo.name, {
      courseType,
      studentsPresent: attendance,
      studentsTotal: selected.groupSize,
      actualEnd,
      chapters,
      remarks,
      resource,
    });
    setEditing(false);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-medium text-ink">Confirmer la Séance</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => changeDay(-1)}
              disabled={dateIndex <= 0}
              aria-label="Jour précédent"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-ink-muted hover:bg-ink/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-40 text-center text-sm font-medium text-ink">
              {isToday ? "Aujourd'hui" : formatDayLabel(viewDate)}
            </span>
            <button
              type="button"
              onClick={() => changeDay(1)}
              disabled={dateIndex === -1 || dateIndex >= distinctDates.length - 1}
              aria-label="Jour suivant"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-ink-muted hover:bg-ink/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
            {!isToday && (
              <button
                type="button"
                onClick={() => {
                  setViewDate(TODAY_ISO);
                  setSelectedId(null);
                  setEditing(false);
                }}
                className="ml-1 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
              >
                Aujourd&apos;hui
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {daySessions.map((session) => {
            const done = session.ficheStatus === "effectuee";
            const active = session.id === selectedId;
            return (
              <button key={session.id} type="button" onClick={() => selectSession(session)} className="text-left">
                <Card
                  className={
                    active
                      ? "border-accent bg-accent text-white"
                      : done
                      ? "opacity-50"
                      : ""
                  }
                >
                  <p className={`text-xs font-medium ${active ? "text-white/70" : "text-ink-muted"}`}>
                    {isToday ? "Aujourd'hui" : formatDayLabel(session.date)}, {session.time}
                  </p>
                  <p className={`mt-1 text-lg font-semibold ${done && !active ? "text-ink line-through" : active ? "text-white" : "text-ink"}`}>
                    {session.title}
                  </p>
                  <p className={`text-sm ${active ? "text-white/70" : "text-ink-muted"}`}>
                    {session.group} - {session.room}
                  </p>
                </Card>
              </button>
            );
          })}
          {daySessions.length === 0 && (
            <p className="col-span-3 rounded-xl bg-paper p-6 text-center text-sm text-ink-muted">
              Aucune séance ce jour-là.
            </p>
          )}
        </div>

        {selected && selected.ficheStatus === "effectuee" && !editing ? (
          <Card className="flex flex-col gap-5 border-t-4 border-t-success">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                  <Check size={18} />
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    Fiche déjà soumise : {selected.title} ({selected.group})
                  </h2>
                  <p className="text-sm text-ink-muted">
                    Remplie par <strong>{selected.filledBy?.name}</strong>
                    {selected.filledBy?.role === "Enseignant" && " - à titre de remplacement (R3 bis)"} à{" "}
                    {selected.filledBy?.at}.
                  </p>
                </div>
              </div>
              {isToday && (
                <button
                  type="button"
                  onClick={startEdit}
                  className="flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                >
                  <Pencil size={12} /> Modifier
                </button>
              )}
            </div>
            {selected.fiche?.approval.status === "en-attente" ? (
              <Badge tone="warning">En attente de signature du professeur</Badge>
            ) : selected.fiche?.approval.status === "validee" ? (
              <Badge tone="success">
                Signée par {selected.fiche.approval.by} à {selected.fiche.approval.at}
              </Badge>
            ) : null}
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-paper p-4 text-sm">
              <div>
                <p className="text-xs text-ink-muted">Type de cours</p>
                <p className="font-medium text-ink">{selected.fiche?.courseType}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Étudiants présents</p>
                <p className="font-medium text-ink">
                  {selected.fiche?.studentsPresent}/{selected.fiche?.studentsTotal}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              {selected.fiche?.chapters.map((c) => {
                const doneCount = c.subsections.filter((s) => s.done).length;
                return (
                  <div key={c.title}>
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      {c.title}
                      <span className="text-xs font-normal text-ink-muted">
                        ({doneCount}/{c.subsections.length})
                      </span>
                    </p>
                    <div className="mt-1.5 flex flex-col gap-1 pl-1">
                      {c.subsections.map((s) => (
                        <div key={s.title} className="flex items-center gap-2 text-sm">
                          {s.done ? (
                            <Check size={13} className="text-success" />
                          ) : (
                            <Circle size={13} className="text-ink-muted" />
                          )}
                          <span className={s.done ? "text-ink" : "text-ink-muted"}>{s.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {selected.fiche?.resource ? (
              <p className="flex items-center gap-2 text-sm text-ink-muted">
                <Link2 size={14} /> Ressource : {selected.fiche.resource}
              </p>
            ) : null}
          </Card>
        ) : selected ? (
          <Card className="flex flex-col gap-6 border-t-4 border-t-ink">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                <PenLine size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Fiche de séance : {selected.title} ({selected.group})
                </h2>
                <p className="text-sm text-ink-muted">Veuillez remplir les détails de la séance effectuée.</p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Type de cours</p>
              <div className="flex overflow-hidden rounded-xl border border-border">
                {COURSE_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCourseType(type)}
                    className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                      courseType === type ? "bg-accent text-white" : "text-ink-muted hover:bg-ink/[0.04]"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Chapitres et sous-sections abordés
              </p>
              <div className="flex flex-col divide-y divide-line rounded-xl border border-border">
                {chapters.map((chapter, ci) => (
                  <div key={chapter.title} className="px-4 py-3">
                    <p className="text-sm font-medium text-ink">{chapter.title}</p>
                    {chapter.detail && <p className="text-xs text-ink-muted">{chapter.detail}</p>}
                    <div className="mt-2 flex flex-col gap-1.5 pl-1">
                      {chapter.subsections.map((sub, si) => (
                        <label key={sub.title} className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={sub.done}
                            onChange={() =>
                              setChapters((prev) =>
                                prev.map((c, idx) =>
                                  idx === ci
                                    ? {
                                        ...c,
                                        subsections: c.subsections.map((s, sidx) =>
                                          sidx === si ? { ...s, done: !s.done } : s
                                        ),
                                      }
                                    : c
                                )
                              )
                            }
                            className="h-4 w-4 accent-ink"
                          />
                          <span className="text-sm text-ink">{sub.title}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Étudiants présents
                </label>
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-paper px-3 py-2.5">
                  <Users size={14} className="text-ink-muted" />
                  <input
                    type="number"
                    min="0"
                    max={selected.groupSize}
                    value={studentsPresent}
                    onChange={(e) => {
                      setStudentsPresent(e.target.value);
                      setAttendanceError(null);
                    }}
                    placeholder="0"
                    className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
                  />
                  <span className="text-xs text-ink-muted">/ {selected.groupSize}</span>
                </div>
                {attendanceError ? <p className="mt-1 text-xs text-danger">{attendanceError}</p> : null}
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Heure de fin réelle
                </label>
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-paper px-3 py-2.5">
                  <Clock size={14} className="text-ink-muted" />
                  <input
                    value={actualEnd}
                    onChange={(e) => setActualEnd(e.target.value)}
                    className="w-full bg-transparent text-sm text-ink focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Remarques éventuelles
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Incidents, matériel manquant, observations..."
                className="mt-2 w-full rounded-xl border border-border bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Ressource pédagogique (titre ou lien, optionnel)
              </label>
              <input
                value={resource}
                onChange={(e) => setResource(e.target.value)}
                placeholder="Ex : Slides chapitre 1, lien Drive..."
                className="mt-2 w-full rounded-xl border border-border bg-paper p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div className="flex gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
                >
                  Annuler
                </button>
              )}
              <button
                type="button"
                onClick={confirm}
                className="flex w-fit items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
              >
                <Check size={16} /> {editing ? "Enregistrer les modifications" : "Confirmer la séance"}
              </button>
            </div>
          </Card>
        ) : null}
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            {isToday ? "Séances (aujourd'hui)" : `Séances - ${formatDayLabel(viewDate)}`}
          </p>
          <div className="flex flex-col gap-3">
            {daySessions.map((session) => {
              const done = session.ficheStatus === "effectuee";
              return (
                <div
                  key={session.id}
                  className={`flex gap-3 rounded-xl border-l-2 p-3 ${
                    session.id === selectedId
                      ? "border-accent bg-accent-soft/50"
                      : done
                      ? "border-line opacity-50"
                      : "border-line bg-paper"
                  }`}
                >
                  <div>
                    <p className="text-xs text-ink-muted">
                      {session.time} {done ? "(Fiche soumise)" : "(À confirmer)"}
                    </p>
                    <p className={`text-sm font-medium text-ink ${done ? "line-through" : ""}`}>{session.title}</p>
                    <p className="text-xs text-ink-muted">{session.room}</p>
                    {session.filledBy?.role === "Enseignant" && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-accent">
                        <UserCheck2 size={11} /> Remplie par l&apos;enseignant
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Scans récents</p>
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">L3 GL</span>
          </div>
          <div className="flex flex-col gap-3">
            {recentScans.map((scan) => (
              <div key={scan.name} className="flex items-center gap-3">
                <Avatar name={scan.name} size="sm" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink">{scan.name}</p>
                  <p className={`text-xs ${scan.ok ? "text-ink-muted" : "font-medium text-danger"}`}>{scan.detail}</p>
                </div>
                <StatusDot tone={scan.ok ? "success" : "danger"} />
              </div>
            ))}
          </div>
        </Card>
      </aside>
    </div>
  );
}
