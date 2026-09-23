import { Users, Fingerprint, FileClock, TrendingDown } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { WeeklyAttendanceChart } from "@/components/charts/WeeklyAttendanceChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import {
  dashboardStats,
  weeklyAttendance,
  todayStatus,
  justificationRequests,
  upcomingEvents,
  recentActivity,
} from "@/lib/mock-data";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="flex flex-1 flex-col gap-6">
        <div className="stagger-in grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            variant="tile"
            tone="green"
            label="Étudiants inscrits"
            value={dashboardStats.studentsEnrolled.value.toLocaleString("fr-FR")}
            icon={Users}
            footLabel="Cette semaine"
            footValue={dashboardStats.studentsEnrolled.trend}
          />
          <StatCard
            variant="tile"
            tone="blue"
            label="Enrôlement Biométrique"
            value={dashboardStats.biometricEnrollment.value.toLocaleString("fr-FR")}
            suffix={`/ ${dashboardStats.biometricEnrollment.total.toLocaleString("fr-FR")}`}
            icon={Fingerprint}
            footLabel="En attente"
            footValue={String(dashboardStats.biometricEnrollment.total - dashboardStats.biometricEnrollment.value)}
          />
          <StatCard
            variant="tile"
            tone="purple"
            label="Justifications"
            value={String(dashboardStats.pendingJustifications.value)}
            icon={FileClock}
            footLabel="À traiter aujourd'hui"
            footValue={dashboardStats.pendingJustifications.trend}
          />
          <StatCard
            variant="tile"
            tone="orange"
            label="Taux d'absence"
            value={dashboardStats.dailyAbsenceRate.value}
            icon={TrendingDown}
            footLabel="vs hier"
            footValue={dashboardStats.dailyAbsenceRate.trend}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <h2 className="mb-6 text-base font-semibold text-ink">
              Présences Hebdomadaires
            </h2>
            <WeeklyAttendanceChart data={weeklyAttendance} />
          </Card>

          <Card className="flex flex-col gap-6">
            <h2 className="text-base font-semibold text-ink">Statut du Jour</h2>
            <div className="flex items-center gap-6">
              <DonutChart
                size={136}
                strokeWidth={15}
                centerValue={`${todayStatus.presentRate}%`}
                centerLabel="Présents"
                segments={[
                  { value: todayStatus.present, color: "var(--color-success)", label: "Présent" },
                  { value: todayStatus.justified, color: "var(--color-info)", label: "Justifié" },
                  { value: todayStatus.unjustified, color: "var(--color-danger)", label: "Injustifié" },
                ]}
              />
              <div className="flex flex-1 flex-col gap-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-ink-muted">
                    <StatusDot tone="success" /> Présent
                  </span>
                  <span className="font-semibold text-ink">{todayStatus.present}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-ink-muted">
                    <StatusDot tone="info" /> Justifié
                  </span>
                  <span className="font-semibold text-ink">{todayStatus.justified}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-ink-muted">
                    <StatusDot tone="danger" /> Injustifié
                  </span>
                  <span className="font-semibold text-ink">{todayStatus.unjustified}</span>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">
              Demandes de Justification en Attente
            </h2>
            <Link
              href="/scolarite/justifications"
              className="text-sm font-medium text-accent hover:underline"
            >
              Voir Tout
            </Link>
          </div>
          <div className="scrollbar-hidden overflow-x-auto">
          <table className="data-table w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-muted">
                <th className="pb-3 font-medium">Étudiant</th>
                <th className="pb-3 font-medium">Classe</th>
                <th className="pb-3 font-medium">Date d&apos;absence</th>
                <th className="pb-3 font-medium">Motif</th>
                <th className="pb-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {justificationRequests.map((request) => (
                <tr key={request.id} className="border-t border-line">
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={request.student} size="sm" />
                      <span className="font-medium text-ink">{request.student}</span>
                    </div>
                  </td>
                  <td className="py-4 text-ink-muted">{request.className}</td>
                  <td className="py-4 text-ink-muted">{request.absenceDate}</td>
                  <td className="py-4">
                    <Badge tone="accent">{request.reason}</Badge>
                  </td>
                  <td className="py-4">
                    <div className="flex gap-2">
                      <Link
                        href="/scolarite/justifications"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-success text-success hover:bg-success-soft"
                        aria-label="Valider"
                        title="Examiner et valider dans Justifications"
                      >
                        ✓
                      </Link>
                      <Link
                        href="/scolarite/justifications"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-danger text-danger hover:bg-danger-soft"
                        aria-label="Rejeter"
                        title="Examiner et motiver le refus dans Justifications"
                      >
                        ✕
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      </div>

      <aside className="grid w-full shrink-0 grid-cols-1 gap-6 md:grid-cols-3 xl:flex xl:w-80 xl:flex-col">
        <MiniCalendarCard />

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Événements à venir
          </p>
          <ul className="flex flex-col gap-4">
            {upcomingEvents.map((event) => (
              <li key={event.title} className="flex gap-3">
                <StatusDot tone={event.tone} />
                <div>
                  <p className="text-sm font-medium text-ink">{event.title}</p>
                  <p className="text-xs text-ink-muted">{event.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Activité récente
          </p>
          <ul className="flex flex-col gap-4">
            {recentActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-muted" />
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
