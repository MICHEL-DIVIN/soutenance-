"use client";

import { ClipboardList, FileCheck2, Paperclip, MessageCircle } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Badge, StatusDot, type BadgeTone } from "@/components/ui/Badge";
import { formatDateFR } from "@/lib/calendar";
import { studentAttendanceHistory, justificationRequests, smsLog, type AttendanceEntry } from "@/lib/mock-data";

const ATTENDANCE_TONE: Record<AttendanceEntry["status"], BadgeTone> = {
  present: "success",
  absent: "danger",
  retard: "warning",
  justifie: "accent",
};

const ATTENDANCE_LABEL: Record<AttendanceEntry["status"], string> = {
  present: "Présent",
  absent: "Absent",
  retard: "Retard",
  justifie: "Justifié",
};

const SMS_TYPE_TONE: Record<string, BadgeTone> = {
  Absence: "danger",
  Retard: "warning",
  Information: "accent",
};

const SMS_STATUS_TONE = {
  delivre: "success",
  "en-attente": "neutral",
  echoue: "danger",
} as const;

const SMS_STATUS_LABEL = {
  delivre: "Délivré",
  "en-attente": "En attente",
  echoue: "Échoué",
};

export type FicheStudent = {
  name: string;
  matricule: string;
  className: string;
  tutorName?: string;
  tutorPhone?: string;
};

/** Fiche complète d'un étudiant - historique de présence, justifications et
 * messages SMS envoyés au tuteur. Partagée entre Empreintes Biométriques et
 * Étudiants & Classes : un seul endroit à maintenir pour la même donnée. */
export function FicheEtudiantModal({
  student,
  open,
  onClose,
}: {
  student: FicheStudent | null;
  open: boolean;
  onClose: () => void;
}) {
  const history = student ? studentAttendanceHistory[student.matricule] ?? [] : [];
  const rate = history.length
    ? Math.round(
        (history.filter((e) => e.status === "present" || e.status === "retard").length / history.length) * 100
      )
    : null;
  const justifications = student ? justificationRequests.filter((j) => j.student === student.name) : [];
  const messages = student ? smsLog.filter((m) => m.student === student.name) : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Fiche Étudiant"
      description={student ? `${student.name} · ${student.matricule}` : undefined}
      width="max-w-2xl"
    >
      {student && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-paper p-4 text-sm">
            <div>
              <p className="text-xs uppercase tracking-wide text-ink-muted">Classe</p>
              <p className="font-medium text-ink">{student.className}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-ink-muted">Taux de présence</p>
              <p className="font-display text-lg font-medium text-ink">{rate === null ? "-" : `${rate}%`}</p>
            </div>
            {(student.tutorName || student.tutorPhone) && (
              <div className="col-span-2 border-t border-line pt-3">
                <p className="text-xs uppercase tracking-wide text-ink-muted">Tuteur / Parent</p>
                <p className="font-medium text-ink">
                  {student.tutorName || "-"}
                  {student.tutorPhone && <span className="ml-2 font-normal text-ink-muted">{student.tutorPhone}</span>}
                </p>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <ClipboardList size={13} /> Historique de présence
            </p>
            <div className="flex flex-col divide-y divide-line">
              {history.map((entry, i) => (
                <div key={i} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium text-ink">{entry.course}</p>
                    <p className="text-xs text-ink-muted">
                      {formatDateFR(entry.date)} · {entry.type}
                    </p>
                  </div>
                  <Badge tone={ATTENDANCE_TONE[entry.status]}>{ATTENDANCE_LABEL[entry.status]}</Badge>
                </div>
              ))}
              {history.length === 0 && (
                <p className="py-4 text-center text-sm text-ink-muted">Aucun historique de présence pour le moment.</p>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <FileCheck2 size={13} /> Justifications
            </p>
            <div className="flex flex-col divide-y divide-line">
              {justifications.map((j) => (
                <div key={j.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium text-ink">{j.reason}</p>
                    <p className="text-xs text-ink-muted">
                      {j.absenceDate}
                      {j.attachments > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1">
                          <Paperclip size={11} /> {j.attachments}
                        </span>
                      )}
                    </p>
                  </div>
                  <Badge tone="warning">En attente</Badge>
                </div>
              ))}
              {justifications.length === 0 && (
                <p className="py-4 text-center text-sm text-ink-muted">Aucune justification en attente.</p>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              <MessageCircle size={13} /> Messages envoyés au tuteur
            </p>
            <div className="flex flex-col divide-y divide-line">
              {messages.map((m, i) => (
                <div key={i} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={SMS_TYPE_TONE[m.type] ?? "neutral"}>{m.type}</Badge>
                      <span className="text-xs text-ink-muted">{m.dateTime}</span>
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs">
                    <StatusDot tone={SMS_STATUS_TONE[m.status]} />
                    <span className="text-ink">{SMS_STATUS_LABEL[m.status]}</span>
                  </span>
                </div>
              ))}
              {messages.length === 0 && (
                <p className="py-4 text-center text-sm text-ink-muted">Aucun message envoyé pour le moment.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
