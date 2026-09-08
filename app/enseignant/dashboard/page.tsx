"use client";

import Link from "next/link";
import { CalendarCheck, ClipboardCheck, TrendingUp, AlertTriangle, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { useSharedSessions, sessionArchive, computeEcueProgress, GL301_CHAPTERS } from "@/lib/shared-sessions";
import { useSharedIncidents } from "@/lib/shared-incidents";
import { ENSEIGNANT_USER } from "@/lib/nav-config";
import { teacherEcueProgress, institutEvents, teacherActivity } from "@/lib/mock-data";

const STATUS_TONE = { validee: "success", "en-attente": "warning", "a-venir": "neutral" } as const;
const STATUS_LABEL = { validee: "Validée", "en-attente": "À signer", "a-venir": "À venir" };

export default function EnseignantDashboardPage() {
  const { sessions } = useSharedSessions();
  const { incidents } = useSharedIncidents();
  const pendingValidation = sessions.filter((s) => s.fiche?.approval.status === "en-attente").length;
  const openIncidents = incidents.filter((i) => i.source === "Enseignant" && i.status === "ouvert").length;
  const { globalProgress } = computeEcueProgress(GL301_CHAPTERS, [...sessions, ...sessionArchive], teacherEcueProgress.code);

  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="flex flex-1 flex-col gap-6">
        <p className="-mt-2 text-sm text-ink-muted">Aperçu de votre journée, {ENSEIGNANT_USER.name}.</p>

        <div className="stagger-in grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            variant="tile"
            tone="blue"
            label="Séances aujourd'hui"
            value={String(sessions.length)}
            icon={CalendarCheck}
            footLabel="Planning"
            footValue="Voir tout"
          />
          <StatCard
            variant="tile"
            tone="orange"
            label="Fiches à valider"
            value={String(pendingValidation)}
            icon={ClipboardCheck}
            footLabel="Signature"
            footValue={pendingValidation > 0 ? "Requise" : "À jour"}
          />
          <StatCard
            variant="tile"
            tone="green"
            label="Progression ECUE"
            value={`${globalProgress}%`}
            icon={TrendingUp}
            footLabel="Cours"
            footValue={teacherEcueProgress.code}
          />
          <StatCard
            variant="tile"
            tone="purple"
            label="Incidents ouverts"
            value={String(openIncidents)}
            icon={AlertTriangle}
            footLabel="Cette semaine"
            footValue={openIncidents > 0 ? "À suivre" : "Aucun"}
          />
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <div>
              <h2 className="text-base font-semibold text-ink">Planning du Jour</h2>
              <p className="text-xs text-ink-muted">
                {sessions.length} séance{sessions.length > 1 ? "s" : ""}
              </p>
            </div>
            <Link
              href="/enseignant/mes-seances"
              className="flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
            >
              Mes séances <ArrowRight size={16} />
            </Link>
          </div>
          <div className="mt-4 flex flex-col">
            {sessions.map((session) => {
              const needsValidation = session.fiche?.approval.status === "en-attente";
              const status =
                session.ficheStatus === "effectuee" ? (needsValidation ? "en-attente" : "validee") : "a-venir";
              return (
                <Link
                  key={session.id}
                  href="/enseignant/mes-seances"
                  className="flex items-center justify-between border-t border-line px-6 py-4 transition-colors hover:bg-paper"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-16 text-sm font-semibold text-ink">
                      {session.time}
                      <p className="text-xs font-normal text-ink-muted">{session.endTime}</p>
                    </div>
                    <div>
                      <p className="font-medium text-ink">{session.title}</p>
                      <p className="text-xs text-ink-muted">
                        {session.group} · {session.room}
                      </p>
                    </div>
                  </div>
                  <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
                </Link>
              );
            })}
          </div>
          <div className="h-2" />
        </Card>
      </div>

      <aside className="grid w-full shrink-0 grid-cols-1 gap-6 md:grid-cols-3 xl:flex xl:w-80 xl:flex-col">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">Événements Institut</p>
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
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">Activité Récente</p>
          <ul className="flex flex-col gap-3">
            {teacherActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <StatusDot tone="accent" />
                <div>
                  <p className="text-sm font-medium text-ink">{activity.text}</p>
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
