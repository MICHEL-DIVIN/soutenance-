"use client";

import { useState } from "react";
import { Save, Clock, User, MapPin, Users, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import {
  manualAttendanceSessionLabel,
  manualAttendanceStudents,
  manualAttendanceSessionDetails,
  bureauGreeting,
} from "@/lib/mock-data";

export default function PresenceManuellePage() {
  const [presence, setPresence] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(manualAttendanceStudents.map((s) => [s.matricule, s.present]))
  );
  const [justSaved, setJustSaved] = useState(false);
  const presentCount = Object.values(presence).filter(Boolean).length;

  const save = () => {
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Gestion de classe</p>
            <h1 className="font-display text-2xl font-medium text-ink">Présence Manuelle</h1>
          </div>
          <div>
            <label className="text-xs text-ink-muted">Sélectionner la séance</label>
            <select className="mt-1 block rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-ink">
              <option>{manualAttendanceSessionLabel}</option>
            </select>
          </div>
        </div>

        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard label="Étudiants inscrits" value={String(manualAttendanceStudents.length)} icon={Users} tone="blue" />
          <StatCard label="Marqués présents" value={String(presentCount)} icon={CheckCircle2} tone="green" />
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <div>
              <h2 className="text-base font-semibold text-ink">Liste des étudiants</h2>
              <p className="text-xs text-ink-muted">
                {bureauGreeting.className} · {manualAttendanceStudents.length} inscrits
              </p>
            </div>
            <div className="flex items-center gap-3">
              {justSaved && <span className="text-sm font-medium text-success">Enregistré.</span>}
              <button
                type="button"
                onClick={save}
                className="flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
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
              {manualAttendanceStudents.map((student) => (
                <tr key={student.matricule} className="border-t border-line">
                  <td className="px-6 py-4 text-ink-muted">{student.matricule}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={student.name} size="sm" />
                      <span className="font-medium text-ink">
                        {student.name} {student.isSelf && <span className="text-ink-muted">(Vous)</span>}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {student.isSelf ? (
                      <Badge tone="neutral">Non applicable</Badge>
                    ) : (
                      <Badge tone="accent">En attente validation</Badge>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <button
                      type="button"
                      disabled={student.isSelf}
                      onClick={() =>
                        setPresence((prev) => ({ ...prev, [student.matricule]: !prev[student.matricule] }))
                      }
                      className={`relative h-6 w-11 rounded-full transition-colors ${
                        student.isSelf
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
              ))}
            </tbody>
          </table>
          <div className="h-2" />
        </Card>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Détails Séance</p>
          <div className="flex flex-col gap-3 text-sm">
            <p className="flex items-center gap-2 text-ink">
              <Clock size={14} className="text-ink-muted" />
              {manualAttendanceSessionDetails.time}
              <span className="text-ink-muted">· {manualAttendanceSessionDetails.date}</span>
            </p>
            <p className="flex items-center gap-2 text-ink">
              <User size={14} className="text-ink-muted" />
              {manualAttendanceSessionDetails.teacher}
              <span className="text-ink-muted">· {manualAttendanceSessionDetails.teacherRole}</span>
            </p>
            <p className="flex items-center gap-2 text-ink">
              <MapPin size={14} className="text-ink-muted" />
              {manualAttendanceSessionDetails.room}
              <span className="text-ink-muted">· {manualAttendanceSessionDetails.location}</span>
            </p>
          </div>
        </Card>
      </aside>
    </div>
  );
}
