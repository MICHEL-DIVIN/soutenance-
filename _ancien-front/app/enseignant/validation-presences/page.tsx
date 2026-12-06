"use client";

import { Info, Check } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { ENSEIGNANT_USER } from "@/lib/nav-config";
import { useSharedSessions, sessionArchive } from "@/lib/shared-sessions";

function formatDayLabel(iso: string): string {
  const label = new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export default function ValidationPresencesPage() {
  const { sessions: liveSessions, approveFiche } = useSharedSessions();
  const allSessions = [...liveSessions, ...sessionArchive];

  // Seules les séances de cet enseignant où une feuille de présence nominative
  // a réellement été prise (via Présence Manuelle) apparaissent ici - plus de
  // liste fictive déconnectée de ce que le Bureau de Classe a saisi.
  const mySessions = allSessions
    .filter((s) => s.teacher === ENSEIGNANT_USER.name && s.attendees && s.attendees.length > 0)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

  const totalAttendees = mySessions.reduce((sum, s) => sum + (s.attendees?.length ?? 0), 0);
  const totalPresent = mySessions.reduce(
    (sum, s) => sum + (s.attendees?.filter((a) => a.present).length ?? 0),
    0
  );
  const weeklyRate = totalAttendees > 0 ? Math.round((totalPresent / totalAttendees) * 100) : 0;

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Validation des Présences</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Examinez et validez les feuilles de présence nominatives saisies par les bureaux de classe.
          </p>
        </div>

        {mySessions.map((session) => {
          const locked = session.filledBy?.name === ENSEIGNANT_USER.name;
          const attendees = session.attendees ?? [];
          const presentCount = attendees.filter((a) => a.present).length;
          const approval = session.fiche?.approval;
          return (
            <Card key={session.id} className={`flex flex-col gap-5 ${locked ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <Badge
                      tone={
                        locked
                          ? "neutral"
                          : approval?.status === "validee"
                          ? "success"
                          : approval
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {locked
                        ? "Verrouillé"
                        : approval?.status === "validee"
                        ? "Approuvé"
                        : approval
                        ? "À Valider"
                        : "Cahier de texte non soumis"}
                    </Badge>
                    <span className="text-xs text-ink-muted">
                      {formatDayLabel(session.date)}, {session.time} - {session.endTime}
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold text-ink">
                    {session.title} ({session.group})
                  </h2>
                  <p className="text-sm text-ink-muted">
                    Saisie par : {session.filledBy?.name ?? "-"}
                    {session.filledBy?.role === "Bureau de Classe" && " (Bureau de Classe)"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-medium text-ink">
                    {presentCount}/{attendees.length}
                  </p>
                  <p className="text-xs text-ink-muted">Présents</p>
                </div>
              </div>

              {locked ? (
                <div className="flex gap-3 rounded-xl bg-paper p-4 text-sm">
                  <Info size={18} className="mt-0.5 shrink-0 text-ink-muted" />
                  <div>
                    <p className="font-medium text-ink">Auto-évaluation détectée</p>
                    <p className="text-ink-muted">
                      Vous ne pouvez pas valider votre propre saisie. En attente de validation administrative.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-col divide-y divide-line">
                    {attendees.map((student) => (
                      <div key={student.matricule} className="flex items-center justify-between py-3">
                        <span className="font-medium text-ink">{student.name}</span>
                        <Badge tone={student.present ? "success" : "danger"}>
                          {student.present ? "Présent" : "Absent"}
                        </Badge>
                      </div>
                    ))}
                  </div>

                  {approval?.status === "validee" ? (
                    <p className="border-t border-line pt-4 text-sm font-medium text-success">
                      Validé par {approval.by} à {approval.at}.
                    </p>
                  ) : approval ? (
                    <div className="flex justify-end border-t border-line pt-4">
                      <button
                        type="button"
                        onClick={() => approveFiche(session.id, ENSEIGNANT_USER.name)}
                        className="flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                      >
                        <Check size={16} /> Approuver
                      </button>
                    </div>
                  ) : (
                    <p className="border-t border-line pt-4 text-sm text-ink-muted">
                      Le cahier de texte de cette séance n&apos;a pas encore été soumis - rien à valider pour
                      l&apos;instant, la présence saisie reste visible ci-dessus.
                    </p>
                  )}
                </>
              )}
            </Card>
          );
        })}

        {mySessions.length === 0 && (
          <Card>
            <p className="py-6 text-center text-sm text-ink-muted">
              Aucune feuille de présence nominative saisie pour vos séances pour le moment.
            </p>
          </Card>
        )}
      </div>

      <aside className="flex w-72 shrink-0 flex-col gap-6">
        <MiniCalendarCard />

        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Taux d&apos;Assiduité</p>
          <p className="mt-2 text-3xl font-semibold text-ink">
            {weeklyRate}% <span className="text-sm font-normal text-ink-muted">Sur vos séances saisies</span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-ink" style={{ width: `${weeklyRate}%` }} />
          </div>
        </Card>
      </aside>
    </div>
  );
}
