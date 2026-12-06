"use client";

import { useEffect, useState } from "react";
import { Save, Clock, User, MapPin, Users, CheckCircle2, ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { rosterForClass, mandateInfo } from "@/lib/mock-data";
import { useSharedSessions, sessionArchive, TODAY_ISO, type Attendee, type SharedSession } from "@/lib/shared-sessions";
import { useSharedEnrollment, type Enrollment } from "@/lib/shared-enrollment";

function formatDayLabel(iso: string): string {
  const label = new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Reprend la présence déjà enregistrée pour cette séance si elle existe ;
 * sinon part de "présent" par défaut pour chaque inscrit réel du groupe -
 * jamais une liste vide tant qu'il y a des inscrits à afficher. */
function initPresence(session: SharedSession | undefined, enrollment: Enrollment[]): Record<string, boolean> {
  if (!session) return {};
  const saved = new Map((session.attendees ?? []).map((a) => [a.matricule, a.present]));
  return Object.fromEntries(
    rosterForClass(session.group, enrollment).map((s) => [s.matricule, saved.get(s.matricule) ?? true])
  );
}

export default function PresenceManuellePage() {
  const { sessions: liveSessions, recordAttendance } = useSharedSessions();
  const { enrollment } = useSharedEnrollment();
  const allSessions = [...liveSessions, ...sessionArchive];
  const distinctDates = Array.from(new Set(allSessions.map((s) => s.date))).sort();

  const [viewDate, setViewDate] = useState(TODAY_ISO);
  const dateIndex = distinctDates.indexOf(viewDate);
  const isToday = viewDate === TODAY_ISO;
  const daySessions = allSessions.filter((s) => s.date === viewDate).sort((a, b) => a.time.localeCompare(b.time));

  const [selectedId, setSelectedId] = useState<string | null>(daySessions[0]?.id ?? null);
  const selected = daySessions.find((s) => s.id === selectedId) ?? daySessions[0];
  const roster = selected ? rosterForClass(selected.group, enrollment) : [];

  const [presence, setPresence] = useState<Record<string, boolean>>(() => initPresence(daySessions[0], enrollment));
  const [justSaved, setJustSaved] = useState(false);
  const presentCount = roster.filter((s) => presence[s.matricule]).length;

  // Resynchronise la présence affichée sur la séance sélectionnée à chaque
  // fois que son id change (navigation) OU que sa présence enregistrée change
  // (chargement post-hydratation depuis localStorage, ou juste après un
  // enregistrement) - sans ça, la présence chargée au tout premier rendu
  // (avant hydratation, donc sans les données réellement sauvegardées) ne se
  // corrigeait jamais une fois la vraie donnée disponible.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPresence(initPresence(selected, enrollment));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.attendees, enrollment]);

  const changeDay = (delta: number) => {
    const next = distinctDates[dateIndex + delta];
    if (!next) return;
    setViewDate(next);
    const nextFirst = allSessions.filter((s) => s.date === next).sort((a, b) => a.time.localeCompare(b.time))[0];
    setSelectedId(nextFirst?.id ?? null);
    setJustSaved(false);
  };

  const selectSession = (session: SharedSession) => {
    setSelectedId(session.id);
    setJustSaved(false);
  };

  const save = () => {
    if (!selected) return;
    const attendees: Attendee[] = roster.map((s) => ({
      matricule: s.matricule,
      name: s.name,
      present: presence[s.matricule] ?? true,
    }));
    recordAttendance(selected.id, attendees);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <div className="flex gap-8">
      <div className="print:hidden flex flex-1 flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Gestion de classe</p>
            <h1 className="font-display text-2xl font-medium text-ink">Présence Manuelle</h1>
          </div>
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
                  const first = allSessions.filter((s) => s.date === TODAY_ISO).sort((a, b) => a.time.localeCompare(b.time))[0];
                  setSelectedId(first?.id ?? null);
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
            const active = session.id === selectedId;
            return (
              <button key={session.id} type="button" onClick={() => selectSession(session)} className="text-left">
                <Card className={active ? "border-accent bg-accent text-white" : ""}>
                  <p className={`text-xs font-medium ${active ? "text-white/70" : "text-ink-muted"}`}>
                    {session.time} · {session.group}
                  </p>
                  <p className={`mt-1 text-lg font-semibold ${active ? "text-white" : "text-ink"}`}>{session.title}</p>
                  <p className={`text-sm ${active ? "text-white/70" : "text-ink-muted"}`}>
                    {session.room}
                    {session.attendees && <span> · Présence saisie</span>}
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

        {selected && (
          <>
            <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StatCard label="Étudiants inscrits" value={String(roster.length)} icon={Users} tone="blue" />
              <StatCard label="Marqués présents" value={String(presentCount)} icon={CheckCircle2} tone="green" />
            </div>

            <Card className="p-0">
              <div className="flex items-center justify-between px-6 pt-6">
                <div>
                  <h2 className="text-base font-semibold text-ink">Liste des étudiants</h2>
                  <p className="text-xs text-ink-muted">
                    {selected.group} · {roster.length} inscrits
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {justSaved && <span className="text-sm font-medium text-success">Enregistré.</span>}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={roster.length === 0}
                    className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Printer size={16} /> Imprimer / PDF
                  </button>
                  <button
                    type="button"
                    onClick={save}
                    disabled={roster.length === 0}
                    className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Save size={16} /> Enregistrer
                  </button>
                </div>
              </div>

              <table className="data-table mt-6 w-full text-left text-sm">
                <thead>
                  <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                    <th className="px-6 py-3 font-medium">Matricule</th>
                    <th className="px-6 py-3 font-medium">Nom complet</th>
                    <th className="px-6 py-3 font-medium">Statut</th>
                    <th className="px-6 py-3 font-medium">Présence</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((student) => {
                    const isSelf = student.name === mandateInfo.name;
                    return (
                      <tr key={student.matricule} className="border-t border-line">
                        <td className="px-6 py-4 text-ink-muted">{student.matricule}</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar name={student.name} size="sm" />
                            <span className="font-medium text-ink">
                              {student.name} {isSelf && <span className="text-ink-muted">(Vous)</span>}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {isSelf ? (
                            <Badge tone="neutral">Non applicable</Badge>
                          ) : presence[student.matricule] ? (
                            <Badge tone="success">Présent</Badge>
                          ) : (
                            <Badge tone="danger">Absent</Badge>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() =>
                              setPresence((prev) => ({ ...prev, [student.matricule]: !prev[student.matricule] }))
                            }
                            className={`relative h-6 w-11 rounded-full transition-colors ${
                              isSelf
                                ? "cursor-not-allowed bg-border"
                                : presence[student.matricule]
                                ? "bg-success"
                                : "bg-border"
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                                presence[student.matricule] ? "left-[22px]" : "left-0.5"
                              }`}
                            />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {roster.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-sm text-ink-muted">
                        Aucun étudiant inscrit trouvé pour {selected.group}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="h-2" />
            </Card>
          </>
        )}
      </div>

      <aside className="print:hidden flex w-80 shrink-0 flex-col gap-6">
        {selected && (
          <Card>
            <p className="mb-4 text-sm font-semibold text-ink">Détails Séance</p>
            <div className="flex flex-col gap-3 text-sm">
              <p className="flex items-center gap-2 text-ink">
                <Clock size={14} className="text-ink-muted" />
                {selected.time} - {selected.endTime}
                <span className="text-ink-muted">· {isToday ? "Aujourd'hui" : formatDayLabel(selected.date)}</span>
              </p>
              <p className="flex items-center gap-2 text-ink">
                <User size={14} className="text-ink-muted" />
                {selected.teacher}
              </p>
              <p className="flex items-center gap-2 text-ink">
                <MapPin size={14} className="text-ink-muted" />
                {selected.room}
                <span className="text-ink-muted">· {selected.group}</span>
              </p>
            </div>
          </Card>
        )}
      </aside>

      {/* Fiche imprimable - masquée à l'écran, seule visible à l'impression
          (voir print:hidden ci-dessus sur le reste de la page + print:block
          ici) : c'est elle, pas le tableau de bord, qui devient le PDF. */}
      {selected && (
        <div className="hidden print:block">
          <h1 className="text-xl font-semibold text-black">eduKa - Fiche de Présence</h1>
          <div className="mt-4 grid grid-cols-2 gap-2 text-sm text-black">
            <p>
              <strong>Date :</strong> {formatDayLabel(selected.date)}
            </p>
            <p>
              <strong>Horaire :</strong> {selected.time} - {selected.endTime}
            </p>
            <p>
              <strong>Cours :</strong> {selected.title}
            </p>
            <p>
              <strong>Type :</strong> {selected.defaultType}
            </p>
            <p>
              <strong>Groupe :</strong> {selected.group}
            </p>
            <p>
              <strong>Salle :</strong> {selected.room}
            </p>
            <p>
              <strong>Enseignant :</strong> {selected.teacher}
            </p>
            <p>
              <strong>Présents :</strong> {presentCount} / {roster.length}
            </p>
          </div>
          <table className="mt-6 w-full border-collapse text-sm text-black">
            <thead>
              <tr>
                <th className="border border-black px-2 py-1 text-left">#</th>
                <th className="border border-black px-2 py-1 text-left">Matricule</th>
                <th className="border border-black px-2 py-1 text-left">Nom complet</th>
                <th className="border border-black px-2 py-1 text-left">Présent</th>
                <th className="border border-black px-2 py-1 text-left">Absent</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((student, i) => (
                <tr key={student.matricule}>
                  <td className="border border-black px-2 py-1">{i + 1}</td>
                  <td className="border border-black px-2 py-1">{student.matricule}</td>
                  <td className="border border-black px-2 py-1">{student.name}</td>
                  <td className="border border-black px-2 py-1 text-center">{presence[student.matricule] ? "X" : ""}</td>
                  <td className="border border-black px-2 py-1 text-center">{presence[student.matricule] ? "" : "X"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-10 text-sm text-black">Signature du Bureau de Classe : ______________________________</p>
        </div>
      )}
    </div>
  );
}
