"use client";

import { useMemo, useState } from "react";
import { Download, Plus, ChevronLeft, ChevronRight, GraduationCap, CalendarOff, SlidersHorizontal, Flag, Plane, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { MiniMonthGrid } from "@/components/ui/MiniMonthGrid";
import { ToneBadge, TONE_COLORS } from "@/components/ui/ToneBadge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import {
  academicYear as initialAcademicYear,
  calendarEvents as initialCalendarEvents,
  upcomingMilestones,
  type CalendarEvent,
} from "@/lib/mock-data";
import {
  addMonths,
  addWeeks,
  addYears,
  formatDateFR,
  formatMonthYear,
  formatWeekRange,
  getMonthMatrix,
  getWeekDays,
  isSameDay,
  toISODate,
  WEEKDAY_LABELS_FULL,
} from "@/lib/calendar";

const EVENT_TYPE_LABELS: Record<CalendarEvent["type"], string> = {
  ferie: "Jour Férié National",
  evenement: "Événement Interne",
};
const EVENT_TONE: Record<CalendarEvent["type"], BadgeTone> = { ferie: "danger", evenement: "accent" };
const VIEW_MODES = ["mois", "semaine", "annee"] as const;
type ViewMode = (typeof VIEW_MODES)[number];
const VIEW_LABELS: Record<ViewMode, string> = { mois: "Mois", semaine: "Semaine", annee: "Année" };

type SemesterRange = { start: string; end: string };

/** Le statut d'un jour vis-à-vis du découpage semestriel — dérivé des vraies
 * bornes de dates (comparaison de chaînes ISO, valide car YYYY-MM-DD trie
 * chronologiquement), jamais d'un statut figé à la main. */
function semesterStatus(
  date: Date,
  year: { semester1: SemesterRange; semester2: SemesterRange }
): { label: string; tone: BadgeTone } {
  const iso = toISODate(date);
  if (iso >= year.semester1.start && iso <= year.semester1.end) return { label: "Semestre 1", tone: "accent" };
  if (iso >= year.semester2.start && iso <= year.semester2.end) return { label: "Semestre 2", tone: "info" };
  return { label: "Hors semestre", tone: "neutral" };
}

function statusBadgeLabel(status: ReturnType<typeof semesterStatus>): string {
  return status.label === "Hors semestre" ? status.label : `${status.label} en cours`;
}

const emptyHoliday = { date: "", type: "ferie" as CalendarEvent["type"], suspend: true };
const emptyEventForm = { date: "", label: "", type: "evenement" as CalendarEvent["type"] };

export default function CalendrierAcademiquePage() {
  const [academicYear, setAcademicYear] = useState(initialAcademicYear);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(initialCalendarEvents);

  const [cursor, setCursor] = useState(() => new Date(2024, 10, 1));
  const [viewMode, setViewMode] = useState<ViewMode>("mois");
  const today = useMemo(() => new Date(), []);

  const [holiday, setHoliday] = useState(emptyHoliday);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);
  const [eventErrors, setEventErrors] = useState<{ date?: boolean; label?: boolean }>({});
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [semesterForm, setSemesterForm] = useState({
    semester1: academicYear.semester1,
    semester2: academicYear.semester2,
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of calendarEvents) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [calendarEvents]);

  const holidaysCount = useMemo(() => calendarEvents.filter((e) => e.type === "ferie").length, [calendarEvents]);
  const lastFerie = useMemo(
    () => [...calendarEvents].reverse().find((e) => e.type === "ferie"),
    [calendarEvents]
  );

  const currentStatus = semesterStatus(today, academicYear);
  const viewedStatus = semesterStatus(cursor, academicYear);

  const monthCells = useMemo(() => getMonthMatrix(cursor), [cursor]);
  const weekDays = useMemo(() => getWeekDays(cursor), [cursor]);

  const goPrev = () =>
    setCursor((c) => (viewMode === "semaine" ? addWeeks(c, -1) : viewMode === "annee" ? addYears(c, -1) : addMonths(c, -1)));
  const goNext = () =>
    setCursor((c) => (viewMode === "semaine" ? addWeeks(c, 1) : viewMode === "annee" ? addYears(c, 1) : addMonths(c, 1)));
  const goToday = () => setCursor(new Date());

  const openEventModal = () => {
    setEditingEventId(null);
    setEventForm({ ...emptyEventForm, date: toISODate(viewMode === "annee" ? today : cursor) });
    setEventErrors({});
    setEventModalOpen(true);
  };

  const openEditEvent = (event: CalendarEvent) => {
    setEditingEventId(event.id);
    setEventForm({ date: event.date, label: event.label, type: event.type });
    setEventErrors({});
    setEventModalOpen(true);
  };

  const applyHoliday = () => {
    if (!holiday.date) return;
    setCalendarEvents((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        date: holiday.date,
        label: holiday.type === "ferie" ? "Férié" : "Événement",
        type: holiday.type,
      },
    ]);
    setHoliday(emptyHoliday);
  };

  const submitEvent = () => {
    const nextErrors = { date: !eventForm.date, label: !eventForm.label.trim() };
    setEventErrors(nextErrors);
    if (nextErrors.date || nextErrors.label) return;
    setCalendarEvents((prev) =>
      editingEventId
        ? prev.map((e) =>
            e.id === editingEventId ? { ...e, date: eventForm.date, label: eventForm.label.trim(), type: eventForm.type } : e
          )
        : [...prev, { id: crypto.randomUUID(), date: eventForm.date, label: eventForm.label.trim(), type: eventForm.type }]
    );
    setEventModalOpen(false);
  };

  const confirmDeleteEvent = () => {
    if (!deleteTarget) return;
    setCalendarEvents((prev) => prev.filter((e) => e.id !== deleteTarget.id));
    setDeleteTarget(null);
    setEventModalOpen(false);
  };

  const submitSemesters = () => {
    setAcademicYear((prev) => ({ ...prev, semester1: semesterForm.semester1, semester2: semesterForm.semester2 }));
    setSemesterModalOpen(false);
  };

  const headerLabel =
    viewMode === "mois" ? formatMonthYear(cursor) : viewMode === "semaine" ? formatWeekRange(cursor) : String(cursor.getFullYear());

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-medium text-ink">Calendrier Académique</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Gérez l&apos;année scolaire, les semestres et les jours fériés.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              <Download size={16} /> Exporter PDF
            </button>
            <button
              type="button"
              onClick={openEventModal}
              className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
            >
              <Plus size={16} /> Nouvel Événement
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Année en cours
              </span>
              <ToneBadge icon={GraduationCap} tone="blue" size={16} />
            </div>
            <p className="font-display text-2xl font-medium text-ink">{academicYear.current}</p>
            <Badge tone={currentStatus.tone}>{statusBadgeLabel(currentStatus)}</Badge>
          </Card>
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Jours fériés (année)
              </span>
              <ToneBadge icon={CalendarOff} tone="orange" size={16} />
            </div>
            <p className="font-display text-2xl font-medium text-ink">{holidaysCount}</p>
            <p className="text-sm text-ink-muted">
              Dernier ajouté : {lastFerie ? lastFerie.label : "—"}
            </p>
          </Card>
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Configuration semestres
              </span>
              <button
                type="button"
                onClick={() => {
                  setSemesterForm({ semester1: academicYear.semester1, semester2: academicYear.semester2 });
                  setSemesterModalOpen(true);
                }}
                className="text-ink-muted hover:text-ink"
                aria-label="Modifier les semestres"
              >
                <SlidersHorizontal size={18} />
              </button>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink">Semestre 1</span>
              <span className="rounded-lg bg-paper px-2 py-1 text-xs text-ink-muted">
                {formatDateFR(academicYear.semester1.start)} → {formatDateFR(academicYear.semester1.end)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink">Semestre 2</span>
              <span className="rounded-lg bg-paper px-2 py-1 text-xs text-ink-muted">
                {formatDateFR(academicYear.semester2.start)} → {formatDateFR(academicYear.semester2.end)}
              </span>
            </div>
          </Card>
        </div>

        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Période précédente"
                className="rounded-full p-1 text-ink-muted hover:bg-paper hover:text-ink"
              >
                <ChevronLeft size={18} />
              </button>
              <p className="min-w-[9rem] text-lg font-semibold text-ink">{headerLabel}</p>
              <button
                type="button"
                onClick={goNext}
                aria-label="Période suivante"
                className="rounded-full p-1 text-ink-muted hover:bg-paper hover:text-ink"
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
              >
                Aujourd&apos;hui
              </button>
              {viewMode !== "annee" && <Badge tone={viewedStatus.tone}>{viewedStatus.label}</Badge>}
            </div>
            <div className="flex gap-1 rounded-full border border-border p-1 text-xs">
              {VIEW_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`rounded-full px-3 py-1.5 font-medium transition-colors ${
                    viewMode === mode ? "bg-accent text-white" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {VIEW_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>

          {viewMode === "mois" && (
            <div className="mt-6 grid grid-cols-7 border-t border-l border-line">
              {WEEKDAY_LABELS_FULL.map((wd) => (
                <div
                  key={wd}
                  className="border-b border-r border-line bg-paper py-2 text-center text-xs font-semibold text-ink-muted"
                >
                  {wd}
                </div>
              ))}
              {monthCells.map((cell) => {
                const iso = toISODate(cell.date);
                const dayEvents = eventsByDate.get(iso) ?? [];
                const isToday = isSameDay(cell.date, today);
                return (
                  <div
                    key={iso}
                    className={`min-h-24 border-b border-r border-line p-2 ${!cell.inMonth ? "bg-paper/60" : ""}`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-sm ${
                        !cell.inMonth
                          ? "text-ink-muted"
                          : isToday
                            ? "bg-accent font-semibold text-white"
                            : dayEvents.length
                              ? "font-semibold text-danger"
                              : "text-ink"
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    <div className="mt-1 flex flex-col gap-1">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <button key={ev.id} type="button" onClick={() => openEditEvent(ev)} className="w-fit text-left">
                          <Badge tone={EVENT_TONE[ev.type]}>{ev.label}</Badge>
                        </button>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="text-[11px] text-ink-muted">+{dayEvents.length - 2} autre(s)</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === "semaine" && (
            <div className="mt-6 grid grid-cols-1 divide-y divide-line border-t border-line sm:grid-cols-7 sm:divide-x sm:divide-y-0">
              {weekDays.map((date, i) => {
                const iso = toISODate(date);
                const dayEvents = eventsByDate.get(iso) ?? [];
                const isToday = isSameDay(date, today);
                return (
                  <div key={iso} className="flex min-h-[120px] flex-col gap-2 p-3 sm:min-h-[280px]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        {WEEKDAY_LABELS_FULL[i]}
                      </span>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                          isToday ? "bg-accent font-semibold text-white" : "text-ink"
                        }`}
                      >
                        {date.getDate()}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {dayEvents.map((ev) => (
                        <button key={ev.id} type="button" onClick={() => openEditEvent(ev)} className="w-fit text-left">
                          <Badge tone={EVENT_TONE[ev.type]}>{ev.label}</Badge>
                        </button>
                      ))}
                      {dayEvents.length === 0 && <span className="text-xs text-ink-muted/50">—</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === "annee" && (
            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, m) => new Date(cursor.getFullYear(), m, 1)).map((monthDate) => (
                <button
                  key={monthDate.getMonth()}
                  type="button"
                  onClick={() => {
                    setCursor(monthDate);
                    setViewMode("mois");
                  }}
                  className="rounded-2xl border border-line p-3 text-left transition-colors hover:border-accent/40 hover:bg-accent-soft/40"
                >
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink">
                    {monthDate.toLocaleDateString("fr-FR", { month: "long" })}
                  </p>
                  <MiniMonthGrid month={monthDate} eventDates={new Set(eventsByDate.keys())} />
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-6 lg:w-80">
        <Card>
          <p className="text-base font-semibold text-ink">Gestion des Fériés</p>
          <p className="mt-1 text-sm text-ink-muted">
            Déclarez rapidement une journée chômée ou un événement bloquant.
          </p>

          <div className="mt-5 flex flex-col gap-4">
            <div>
              <label className="text-xs text-ink-muted">Sélectionner une date</label>
              <input
                type="date"
                value={holiday.date}
                onChange={(e) => setHoliday({ ...holiday, date: e.target.value })}
                className={`mt-1 ${inputClasses}`}
              />
            </div>
            <div>
              <label className="text-xs text-ink-muted">Type d&apos;événement</label>
              <select
                value={holiday.type}
                onChange={(e) => setHoliday({ ...holiday, type: e.target.value as CalendarEvent["type"] })}
                className={`mt-1 ${inputClasses}`}
              >
                {(Object.keys(EVENT_TYPE_LABELS) as CalendarEvent["type"][]).map((t) => (
                  <option key={t} value={t}>
                    {EVENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-ink">Suspendre les cours ?</span>
              <button
                type="button"
                onClick={() => setHoliday({ ...holiday, suspend: !holiday.suspend })}
                className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                  holiday.suspend ? "bg-accent" : "bg-border"
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white transition-all ${holiday.suspend ? "ml-auto" : ""}`}
                />
              </button>
            </div>
            <button
              type="button"
              onClick={applyHoliday}
              disabled={!holiday.date}
              className="rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Appliquer au calendrier
            </button>
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Prochains Jalons</p>
          <ul className="flex flex-col gap-4">
            {upcomingMilestones.map((milestone, i) => {
              const { fg, bg } = TONE_COLORS[i === 0 ? "orange" : "teal"];
              return (
              <li key={milestone.title} className="flex gap-3">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: bg, color: fg }}
                >
                  {i === 0 ? <Flag size={14} /> : <Plane size={14} />}
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">{milestone.title}</p>
                  <p className="text-xs text-ink-muted">{milestone.detail}</p>
                  {milestone.note && <p className="mt-1 text-xs text-ink-muted">{milestone.note}</p>}
                </div>
              </li>
              );
            })}
          </ul>
        </Card>
      </aside>

      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEventId ? "Modifier l'événement" : "Nouvel événement"}
        description={editingEventId ? undefined : "Ajouter un événement au calendrier."}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Date">
            <input
              type="date"
              value={eventForm.date}
              onChange={(e) => {
                setEventForm({ ...eventForm, date: e.target.value });
                if (eventErrors.date) setEventErrors({ ...eventErrors, date: false });
              }}
              className={`${inputClasses} ${eventErrors.date ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {eventErrors.date && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Libellé">
            <input
              value={eventForm.label}
              onChange={(e) => {
                setEventForm({ ...eventForm, label: e.target.value });
                if (eventErrors.label) setEventErrors({ ...eventErrors, label: false });
              }}
              className={`${inputClasses} ${eventErrors.label ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex : Conseil de classe"
            />
            {eventErrors.label && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Type">
            <select
              value={eventForm.type}
              onChange={(e) => setEventForm({ ...eventForm, type: e.target.value as CalendarEvent["type"] })}
              className={inputClasses}
            >
              {(Object.keys(EVENT_TYPE_LABELS) as CalendarEvent["type"][]).map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <ModalFooter>
          {editingEventId ? (
            <button
              type="button"
              onClick={() => {
                const target = calendarEvents.find((e) => e.id === editingEventId);
                if (target) setDeleteTarget(target);
              }}
              className="mr-auto flex items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-danger hover:bg-danger-soft"
            >
              <Trash2 size={14} /> Supprimer
            </button>
          ) : null}
          <ModalButton variant="ghost" onClick={() => setEventModalOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitEvent}>{editingEventId ? "Enregistrer" : "Ajouter"}</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer cet événement ?"
        description={deleteTarget ? `${deleteTarget.label} · ${formatDateFR(deleteTarget.date)}` : undefined}
      >
        <p className="text-sm text-ink-muted">Cette action retire définitivement l&apos;événement du calendrier.</p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeleteTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDeleteEvent}>
            Supprimer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={semesterModalOpen}
        onClose={() => setSemesterModalOpen(false)}
        title="Configuration des semestres"
        description="Les bornes définissent quel mois appartient à quel semestre sur le calendrier."
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Semestre 1</p>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Début">
                <input
                  type="date"
                  value={semesterForm.semester1.start}
                  onChange={(e) =>
                    setSemesterForm({ ...semesterForm, semester1: { ...semesterForm.semester1, start: e.target.value } })
                  }
                  className={inputClasses}
                />
              </FormField>
              <FormField label="Fin">
                <input
                  type="date"
                  value={semesterForm.semester1.end}
                  onChange={(e) =>
                    setSemesterForm({ ...semesterForm, semester1: { ...semesterForm.semester1, end: e.target.value } })
                  }
                  className={inputClasses}
                />
              </FormField>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Semestre 2</p>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Début">
                <input
                  type="date"
                  value={semesterForm.semester2.start}
                  onChange={(e) =>
                    setSemesterForm({ ...semesterForm, semester2: { ...semesterForm.semester2, start: e.target.value } })
                  }
                  className={inputClasses}
                />
              </FormField>
              <FormField label="Fin">
                <input
                  type="date"
                  value={semesterForm.semester2.end}
                  onChange={(e) =>
                    setSemesterForm({ ...semesterForm, semester2: { ...semesterForm.semester2, end: e.target.value } })
                  }
                  className={inputClasses}
                />
              </FormField>
            </div>
          </div>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setSemesterModalOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitSemesters}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
