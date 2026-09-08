"use client";

import { useMemo, useState } from "react";
import { Fragment } from "react";
import { Plus, User, MapPin, Pencil, Trash2, AlertTriangle, Building2, Users, Archive } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
  timetableWeek,
  timetableSessions as initialSessions,
  rooms,
  departmentClasses,
  parseNiveau,
  semesterLabel,
  NIVEAUX,
  academicYears,
  type TimetableSession,
  type Niveau,
} from "@/lib/mock-data";
import { useSharedEcuePrograms } from "@/lib/shared-ecue";
import { useSharedTeachers } from "@/lib/shared-teachers";

const REAL_DEPARTMENTS = ["Génie Logiciel", "Réseaux & Télécoms"];
const DEPARTMENTS = ["Tous", ...REAL_DEPARTMENTS];
const SEMESTERS = ["S1", "S2"] as const;
const COURSE_TYPES: TimetableSession["type"][] = ["CM", "TD", "TP"];
const COLOR_BY_TYPE: Record<TimetableSession["type"], TimetableSession["color"]> = {
  CM: "accent",
  TD: "violet",
  TP: "success",
};
const COLOR_CLASSES: Record<TimetableSession["color"], string> = {
  accent: "border-accent/40 bg-accent-soft text-accent",
  violet: "border-violet-300 bg-violet-50 text-violet-700",
  success: "border-success/40 bg-success-soft text-success",
};

const emptyForm = {
  day: "0",
  slot: "0",
  type: COURSE_TYPES[0],
  title: "",
  department: REAL_DEPARTMENTS[0],
  classe: departmentClasses[REAL_DEPARTMENTS[0]][0],
  teacher: "",
  room: rooms[0].name,
  effectif: "",
};

export default function EmploiDuTempsPage() {
  const { ecuePrograms } = useSharedEcuePrograms();
  const { teachers: teacherRoster } = useSharedTeachers();
  const [sessions, setSessions] = useState<TimetableSession[]>(initialSessions);
  const [semester, setSemester] = useState<(typeof SEMESTERS)[number]>("S1");
  const [department, setDepartment] = useState<(typeof DEPARTMENTS)[number]>("Tous");
  const [niveau, setNiveau] = useState<"Tous" | Niveau>("Tous");
  const [year, setYear] = useState<(typeof academicYears)[number]>(academicYears[0]);
  const isArchived = year !== academicYears[0];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TimetableSession | null>(null);

  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [roomFicheFor, setRoomFicheFor] = useState<(typeof rooms)[number] | null>(null);

  const totalWeeklySlots = timetableWeek.days.length * timetableWeek.slots.length;
  const roomSessions = (roomName: string) =>
    sessions
      .filter((s) => s.room === roomName && s.semester === semester && s.academicYear === year)
      .sort((a, b) => a.day - b.day || a.slot - b.slot);

  // Niveaux LMD réellement représentés parmi les classes de la filière visible
  // (extraits du référentiel de classes via parseNiveau, pas une liste figée).
  const niveauOptions = useMemo(() => {
    const pool = department === "Tous" ? Object.values(departmentClasses).flat() : departmentClasses[department];
    const present = new Set(pool.map(parseNiveau).filter((n): n is Niveau => !!n));
    return NIVEAUX.filter((n) => present.has(n));
  }, [department]);

  const visibleSessions = useMemo(
    () =>
      sessions.filter((s) => {
        if (s.semester !== semester || s.academicYear !== year) return false;
        const classTokens = s.classe.split(" + ");
        if (department !== "Tous") {
          const deptClasses = departmentClasses[department];
          if (!classTokens.some((c) => deptClasses.includes(c))) return false;
        }
        if (niveau !== "Tous" && !classTokens.some((c) => parseNiveau(c) === niveau)) return false;
        return true;
      }),
    [sessions, semester, department, niveau, year]
  );

  const sessionsAt = (day: number, slot: number) =>
    visibleSessions.filter((s) => s.day === day && s.slot === slot);

  const roster = teacherRoster.filter((t) => t.department === form.department);
  // Intitulé choisi dans le vrai catalogue ECUE (Programmes ECUE / Affectations)
  // plutôt que du texte libre — filtré sur la filière et le semestre affichés,
  // pour ne proposer que des ECUE qui existent réellement à ce moment-là.
  const ecueOptions = ecuePrograms.filter((e) => e.department === form.department && e.semester === semester);

  const resetForm = (overrides: Partial<typeof emptyForm> = {}) => {
    const dept = overrides.department ?? REAL_DEPARTMENTS[0];
    setForm({ ...emptyForm, department: dept, classe: departmentClasses[dept][0], teacher: "", ...overrides });
  };

  const openForCell = (day: number, slot: number) => {
    setEditingId(null);
    resetForm({ day: String(day), slot: String(slot) });
    setLocked(true);
    setConflictError(null);
    setModalOpen(true);
  };

  const openGeneral = () => {
    setEditingId(null);
    resetForm();
    setLocked(false);
    setConflictError(null);
    setModalOpen(true);
  };

  const openEdit = (session: TimetableSession) => {
    const dept =
      REAL_DEPARTMENTS.find((d) => departmentClasses[d].some((c) => session.classe.split(" + ").includes(c))) ??
      REAL_DEPARTMENTS[0];
    setEditingId(session.id);
    setForm({
      day: String(session.day),
      slot: String(session.slot),
      type: session.type,
      title: session.title,
      department: dept,
      classe: session.classe,
      teacher: session.teacher,
      room: session.room,
      effectif: "",
    });
    setLocked(false);
    setConflictError(null);
    setModalOpen(true);
  };

  const submit = () => {
    const day = Number(form.day);
    const slot = Number(form.slot);
    if (!form.title.trim() || !form.teacher || !form.room || !form.classe) {
      setConflictError("Titre et enseignant sont requis pour créer le créneau.");
      return;
    }

    const classTokens = form.classe.split(" + ");
    const others = sessions.filter(
      (s) => s.id !== editingId && s.semester === semester && s.academicYear === year && s.day === day && s.slot === slot
    );

    const roomTaken = others.find((s) => s.room === form.room);
    if (roomTaken) {
      setConflictError(`${form.room} est déjà occupée sur ce créneau par ${roomTaken.title}.`);
      return;
    }
    const teacherTaken = others.find((s) => s.teacher === form.teacher);
    if (teacherTaken) {
      setConflictError(`${form.teacher} donne déjà ${teacherTaken.title} sur ce créneau.`);
      return;
    }
    const classTaken = others.find((s) => s.classe.split(" + ").some((c) => classTokens.includes(c)));
    if (classTaken) {
      setConflictError(`${form.classe} a déjà cours (${classTaken.title}) sur ce créneau.`);
      return;
    }

    const room = rooms.find((r) => r.name === form.room);
    const effectif = Number(form.effectif);
    if (room && effectif > 0 && effectif > room.capacity) {
      setConflictError(
        `Capacité de ${room.name} dépassée : ${effectif} étudiants prévus pour ${room.capacity} places.`
      );
      return;
    }

    const nextSession: TimetableSession = {
      id: editingId ?? crypto.randomUUID(),
      day,
      slot,
      type: form.type,
      title: form.title.trim(),
      teacher: form.teacher,
      room: form.room,
      classe: form.classe,
      semester,
      academicYear: year,
      color: COLOR_BY_TYPE[form.type],
    };

    setSessions((prev) =>
      editingId ? prev.map((s) => (s.id === editingId ? nextSession : s)) : [...prev, nextSession]
    );
    setModalOpen(false);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Card className="flex flex-col gap-0 px-5 py-3">
          <span className="text-sm font-semibold text-ink">{timetableWeek.label}</span>
        </Card>
        <div className="flex gap-2">
          {academicYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setYear(y)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                year === y ? "bg-accent text-white" : "border border-border text-ink-muted hover:bg-ink/[0.04]"
              }`}
            >
              {y !== academicYears[0] && <Archive size={12} />}
              {y}
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-full border border-border bg-surface p-1 text-sm">
          {SEMESTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSemester(s)}
              className={`rounded-full px-4 py-2 font-medium transition-colors ${
                semester === s ? "bg-accent text-white" : "text-ink-muted hover:bg-ink/[0.04]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <Select
          variant="pill"
          value={department}
          onChange={(v) => {
            setDepartment(v);
            setNiveau("Tous");
          }}
          options={DEPARTMENTS.map((d) => ({ value: d, label: d === "Tous" ? "Filière : Toutes" : `Filière : ${d}` }))}
        />
        <Select
          variant="pill"
          value={niveau}
          onChange={(v) => setNiveau(v as "Tous" | Niveau)}
          options={[
            { value: "Tous", label: "Niveau : Tous" },
            ...niveauOptions.map((n) => ({ value: n, label: `Niveau : ${n}` })),
          ]}
        />
        <button
          type="button"
          onClick={() => setRoomsModalOpen(true)}
          className="ml-auto flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
        >
          <Building2 size={16} /> Salles
        </button>
        {!isArchived && (
          <button
            type="button"
            onClick={openGeneral}
            className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            <Plus size={16} /> Nouveau Créneau
          </button>
        )}
      </div>

      {isArchived && (
        <Card className="flex items-center gap-3 border-warning/30 bg-warning-soft/40">
          <Archive size={16} className="text-warning" />
          <p className="text-sm text-ink">
            Année <span className="font-semibold">{year}</span> archivée — lecture seule. Les créneaux sont
            figés à la clôture de l&apos;année.
          </p>
        </Card>
      )}

      <Card className="scrollbar-hidden overflow-x-auto p-0">
        <div className="grid min-w-[900px] grid-cols-[100px_repeat(5,1fr)]">
          <div />
          {timetableWeek.days.map((day, i) => (
            <div
              key={day.label}
              className={`border-b border-l border-line px-3 py-3 text-center ${
                i === 2 ? "bg-paper" : ""
              }`}
            >
              <p className="text-sm font-semibold text-ink">{day.label}</p>
              <p className="text-xs text-ink-muted">{day.date}</p>
            </div>
          ))}

          {timetableWeek.slots.map((slot, slotIndex) => (
            <Fragment key={slot}>
              {slotIndex === 2 && (
                <div className="col-span-6 border-t border-line bg-paper px-3 py-3 text-center text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Pause Déjeuner
                </div>
              )}
              <div
                key={`label-${slot}`}
                className="flex items-start border-t border-line px-3 py-4 text-xs text-ink-muted"
              >
                {slot}
              </div>
              {timetableWeek.days.map((_, dayIndex) => {
                const cellSessions = sessionsAt(dayIndex, slotIndex);
                return (
                  <div
                    key={`${slot}-${dayIndex}`}
                    className="flex min-h-28 flex-col gap-1.5 border-l border-t border-line p-2"
                  >
                    {cellSessions.map((session) => (
                      <div
                        key={session.id}
                        role={isArchived ? undefined : "button"}
                        tabIndex={isArchived ? undefined : 0}
                        onClick={() => !isArchived && openEdit(session)}
                        onKeyDown={(e) => !isArchived && e.key === "Enter" && openEdit(session)}
                        className={`group flex flex-1 flex-col gap-1 rounded-xl border p-3 text-left ${
                          isArchived ? "" : "cursor-pointer"
                        } ${COLOR_CLASSES[session.color]}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="w-fit rounded-md bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                            {session.type}
                          </span>
                          {!isArchived && (
                            <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(session);
                                }}
                                aria-label="Modifier"
                                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/70 hover:bg-white"
                              >
                                <Pencil size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTarget(session);
                                }}
                                aria-label="Supprimer"
                                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/70 hover:bg-white"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="text-sm font-semibold">{session.title}</p>
                        <p className="flex items-center gap-1 text-xs opacity-80">
                          <User size={11} /> {session.teacher}
                        </p>
                        <p className="flex items-center gap-1 text-xs opacity-80">
                          <MapPin size={11} /> {session.room}
                        </p>
                        <p className="text-xs font-medium opacity-70">
                          {session.classe} · {semesterLabel(session.classe.split(" + ")[0], session.semester)}
                        </p>
                      </div>
                    ))}
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() => openForCell(dayIndex, slotIndex)}
                        className="flex min-h-10 flex-1 items-center justify-center rounded-xl border border-dashed border-line text-ink-muted/50 hover:border-accent/40 hover:text-accent"
                      >
                        <Plus size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Modifier le créneau" : "Nouveau créneau"}
        description={`${semester} — créneau horaire récurrent (UC1.9).`}
      >
        <div className="grid grid-cols-2 gap-4">
          {!locked && (
            <>
              <FormField label="Jour">
                <Select
                  value={String(form.day)}
                  onChange={(v) => setForm({ ...form, day: v })}
                  options={timetableWeek.days.map((d, i) => ({ value: String(i), label: d.label }))}
                />
              </FormField>
              <FormField label="Plage horaire">
                <Select
                  value={String(form.slot)}
                  onChange={(v) => setForm({ ...form, slot: v })}
                  options={timetableWeek.slots.map((s, i) => ({ value: String(i), label: s }))}
                />
              </FormField>
            </>
          )}
          <FormField label="Type de cours">
            <Select
              value={form.type}
              onChange={(v) => setForm({ ...form, type: v as TimetableSession["type"] })}
              options={COURSE_TYPES.map((t) => ({ value: t, label: t }))}
            />
          </FormField>
          <FormField label="Filière">
            <Select
              value={form.department}
              onChange={(v) => {
                setForm({ ...form, department: v, classe: departmentClasses[v][0], teacher: "", title: "" });
              }}
              options={REAL_DEPARTMENTS.map((d) => ({ value: d, label: d }))}
            />
          </FormField>
          <FormField label="Intitulé (ECUE)">
            <div className="col-span-2">
              <Select
                value={form.title}
                onChange={(v) => setForm({ ...form, title: v })}
                placeholder={ecueOptions.length ? "Sélectionner un ECUE..." : "Aucun ECUE pour cette filière/semestre"}
                disabled={ecueOptions.length === 0}
                options={ecueOptions.map((e) => ({ value: e.name, label: `${e.name} (${e.code})` }))}
              />
            </div>
          </FormField>
          <FormField label="Classe">
            <Select
              value={form.classe}
              onChange={(v) => setForm({ ...form, classe: v })}
              options={[
                ...(!departmentClasses[form.department].includes(form.classe) &&
                form.classe !== departmentClasses[form.department].join(" + ")
                  ? [{ value: form.classe, label: `${form.classe} (mutualisé)` }]
                  : []),
                ...departmentClasses[form.department].map((c) => ({ value: c, label: c })),
                {
                  value: departmentClasses[form.department].join(" + "),
                  label: "Toutes (CM mutualisé)",
                },
              ]}
            />
          </FormField>
          <FormField label="Enseignant">
            <Select
              value={form.teacher}
              onChange={(v) => setForm({ ...form, teacher: v })}
              placeholder="Sélectionner..."
              options={roster.map((t) => ({ value: t.name, label: `${t.name} (${t.statut})` }))}
            />
          </FormField>
          <FormField label="Salle">
            <Select
              value={form.room}
              onChange={(v) => setForm({ ...form, room: v })}
              options={rooms.map((r) => ({ value: r.name, label: `${r.name} (${r.capacity} places)` }))}
            />
          </FormField>
          <FormField label="Effectif prévu">
            <input
              type="number"
              value={form.effectif}
              onChange={(e) => setForm({ ...form, effectif: e.target.value })}
              placeholder="Ex : 35"
              className={inputClasses}
            />
          </FormField>
        </div>

        {conflictError && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            <AlertTriangle size={14} /> {conflictError}
          </p>
        )}

        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setModalOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submit}>{editingId ? "Enregistrer" : "Créer le créneau"}</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer ce créneau ?"
        description={deleteTarget ? `${deleteTarget.title} · ${deleteTarget.teacher}` : undefined}
      >
        <p className="text-sm text-ink-muted">
          Cette action retire définitivement le créneau de l&apos;emploi du temps de {semester}.
        </p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeleteTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDelete}>
            Supprimer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={roomsModalOpen}
        onClose={() => setRoomsModalOpen(false)}
        title="Salles"
        description={`Occupation hebdomadaire — ${semester}`}
      >
        <div className="flex flex-col divide-y divide-line">
          {rooms.map((room) => {
            const occupied = roomSessions(room.name).length;
            return (
              <div key={room.name} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{room.name}</p>
                  <p className="flex items-center gap-1 text-xs text-ink-muted">
                    <Users size={11} /> {room.capacity} places
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ink-muted">
                    {occupied} / {totalWeeklySlots} créneaux
                  </span>
                  <button
                    type="button"
                    onClick={() => setRoomFicheFor(room)}
                    className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                  >
                    Fiche
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setRoomsModalOpen(false)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={roomFicheFor !== null}
        onClose={() => setRoomFicheFor(null)}
        title={roomFicheFor ? `Fiche ${roomFicheFor.name}` : "Fiche salle"}
        description={roomFicheFor ? `${roomFicheFor.capacity} places — ${semester}` : undefined}
      >
        {roomFicheFor && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-paper p-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-ink-muted">Capacité</p>
                <p className="font-display text-lg font-medium text-ink">{roomFicheFor.capacity} places</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-ink-muted">Taux d&apos;occupation</p>
                <p className="font-display text-lg font-medium text-ink">
                  {Math.round((roomSessions(roomFicheFor.name).length / totalWeeklySlots) * 100)}%
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Créneaux programmés
              </p>
              <div className="flex flex-col divide-y divide-line">
                {roomSessions(roomFicheFor.name).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium text-ink">{s.title}</p>
                      <p className="text-xs text-ink-muted">
                        {timetableWeek.days[s.day].label} · {timetableWeek.slots[s.slot]} · {s.classe} ·{" "}
                        {semesterLabel(s.classe.split(" + ")[0], s.semester)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase ${COLOR_CLASSES[s.color]}`}>
                        {s.type}
                      </span>
                      <p className="mt-1 flex items-center gap-1 text-xs text-ink-muted">
                        <User size={11} /> {s.teacher}
                      </p>
                    </div>
                  </div>
                ))}
                {roomSessions(roomFicheFor.name).length === 0 && (
                  <p className="py-4 text-center text-sm text-ink-muted">
                    Aucun créneau programmé dans cette salle pour {semester}.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setRoomFicheFor(null)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
