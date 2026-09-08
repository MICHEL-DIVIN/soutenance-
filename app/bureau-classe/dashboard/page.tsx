"use client";

import Link from "next/link";
import { CalendarClock, UserCheck, AlertTriangle, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { useSharedSessions } from "@/lib/shared-sessions";
import { useSharedIncidents } from "@/lib/shared-incidents";
import {
  bureauGreeting,
  bureauUpcomingEvents,
  bureauRecentActivity,
} from "@/lib/mock-data";

export default function BureauDashboardPage() {
  const { sessions } = useSharedSessions();
  const { incidents } = useSharedIncidents();
  const bureauIncidents = incidents.filter((i) => i.source === "Bureau de Classe");
  const sessionsToConfirm = sessions.filter((s) => s.ficheStatus === "non-effectuee").length;
  const manualAttendancePending = sessions.filter((s) => !s.attendees || s.attendees.length === 0).length;
  const openIncidents = bureauIncidents.filter((i) => i.status === "ouvert").length;

  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="flex flex-1 flex-col gap-6">
        <p className="-mt-2 text-sm text-ink-muted">
          Aperçu de la journée pour la {bureauGreeting.className}.
        </p>

        <div className="stagger-in grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            variant="tile"
            tone="green"
            label="Séances à confirmer"
            value={String(sessionsToConfirm)}
            icon={CalendarClock}
            footLabel="Aujourd'hui"
            footValue={`${sessions.length} séance${sessions.length > 1 ? "s" : ""}`}
          />
          <StatCard
            variant="tile"
            tone="blue"
            label="Présences manuelles"
            value={String(manualAttendancePending)}
            icon={UserCheck}
            footLabel="Non saisies"
            footValue={`Sur ${sessions.length}`}
          />
          <StatCard
            variant="tile"
            tone="orange"
            label="Incidents ouverts"
            value={String(openIncidents)}
            icon={AlertTriangle}
            footLabel="Total"
            footValue={String(bureauIncidents.length)}
          />
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <div>
              <h2 className="text-base font-semibold text-ink">Planning du Jour</h2>
              <p className="text-xs text-ink-muted">{bureauGreeting.className}</p>
            </div>
            <Link
              href="/bureau-classe/confirmer-seance"
              className="flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90"
            >
              <Plus size={16} /> Nouveau
            </Link>
          </div>
          <div className="mt-4 flex flex-col">
            {sessions.map((session) => (
              <Link
                key={session.id}
                href={`/bureau-classe/confirmer-seance?session=${session.id}`}
                className="flex items-center justify-between border-t border-line px-6 py-4 transition-colors hover:bg-paper"
              >
                <div className="flex items-center gap-4">
                  <div className="w-16 text-sm font-semibold text-ink">
                    {session.time}
                    <p className="text-xs font-normal text-ink-muted">{session.endTime}</p>
                  </div>
                  <div>
                    <p className="font-medium text-ink">{session.title}</p>
                    <p className="text-xs text-ink-muted">{session.room}</p>
                  </div>
                </div>
                <Badge tone={session.ficheStatus === "effectuee" ? "success" : "warning"}>
                  {session.ficheStatus === "effectuee" ? "Confirmée" : "À confirmer"}
                </Badge>
              </Link>
            ))}
          </div>
          <div className="h-2" />
        </Card>
      </div>

      <aside className="grid w-full shrink-0 grid-cols-1 gap-6 md:grid-cols-3 xl:flex xl:w-80 xl:flex-col">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Événements à venir
          </p>
          <div className="flex flex-col gap-3">
            {bureauUpcomingEvents.map((event) => (
              <div key={event.title} className="flex gap-3">
                <div className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-paper py-1.5 text-ink">
                  <span className="text-sm font-semibold">{event.day}</span>
                  <span className="text-[10px] uppercase text-ink-muted">{event.month}</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{event.title}</p>
                  <p className="text-xs text-ink-muted">{event.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Activité récente
          </p>
          <ul className="flex flex-col gap-3">
            {bureauRecentActivity.map((activity) => (
              <li key={activity.title} className="flex gap-3">
                <StatusDot tone="success" />
                <div>
                  <p className="text-sm font-medium text-ink">{activity.title}</p>
                  <p className="text-xs text-ink-muted">{activity.detail}</p>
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
