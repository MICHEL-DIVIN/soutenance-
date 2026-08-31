"use client";

import { useState } from "react";
import { Fragment } from "react";
import { Plus, User, MapPin, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { timetableWeek, timetableSessions as initialSessions, rooms, type TimetableSession } from "@/lib/mock-data";

const COLOR_CLASSES: Record<TimetableSession["color"], string> = {
  accent: "border-accent/40 bg-accent-soft text-accent",
  violet: "border-violet-300 bg-violet-50 text-violet-700",
  success: "border-success/40 bg-success-soft text-success",
  warning: "border-warning/40 bg-warning-soft text-warning",
};

const COURSE_TYPES: TimetableSession["type"][] = ["CM", "TD", "TP"];
const COLORS: TimetableSession["color"][] = ["accent", "violet", "success", "warning"];

const emptyForm = {
  day: "0",
  slot: "0",
  type: COURSE_TYPES[0],
  title: "",
  teacher: "",
  room: rooms[0].name,
  effectif: "",
  color: COLORS[0] as TimetableSession["color"],
};

export default function EmploiDuTempsPage() {
  const [sessions, setSessions] = useState<TimetableSession[]>(initialSessions);
  const [modalOpen, setModalOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [conflictError, setConflictError] = useState<string | null>(null);

  const sessionAt = (day: number, slot: number) =>
    sessions.find((s) => s.day === day && s.slot === slot);

  const openForCell = (day: number, slot: number) => {
    setForm({ ...emptyForm, day: String(day), slot: String(slot) });
    setLocked(true);
    setConflictError(null);
    setModalOpen(true);
  };

  const openGeneral = () => {
    setForm({ ...emptyForm });
    setLocked(false);
    setConflictError(null);
    setModalOpen(true);
  };

  const submit = () => {
    const day = Number(form.day);
    const slot = Number(form.slot);
    if (!form.title || !form.teacher || !form.room) return;

    if (sessionAt(day, slot)) {
      setConflictError("Un créneau existe déjà pour ce jour et cette plage horaire.");
      return;
    }
    const teacherBusy = sessions.some((s) => s.slot === slot && s.teacher === form.teacher && s.day !== day);
    if (teacherBusy) {
      setConflictError(`${form.teacher} est déjà en cours sur cette plage horaire un autre jour de la semaine.`);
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

    setSessions((prev) => [
      ...prev,
      { day, slot, type: form.type, title: form.title, teacher: form.teacher, room: form.room, color: form.color },
    ]);
    setModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Card className="flex flex-col gap-0 px-5 py-3">
          <span className="text-sm font-semibold text-ink">{timetableWeek.label}</span>
        </Card>
        <div className="flex gap-1 rounded-full border border-border bg-surface p-1 text-sm">
          <span className="rounded-full px-4 py-2 text-ink-muted">Semaine Préc.</span>
          <span className="rounded-full bg-ink px-4 py-2 font-medium text-white">Aujourd&apos;hui</span>
          <span className="rounded-full px-4 py-2 text-ink-muted">Semaine Suiv.</span>
        </div>
        <select className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm text-ink">
          <option>Filière : Ingénierie Logicielle</option>
        </select>
        <select className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm text-ink">
          <option>Niveau : L3</option>
        </select>
        <button
          type="button"
          onClick={openGeneral}
          className="ml-auto flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
        >
          <Plus size={16} /> Nouveau Créneau
        </button>
      </div>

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
                const session = sessionAt(dayIndex, slotIndex);
                return (
                  <div
                    key={`${slot}-${dayIndex}`}
                    className="min-h-28 border-l border-t border-line p-2"
                  >
                    {session ? (
                      <div
                        className={`flex h-full flex-col gap-1 rounded-xl border p-3 ${COLOR_CLASSES[session.color]}`}
                      >
                        {session.conflict ? (
                          <span className="flex items-center gap-1 rounded-full bg-danger px-2 py-1 text-xs font-medium text-white">
                            <AlertTriangle size={12} /> Conflit Prof.
                          </span>
                        ) : (
                          <span className="w-fit rounded-md bg-white/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                            {session.type}
                          </span>
                        )}
                        <p className={`text-sm font-semibold ${session.conflict ? "opacity-50" : ""}`}>
                          {session.title}
                        </p>
                        <p className={`flex items-center gap-1 text-xs ${session.conflict ? "opacity-40" : "opacity-80"}`}>
                          <User size={11} /> {session.teacher}
                        </p>
                        <p className={`flex items-center gap-1 text-xs ${session.conflict ? "opacity-40" : "opacity-80"}`}>
                          <MapPin size={11} /> {session.room}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openForCell(dayIndex, slotIndex)}
                        className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-line text-ink-muted/50 hover:border-accent/40 hover:text-accent"
                      >
                        <Plus size={18} />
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
        title="Nouveau créneau"
        description="Créer un créneau horaire récurrent (UC1.9)."
      >
        <div className="grid grid-cols-2 gap-4">
          {!locked && (
            <>
              <FormField label="Jour">
                <select
                  value={form.day}
                  onChange={(e) => setForm({ ...form, day: e.target.value })}
                  className={inputClasses}
                >
                  {timetableWeek.days.map((d, i) => (
                    <option key={d.label} value={i}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Plage horaire">
                <select
                  value={form.slot}
                  onChange={(e) => setForm({ ...form, slot: e.target.value })}
                  className={inputClasses}
                >
                  {timetableWeek.slots.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
              </FormField>
            </>
          )}
          <FormField label="Type de cours">
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as TimetableSession["type"] })}
              className={inputClasses}
            >
              {COURSE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Couleur">
            <select
              value={form.color}
              onChange={(e) => setForm({ ...form, color: e.target.value as TimetableSession["color"] })}
              className={inputClasses}
            >
              {COLORS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Intitulé">
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={`${inputClasses} col-span-2`}
              placeholder="Ex : Réseaux Avancés"
            />
          </FormField>
          <FormField label="Enseignant">
            <input
              value={form.teacher}
              onChange={(e) => setForm({ ...form, teacher: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Salle">
            <select
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              className={inputClasses}
            >
              {rooms.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} ({r.capacity} places)
                </option>
              ))}
            </select>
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
          <ModalButton onClick={submit}>Créer le créneau</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
