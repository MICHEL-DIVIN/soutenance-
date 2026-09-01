"use client";

import { useState } from "react";
import { Check, CircleDot, Circle, Pencil, Plus, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DonutChart } from "@/components/charts/DonutChart";
import { LineProgressChart } from "@/components/charts/LineProgressChart";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import {
  teacherEcueProgress,
  teacherUpcomingSessions,
  teacherEcueActivity,
} from "@/lib/mock-data";

const STATUS_ICON = {
  done: <Check size={14} className="text-success" />,
  current: <CircleDot size={14} className="text-accent" />,
  upcoming: <Circle size={14} className="text-ink-muted" />,
};

const emptyChapter = { title: "", detail: "", planned: "" };

type Chapter = {
  status: "done" | "current" | "upcoming";
  title: string;
  detail: string;
  planned: number;
  done: number | null;
};

export default function AvancementPedagogiqueEnseignantPage() {
  const [chapters, setChapters] = useState<Chapter[]>(teacherEcueProgress.chapters);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(emptyChapter);
  const [titleError, setTitleError] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [doneHours, setDoneHours] = useState("");

  const submitAdd = () => {
    if (!form.title.trim()) {
      setTitleError(true);
      return;
    }
    setChapters((prev) => [
      ...prev,
      { status: "upcoming" as const, title: form.title, detail: form.detail, planned: Number(form.planned) || 0, done: null },
    ]);
    setForm(emptyChapter);
    setAddOpen(false);
  };

  const openEditHours = (index: number) => {
    setEditingIndex(index);
    setDoneHours(String(chapters[index].done ?? 0));
  };

  const submitHours = () => {
    if (editingIndex === null) return;
    setChapters((prev) => prev.map((c, i) => (i === editingIndex ? { ...c, done: Number(doneHours) || 0 } : c)));
    setEditingIndex(null);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <Card className="flex items-center justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Badge tone="accent">ECUE Actif</Badge>
              <span className="text-xs text-ink-muted">{teacherEcueProgress.semester}</span>
            </div>
            <h1 className="text-xl font-semibold text-ink">
              {teacherEcueProgress.code} {teacherEcueProgress.name}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-ink-muted">Progression Globale</span>
            <div className="relative">
              <DonutChart
                size={88}
                strokeWidth={9}
                centerValue={`${teacherEcueProgress.globalProgress}%`}
                centerLabel=""
                segments={[
                  { value: teacherEcueProgress.globalProgress, color: "var(--color-ink)" },
                  { value: 100 - teacherEcueProgress.globalProgress, color: "var(--color-border)" },
                ]}
              />
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-[1.4fr_1fr] gap-4">
          <Card className="p-0">
            <div className="flex items-center justify-between px-6 pt-6">
              <h2 className="text-base font-semibold text-ink">Plan de Cours</h2>
              <button
                type="button"
                onClick={() => {
                  setForm(emptyChapter);
                  setTitleError(false);
                  setAddOpen(true);
                }}
                className="flex items-center gap-1 text-sm font-medium text-accent hover:underline"
              >
                <Plus size={14} /> Ajouter Chapitre
              </button>
            </div>
            <table className="data-table mt-6 w-full text-left text-sm">
              <thead>
                <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                  <th className="w-16 whitespace-nowrap py-3 pl-6 pr-3 font-medium">Statut</th>
                  <th className="py-3 font-medium">Chapitre / Notion</th>
                  <th className="py-3 text-right font-medium">Prévu (h)</th>
                  <th className="py-3 pr-6 text-right font-medium">Réalisé (h)</th>
                </tr>
              </thead>
              <tbody>
                {chapters.map((chapter, i) => (
                  <tr
                    key={`${chapter.title}-${i}`}
                    className={`border-t border-line ${chapter.status === "current" ? "bg-accent-soft/40" : ""}`}
                  >
                    <td className="py-4 pl-6">{STATUS_ICON[chapter.status]}</td>
                    <td className="py-4">
                      <p
                        className={`font-medium ${
                          chapter.status === "done" ? "text-ink-muted line-through" : "text-ink"
                        }`}
                      >
                        {chapter.title}
                      </p>
                      <p className="text-xs text-ink-muted">{chapter.detail}</p>
                    </td>
                    <td className="py-4 text-right text-ink">{chapter.planned}</td>
                    <td className="py-4 pr-6">
                      <div className="flex items-center justify-end gap-2">
                        <span
                          className={
                            chapter.status === "done"
                              ? "font-medium text-success"
                              : chapter.done === null
                              ? "text-ink-muted"
                              : "text-ink"
                          }
                        >
                          {chapter.done ?? "-"}
                        </span>
                        {chapter.status === "current" && (
                          <button type="button" onClick={() => openEditHours(i)} aria-label="Modifier les heures réalisées">
                            <Pencil size={12} className="text-ink-muted hover:text-ink" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="h-6" />
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink">Projection &amp; Rythme</h2>
                <p className="text-xs text-ink-muted">Analyse de régression linéaire</p>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning">
                <AlertTriangle size={12} /> Léger Retard
              </span>
            </div>

            <LineProgressChart
              labels={teacherEcueProgress.rhythm.labels}
              actual={teacherEcueProgress.rhythm.actual}
              projected={teacherEcueProgress.rhythm.projected}
              height={160}
              showLegend={false}
            />

            <div className="flex flex-col gap-2 border-t border-line pt-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <span className="h-2.5 w-2.5 rounded-sm bg-ink" /> Rythme Actuel
                </span>
                <span className="font-semibold text-ink">{teacherEcueProgress.rhythm.current} h/semaine</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-ink-muted">
                  <span className="h-2.5 w-2.5 rounded-sm bg-border" /> Rythme Requis
                </span>
                <span className="font-semibold text-ink">{teacherEcueProgress.rhythm.required} h/semaine</span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-line pt-3">
                <span className="text-ink-muted">Fin Estimée :</span>
                <span className="font-semibold text-danger">{teacherEcueProgress.rhythm.endEstimate}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Prochaines Séances</p>
          <div className="flex flex-col gap-3">
            {teacherUpcomingSessions.map((session) => (
              <div
                key={session.title + session.date}
                className={`flex gap-3 rounded-xl border-l-2 p-3 ${
                  session.active ? "border-accent bg-accent-soft/50" : "border-line bg-paper"
                }`}
              >
                <div className="flex w-11 shrink-0 flex-col items-center text-ink">
                  <span className="text-[10px] uppercase text-ink-muted">{session.day}</span>
                  <span className="text-sm font-semibold">{session.date}</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{session.title}</p>
                  <p className="text-xs text-ink-muted">{session.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Activité Récente</p>
          <ul className="flex flex-col gap-4">
            {teacherEcueActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <div>
                  <p className="text-sm font-medium text-ink">{activity.text}</p>
                  <p className="text-xs text-ink-muted">{activity.meta}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </aside>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Ajouter un chapitre">
        <div className="flex flex-col gap-4">
          <FormField label="Titre">
            <input
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                if (titleError) setTitleError(false);
              }}
              className={`${inputClasses} ${titleError ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex : 4. Programmation Dynamique"
            />
            {titleError && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Détail">
            <input
              value={form.detail}
              onChange={(e) => setForm({ ...form, detail: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Heures prévues">
            <input
              type="number"
              value={form.planned}
              onChange={(e) => setForm({ ...form, planned: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setAddOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitAdd}>Ajouter</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal open={editingIndex !== null} onClose={() => setEditingIndex(null)} title="Heures réalisées">
        <FormField label="Heures réalisées">
          <input
            type="number"
            value={doneHours}
            onChange={(e) => setDoneHours(e.target.value)}
            className={inputClasses}
          />
        </FormField>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setEditingIndex(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitHours}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
