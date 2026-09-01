"use client";

import { useState } from "react";
import { Filter, Download, Users, MapPin, ChevronRight, Check, Circle, AlertTriangle, PenLine, Link2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { parseAttendance, useSharedSessions, type FicheChapter } from "@/lib/shared-sessions";
import { ENSEIGNANT_USER } from "@/lib/nav-config";
import { institutEvents, teacherActivity } from "@/lib/mock-data";

const FILTERS = ["Toutes", "À venir", "En attente", "Validées"] as const;
const COURSE_TYPES = ["CM", "TD", "TP", "TPE"] as const;

export default function MesSeancesPage() {
  const { sessions, submitFiche, approveFiche } = useSharedSessions();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("Toutes");
  const firstOpenId = sessions.find((s) => s.ficheStatus === "non-effectuee")?.id ?? null;
  const initialSession = sessions.find((s) => s.id === firstOpenId) ?? sessions[0];
  const [selectedId, setSelectedId] = useState<string | null>(initialSession?.id ?? null);
  const [substituting, setSubstituting] = useState(false);
  const selected = sessions.find((s) => s.id === selectedId) ?? initialSession;

  const [courseType, setCourseType] = useState<(typeof COURSE_TYPES)[number]>(initialSession?.defaultType ?? "TP");
  const [chapters, setChapters] = useState<FicheChapter[]>(initialSession?.defaultChapters ?? []);
  const [studentsPresent, setStudentsPresent] = useState("");
  const [actualEnd, setActualEnd] = useState(initialSession?.endTime ?? "");
  const [resource, setResource] = useState("");
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const selectSession = (session: (typeof sessions)[number]) => {
    setSelectedId(session.id);
    setCourseType(session.defaultType);
    setChapters(session.defaultChapters);
    setStudentsPresent("");
    setActualEnd(session.endTime);
    setResource("");
    setSubstituting(false);
    setAttendanceError(null);
  };

  const status = (s: (typeof sessions)[number]): "validee" | "en-attente" | "a-venir" => {
    if (s.fiche?.approval.status === "validee") return "validee";
    if (s.fiche?.approval.status === "en-attente") return "en-attente";
    if (s.id === firstOpenId) return "en-attente";
    return "a-venir";
  };

  const STATUS_TONE = { validee: "success", "en-attente": "warning", "a-venir": "neutral" } as const;
  const STATUS_LABEL = { validee: "Validée", "en-attente": "En attente", "a-venir": "À venir" };

  const matches = (s: (typeof sessions)[number]) => {
    const st = status(s);
    if (filter === "Toutes") return true;
    if (filter === "À venir") return st === "a-venir";
    if (filter === "En attente") return st === "en-attente";
    return st === "validee";
  };

  const confirmAsSubstitute = () => {
    if (!selected) return;
    const attendance = parseAttendance(studentsPresent, 35);
    if (attendance === null) {
      setAttendanceError("Indiquez un nombre entier compris entre 0 et 35.");
      return;
    }
    submitFiche(selected.id, "Enseignant", ENSEIGNANT_USER.name, {
      courseType,
      studentsPresent: attendance,
      studentsTotal: 35,
      actualEnd,
      chapters,
      remarks: "",
      resource,
    });
    setSubstituting(false);
  };

  return (
    <div className="flex flex-col gap-6 2xl:flex-row 2xl:items-start">
      <div className="flex flex-1 flex-col gap-6 xl:flex-row xl:items-start">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent">
            Aujourd&apos;hui
          </span>
          <div className="flex gap-2">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  filter === f ? "bg-accent text-white" : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              <Filter size={14} /> Filtres
            </button>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              <Download size={14} /> Exporter
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {sessions.map((session) => {
            if (!matches(session)) return null;
            const active = session.id === selectedId;
            const st = status(session);
            return (
              <button key={session.id} type="button" onClick={() => selectSession(session)} className="text-left">
                <Card
                  className={`flex items-center gap-4 border-l-4 ${
                    active ? "border-l-ink ring-1 ring-ink/20" : "border-l-accent/40"
                  }`}
                >
                  <div className="flex w-20 shrink-0 flex-col items-center rounded-xl bg-paper py-2 text-sm font-semibold text-ink">
                    {session.time}
                    <span className="text-xs font-normal text-ink-muted">{session.endTime}</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-ink">
                      {session.title} ({session.defaultType})
                    </p>
                    <p className="mt-1 flex items-center gap-3 text-xs text-ink-muted">
                      <span className="flex items-center gap-1">
                        <Users size={12} /> {session.group}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin size={12} /> {session.room}
                      </span>
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>
                  <ChevronRight size={16} className="text-ink-muted" />
                </Card>
              </button>
            );
          })}
        </div>
      </div>

      <Card className="flex w-full flex-col gap-5 xl:w-96 xl:shrink-0">
        {!selected ? null : selected.ficheStatus === "effectuee" ? (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Fiche de cours</p>
              <h2 className="text-lg font-semibold text-ink">{selected.title}</h2>
              <p className="text-sm text-ink-muted">
                {selected.group} · {selected.room}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
              <Check size={16} />
              Fiche soumise par <strong>{selected.filledBy?.name}</strong> ({selected.filledBy?.role}) à{" "}
              {selected.filledBy?.at}
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-paper p-4 text-sm">
              <div>
                <p className="text-xs text-ink-muted">Type de séance</p>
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
            {selected.fiche?.approval.status === "en-attente" ? (
              <div className="flex flex-col gap-3 rounded-xl bg-warning-soft p-4 text-sm text-warning">
                <p>Cette fiche a été remplie par le Bureau de Classe et attend votre validation.</p>
                <button
                  type="button"
                  onClick={() => approveFiche(selected.id, ENSEIGNANT_USER.name)}
                  className="flex w-fit items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90"
                >
                  <PenLine size={14} /> Valider et signer
                </button>
              </div>
            ) : selected.fiche?.approval.status === "validee" ? (
              <Badge tone="success">
                Signée par {selected.fiche.approval.by} à {selected.fiche.approval.at}
                {selected.fiche.approval.by === ENSEIGNANT_USER.name &&
                  selected.filledBy?.role === "Enseignant" &&
                  " (signature automatique — remplacement)"}
              </Badge>
            ) : null}
          </>
        ) : selected.id === firstOpenId ? (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Fiche de cours</p>
              <h2 className="text-lg font-semibold text-ink">{selected.title}</h2>
              <p className="text-sm text-ink-muted">
                {selected.group} · {selected.room}
              </p>
            </div>

            {!substituting ? (
              <div className="flex flex-col gap-3 rounded-xl bg-warning-soft p-4 text-sm text-warning">
                <p className="flex items-center gap-2 font-medium">
                  <AlertTriangle size={16} /> Aucune fiche soumise par le Bureau de Classe.
                </p>
                <p className="text-warning/90">
                  Si aucun membre du bureau n&apos;est disponible, vous pouvez remplir la fiche à sa place (R3 bis).
                </p>
                <button
                  type="button"
                    onClick={() => setSubstituting(true)}
                  className="flex w-fit items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90"
                >
                  <PenLine size={14} /> Remplir la fiche en remplacement
                </button>
              </div>
            ) : (
              <>
                <div>
                  <p className="mb-2 text-xs text-ink-muted">Type de séance</p>
                  <div className="flex overflow-hidden rounded-xl border border-border">
                    {COURSE_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setCourseType(type)}
                        className={`flex-1 py-2 text-sm font-medium transition-colors ${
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
                  <div className="flex flex-col gap-2">
                    {chapters.map((chapter, ci) => (
                      <div key={chapter.title} className="rounded-xl border border-border p-3">
                        <p className="text-sm font-medium text-ink">{chapter.title}</p>
                        {chapter.detail && <p className="text-xs text-ink-muted">{chapter.detail}</p>}
                        <div className="mt-2 flex flex-col gap-1.5">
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
                    <p className="text-xs text-ink-muted">Étudiants présents</p>
                    <div className="mt-1 flex items-center gap-1.5 rounded-lg bg-paper px-3 py-2 text-sm text-ink">
                      <Users size={14} />
                      <input
                        type="number"
                        min="0"
                        max="35"
                        value={studentsPresent}
                        onChange={(e) => {
                          setStudentsPresent(e.target.value);
                          setAttendanceError(null);
                        }}
                        placeholder="0"
                        className="w-full bg-transparent focus:outline-none"
                      />
                    </div>
                    {attendanceError ? <p className="mt-1 text-xs text-danger">{attendanceError}</p> : null}
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Heure de fin réelle</p>
                    <input
                      value={actualEnd}
                      onChange={(e) => setActualEnd(e.target.value)}
                      className="mt-1 w-full rounded-lg bg-paper px-3 py-2 text-sm text-ink focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-xs text-ink-muted">Ressource pédagogique (optionnel)</p>
                  <input
                    value={resource}
                    onChange={(e) => setResource(e.target.value)}
                    placeholder="Ex : Slides chapitre 1, lien Drive..."
                    className="mt-1 w-full rounded-lg bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
                  />
                </div>

                <div className="mt-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSubstituting(false)}
                    className="rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={confirmAsSubstitute}
                    className="flex-1 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                  >
                    Valider la séance
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Fiche de cours</p>
              <h2 className="text-lg font-semibold text-ink">{selected.title}</h2>
              <p className="text-sm text-ink-muted">
                {selected.group} · {selected.room}
              </p>
            </div>
            <p className="rounded-xl bg-paper p-4 text-sm text-ink-muted">
              La séance n&apos;a pas encore eu lieu — la fiche ne peut pas encore être remplie.
            </p>
          </>
        )}
      </Card>
      </div>

      <aside className="flex w-full flex-col gap-6 2xl:w-72 2xl:shrink-0">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Événements Institut</p>
          <div className="flex flex-col gap-3">
            {institutEvents.map((event) => (
              <div key={event.title} className="flex gap-3">
                <div className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-paper py-1.5 text-ink">
                  <span className="text-sm font-semibold">{event.day}</span>
                  <span className="text-[10px] uppercase text-ink-muted">{event.month}</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{event.title}</p>
                  <p className={`text-xs ${event.urgent ? "font-medium text-danger" : "text-ink-muted"}`}>
                    {event.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Activité récente</p>
          <ul className="flex flex-col gap-4">
            {teacherActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <StatusDot tone="accent" />
                <div>
                  <p className="text-sm text-ink">{activity.text}</p>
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
