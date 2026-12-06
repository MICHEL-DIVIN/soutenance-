"use client";

import {
  GraduationCap,
  CalendarClock,
  AlertTriangle,
  BellRing,
  MonitorX,
  Snowflake,
  UserX,
  CalendarX,
  Wrench,
  DoorOpen,
  ShieldAlert,
  Wifi,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { LineProgressChart } from "@/components/charts/LineProgressChart";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import {
  weeklyTeachingLoad,
  directionEvents,
  schedulingConflicts,
  timetableSessions,
} from "@/lib/mock-data";
import { useSharedEcuePrograms } from "@/lib/shared-ecue";
import { useSharedIncidents, type Incident } from "@/lib/shared-incidents";

const SEVERITY_LABEL = { urgent: "Urgent", modere: "À traiter", mineur: "Mineur" } as const;
const SEVERITY_TONE = { urgent: "danger", modere: "warning", mineur: "success" } as const;

const INCIDENT_ICONS: [RegExp, LucideIcon][] = [
  [/projecteur|ecran|écran|projector/i, MonitorX],
  [/climatisation|clim|chauffage|ventil/i, Snowflake],
  [/absence|assiduit/i, UserX],
  [/conflit|horaire|planning|seance|séance/i, CalendarX],
  [/reseau|réseau|connexion|wifi|internet/i, Wifi],
  [/materiel|matériel|machine|ordinateur|pc|equipement|équipement|hs/i, Wrench],
  [/salle|porte|infrastructure|batiment|bâtiment/i, DoorOpen],
];

function incidentIcon(type: string) {
  return INCIDENT_ICONS.find(([re]) => re.test(type))?.[1] ?? AlertTriangle;
}

// Le modèle Incident n'a pas de champ sévérité : elle est déduite du libellé
// du type pour signaler visuellement l'urgence (les pages de saisie mappent
// déjà Faible/Moyen/Critique → success/warning/danger).
function severityFor(type: string): keyof typeof SEVERITY_LABEL {
  const t = type.toLowerCase();
  if (/(hs|défaillant|indisponible|bloquant|panne)/.test(t)) return "urgent";
  if (/(climatisation|conflit|absence|horaire|reseau|réseau|connexion|retard)/.test(t)) return "modere";
  return "mineur";
}

// Même correspondance que Comptes & Accès : Enseignant = accent, Bureau de
// Classe = info - la source d'un incident se lit comme un rôle utilisateur.
const SOURCE_TONE: Record<Incident["source"], "accent" | "info"> = {
  Enseignant: "accent",
  "Bureau de Classe": "info",
};

export default function DirectionDashboardPage() {
  const { ecuePrograms } = useSharedEcuePrograms();
  // Auparavant deux journaux (Enseignant, Bureau de Classe) invisibles l'un à
  // l'autre et jamais consultables côté Direction - désormais une seule
  // source, filtrable par qui rapporte, cf. lib/shared-incidents.ts.
  const { incidents } = useSharedIncidents();
  const openIncidentsList = incidents
    .filter((i) => i.status === "ouvert")
    .sort((a, b) => a.date.localeCompare(b.date));
  const totalCredits = ecuePrograms.reduce((sum, e) => sum + e.credits, 0);
  const groupsWithoutTeacher = ecuePrograms.reduce(
    (sum, e) => sum + e.groups.filter((g) => !g.teacher || g.teacher === "À assigner").length,
    0
  );
  const roomConflicts = schedulingConflicts.filter((c) => c.type === "room").length;
  const teacherConflicts = schedulingConflicts.length - roomConflicts;

  return (
    <div className="flex flex-col gap-8 xl:flex-row">
      <div className="flex flex-1 flex-col gap-6">
        <div className="stagger-in grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            variant="tile"
            tone="green"
            label="ECUE actifs"
            value={String(ecuePrograms.length)}
            icon={GraduationCap}
            footLabel="Crédits cumulés"
            footValue={String(totalCredits)}
          />
          <StatCard
            variant="tile"
            tone="blue"
            label="Séances planifiées"
            value={String(timetableSessions.length)}
            icon={CalendarClock}
            footLabel="Par semaine type"
            footValue={`${timetableSessions.filter((s) => s.type === "CM").length} CM`}
          />
          <StatCard
            variant="tile"
            tone="purple"
            label="Conflits horaires"
            value={String(schedulingConflicts.length)}
            icon={AlertTriangle}
            footLabel="Salle / Enseignant"
            footValue={`${roomConflicts} / ${teacherConflicts}`}
          />
          <StatCard
            variant="tile"
            tone="orange"
            label="Groupes Sans Enseignant"
            value={String(groupsWithoutTeacher)}
            icon={BellRing}
            footLabel="Sur"
            footValue={`${ecuePrograms.length} ECUE`}
          />
        </div>

        <Card>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Charge Horaire Hebdomadaire</h2>
            <span className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-ink-muted">
              Semestre Actuel
            </span>
          </div>
          <LineProgressChart
            labels={weeklyTeachingLoad.labels}
            actual={weeklyTeachingLoad.actual}
            projected={weeklyTeachingLoad.projected}
            max={30}
            unit=" h"
            showAxis
          />
        </Card>
      </div>

      <aside className="grid w-full shrink-0 grid-cols-1 gap-6 md:grid-cols-3 xl:flex xl:w-80 xl:flex-col">
        <MiniCalendarCard />

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Incidents Signalés</p>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                openIncidentsList.length > 0 ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"
              }`}
            >
              {openIncidentsList.length} ouvert{openIncidentsList.length > 1 ? "s" : ""}
            </span>
          </div>
          {openIncidentsList.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-paper/60 px-4 py-8 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                <ShieldAlert size={18} />
              </span>
              <p className="text-sm font-medium text-ink">Aucun incident ouvert</p>
              <p className="text-xs text-ink-muted">Les nouvelles signalisations apparaîtront ici.</p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-line">
              {openIncidentsList.map((incident) => {
                const severity = severityFor(incident.type);
                const tone = SEVERITY_TONE[severity];
                const Icon = incidentIcon(incident.type);
                const toneBg =
                  tone === "danger"
                    ? "bg-danger-soft text-danger"
                    : tone === "warning"
                      ? "bg-warning-soft text-warning"
                      : "bg-success-soft text-success";
                const toneText =
                  tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : "text-success";
                return (
                  <div key={incident.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneBg}`}>
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{incident.type}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {incident.room} · {incident.date}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone={SOURCE_TONE[incident.source]}>{incident.source}</Badge>
                      <span className={`text-[10px] font-semibold uppercase tracking-wide ${toneText}`}>
                        {SEVERITY_LABEL[severity]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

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
