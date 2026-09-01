import { GraduationCap, CalendarClock, AlertTriangle, BellRing, ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { LineProgressChart } from "@/components/charts/LineProgressChart";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import {
  directionDashboardStats,
  ecueProgressChart,
  directionEvents,
} from "@/lib/mock-data";

export default function DirectionDashboardPage() {
  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="flex flex-1 flex-col gap-6">
        <div className="stagger-in grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            variant="tile"
            tone="green"
            label="ECUE actifs"
            value={String(directionDashboardStats.activeEcue)}
            icon={GraduationCap}
            footLabel="Ce semestre"
            footValue="+3"
          />
          <StatCard
            variant="tile"
            tone="blue"
            label="Séances planifiées"
            value={String(directionDashboardStats.plannedSessions)}
            icon={CalendarClock}
            footLabel="Cette semaine"
            footValue="+8 %"
          />
          <StatCard
            variant="tile"
            tone="purple"
            label="Conflits horaires"
            value={String(directionDashboardStats.conflicts)}
            icon={AlertTriangle}
            footLabel="À résoudre"
            footValue="−2"
          />
          <StatCard
            variant="tile"
            tone="orange"
            label="ECUE en alerte"
            value={String(directionDashboardStats.ecueAtRisk)}
            icon={BellRing}
            footLabel="Retard cumulé"
            footValue="24 h"
          />
        </div>

        <Card>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Avancement par ECUE</h2>
            <button
              type="button"
              className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper"
            >
              Semestre Actuel <ChevronDown size={14} />
            </button>
          </div>
          <LineProgressChart
            labels={ecueProgressChart.labels}
            actual={ecueProgressChart.actual}
            projected={ecueProgressChart.projected}
            showAxis
          />
        </Card>
      </div>

      <aside className="grid w-full shrink-0 grid-cols-1 gap-6 md:grid-cols-3 xl:flex xl:w-80 xl:flex-col">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Événements</p>
          <ul className="flex flex-col gap-4">
            {directionEvents.map((event) => (
              <li key={event.title} className="flex gap-3 border-l-2 border-accent pl-3">
                <div>
                  <p className="text-xs text-ink-muted">{event.detail}</p>
                  <p className="text-sm font-medium text-ink">{event.title}</p>
                  <p className="text-xs text-ink-muted">{event.location}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </aside>
    </div>
  );
}
