"use client";

import { useState } from "react";
import { Info, Lock, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { attendanceValidations as initialValidations, weeklyAttendanceRate } from "@/lib/mock-data";

export default function ValidationPresencesPage() {
  const [validations] = useState(initialValidations);
  const [statuses, setStatuses] = useState<Record<string, Record<string, boolean>>>(() =>
    Object.fromEntries(
      initialValidations.map((v) => [
        v.id,
        Object.fromEntries(v.students.map((s) => [s.name, s.present])),
      ])
    )
  );
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [returnedIds, setReturnedIds] = useState<Record<string, string>>({});
  const [correctTarget, setCorrectTarget] = useState<string | null>(null);
  const [correctReason, setCorrectReason] = useState("");
  const [correctError, setCorrectError] = useState(false);

  const setPresence = (validationId: string, student: string, present: boolean) => {
    setStatuses((prev) => ({
      ...prev,
      [validationId]: { ...prev[validationId], [student]: present },
    }));
  };

  const approve = (validationId: string) => {
    setApprovedIds((prev) => [...prev, validationId]);
  };

  const openCorrect = (validationId: string) => {
    setCorrectTarget(validationId);
    setCorrectReason("");
    setCorrectError(false);
  };

  const confirmCorrect = () => {
    if (!correctTarget) return;
    if (!correctReason.trim()) {
      setCorrectError(true);
      return;
    }
    setReturnedIds((prev) => ({ ...prev, [correctTarget]: correctReason }));
    setCorrectTarget(null);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Validation des Présences</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Examinez et validez les saisies d&apos;assiduité effectuées par les bureaux de classe.
          </p>
        </div>

        {validations.map((validation) => {
          const locked = validation.status === "verrouille";
          const approved = approvedIds.includes(validation.id);
          const returnReason = returnedIds[validation.id];
          return (
            <Card key={validation.id} className={`flex flex-col gap-5 ${locked ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <Badge tone={locked ? "neutral" : approved ? "success" : returnReason ? "warning" : "accent"}>
                      {locked ? "Verrouillé" : approved ? "Approuvé" : returnReason ? "Renvoyé au Bureau" : "À Valider"}
                    </Badge>
                    <span className="text-xs text-ink-muted">{validation.dateRange}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{validation.title}</h2>
                  <p className="text-sm text-ink-muted">Saisie par : {validation.submittedBy}</p>
                </div>
                {!locked && (
                  <div className="text-right">
                    <p className="font-display text-2xl font-medium text-ink">
                      {validation.presentCount}/{validation.total}
                    </p>
                    <p className="text-xs text-ink-muted">Présents</p>
                  </div>
                )}
              </div>

              {!locked && (
                <>
                  <div className="flex flex-col divide-y divide-line">
                    {validation.students.map((student) => {
                      const present = statuses[validation.id]?.[student.name];
                      return (
                        <div key={student.name} className="flex items-center justify-between py-3">
                          <span className="font-medium text-ink">{student.name}</span>
                          <div className="flex overflow-hidden rounded-full border border-border">
                            <button
                              type="button"
                              disabled={approved || !!returnReason}
                              onClick={() => setPresence(validation.id, student.name, true)}
                              className={`px-4 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                                present ? "bg-success text-white" : "text-ink-muted hover:bg-ink/[0.04]"
                              }`}
                            >
                              Présent
                            </button>
                            <button
                              type="button"
                              disabled={approved || !!returnReason}
                              onClick={() => setPresence(validation.id, student.name, false)}
                              className={`px-4 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
                                present === false ? "bg-danger text-white" : "text-ink-muted hover:bg-ink/[0.04]"
                              }`}
                            >
                              Absent
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {approved ? (
                    <p className="border-t border-line pt-4 text-sm font-medium text-success">
                      Appel validé. Les absences confirmées ont déclenché la notification des parents.
                    </p>
                  ) : returnReason ? (
                    <p className="border-t border-line pt-4 text-sm font-medium text-warning">
                      Renvoyé au Bureau de Classe pour correction — motif : {returnReason}
                    </p>
                  ) : (
                    <div className="flex justify-end gap-3 border-t border-line pt-4">
                      <button
                        type="button"
                        onClick={() => openCorrect(validation.id)}
                        className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
                      >
                        Corriger
                      </button>
                      <button
                        type="button"
                        onClick={() => approve(validation.id)}
                        className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                      >
                        Approuver
                      </button>
                    </div>
                  )}
                </>
              )}

              {locked && (
                <>
                  <div className="flex gap-3 rounded-xl bg-paper p-4 text-sm">
                    <Info size={18} className="mt-0.5 shrink-0 text-ink-muted" />
                    <div>
                      <p className="font-medium text-ink">Auto-évaluation détectée</p>
                      <p className="text-ink-muted">
                        Vous ne pouvez pas valider votre propre saisie. En attente de validation administrative.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-3">
                    <button
                      disabled
                      type="button"
                      className="cursor-not-allowed rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink-muted"
                    >
                      Corriger
                    </button>
                    <button
                      disabled
                      type="button"
                      className="flex cursor-not-allowed items-center gap-2 rounded-full bg-ink-muted/30 px-5 py-2.5 text-sm font-medium text-ink-muted"
                    >
                      <Lock size={14} /> Approuver
                    </button>
                  </div>
                </>
              )}
            </Card>
          );
        })}
      </div>

      <aside className="flex w-72 shrink-0 flex-col gap-6">
        <MiniCalendarCard />

        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Taux d&apos;Assiduité (Semaine)
          </p>
          <p className="mt-2 text-3xl font-semibold text-ink">
            {weeklyAttendanceRate}% <span className="text-sm font-normal text-ink-muted">Global</span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-paper">
            <div className="h-full rounded-full bg-ink" style={{ width: `${weeklyAttendanceRate}%` }} />
          </div>
        </Card>
      </aside>

      <Modal
        open={!!correctTarget}
        onClose={() => setCorrectTarget(null)}
        title="Renvoyer au Bureau de Classe"
        description="La saisie sera rouverte pour que le bureau de classe corrige l'appel."
      >
        <FormField label="Motif de la correction">
          <textarea
            rows={3}
            value={correctReason}
            onChange={(e) => {
              setCorrectReason(e.target.value);
              if (correctError) setCorrectError(false);
            }}
            placeholder="Ex : Décompte incohérent avec les présences biométriques."
            className={`${inputClasses} ${correctError ? "border-danger ring-1 ring-danger/30" : ""}`}
          />
          {correctError && (
            <p className="text-xs font-medium text-danger">
              <X size={12} className="mr-1 inline" /> Le motif est requis pour tracer la demande de correction.
            </p>
          )}
        </FormField>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setCorrectTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={confirmCorrect}>Renvoyer au Bureau</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
