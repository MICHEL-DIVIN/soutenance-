"use client";

import { useState } from "react";
import { Download, Plus, X, PlusCircle, Check, BookOpen, GraduationCap, Clock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { downloadCSV } from "@/lib/csv";
import { type ClassProgress, semesterLabel } from "@/lib/mock-data";
import { useSharedEcuePrograms, type Ecue } from "@/lib/shared-ecue";

const DEPARTMENTS = ["Génie Logiciel", "Réseaux & Télécoms"];
const DEPT_PREFIX: Record<string, string> = { "Génie Logiciel": "GL", "Réseaux & Télécoms": "RT" };
const LEVEL_HUNDRED: Record<string, number> = { L1: 1, L2: 2, L3: 3, M1: 4, M2: 5 };
const SEMESTERS: Ecue["semester"][] = ["S1", "S2"];

const emptyEcue = { name: "", teacher: "", classes: "", semester: "S1" as Ecue["semester"], credits: "", hours: "" };
const emptyChapter = { title: "", hours: "", description: "" };

function parseClasses(raw: string): string[] {
  return raw
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
}

/** Code ECUE toujours dérivé, jamais saisi : préfixe du département + niveau
 * de la première classe (L2→2xx, L3→3xx, M1→4xx, M2→5xx, aligné sur les codes
 * existants GL-301/GL-401/RT-210) + le premier numéro libre de cette tranche. */
function generateEcueCode(dept: string, classesRaw: string, existing: Ecue[]): string {
  const prefix = DEPT_PREFIX[dept] ?? dept.slice(0, 2).toUpperCase();
  const firstClass = parseClasses(classesRaw)[0] ?? "";
  const levelKey = Object.keys(LEVEL_HUNDRED).find((k) => firstClass.toUpperCase().includes(k));
  const hundred = (levelKey ? LEVEL_HUNDRED[levelKey] : 1) * 100;
  const taken = new Set(existing.map((e) => e.code));
  let n = hundred + 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

function reconcileProgress(existing: ClassProgress[], classes: string[]): ClassProgress[] {
  return classes.map(
    (level) => existing.find((p) => p.level === level) ?? { level, validated: false, doneHours: {} }
  );
}

export default function EcueProgrammesPage() {
  const { ecuePrograms, update: setEcuePrograms } = useSharedEcuePrograms();
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [selectedClasse, setSelectedClasse] = useState<string>("");

  const [createOpen, setCreateOpen] = useState(false);
  const [ecueForm, setEcueForm] = useState(emptyEcue);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [chapterOpen, setChapterOpen] = useState(false);
  const [chapterForm, setChapterForm] = useState(emptyChapter);

  const filtered = ecuePrograms.filter((e) => e.department === department);
  // Repli sur le premier ECUE du département tant que rien n'a été cliqué —
  // notamment juste après l'hydratation, où selectedCode démarre à null.
  const selected = ecuePrograms.find((e) => e.code === selectedCode) ?? filtered[0];
  // Même repli pour la classe : selectedClasse démarre vide (avant hydratation),
  // sans quoi le filtre des groupes ("g.classe === selectedClasse") ne matchait
  // jamais rien tant que l'utilisateur n'avait pas cliqué un onglet de classe.
  const effectiveClasse = selectedClasse || selected?.classes[0] || "";
  const selectedProgress =
    selected?.progress.find((p) => p.level === effectiveClasse) ?? selected?.progress[0];

  const selectEcue = (code: string | null) => {
    setSelectedCode(code);
    const ecue = ecuePrograms.find((e) => e.code === code);
    setSelectedClasse(ecue?.classes[0] ?? "");
  };

  const openCreate = () => {
    setEcueForm({ ...emptyEcue });
    setCreateOpen(true);
  };

  const exportEcues = () => {
    downloadCSV(
      `ecue-programmes-${department}`,
      ["Code", "Nom", "Département", "Semestre", "Enseignant", "Classes", "Crédits", "Heures"],
      filtered.map((e) => [
        e.code,
        e.name,
        e.department,
        semesterLabel(e.classes[0] ?? "", e.semester),
        e.teacher,
        e.classes.join(" + "),
        e.credits,
        e.hours,
      ])
    );
  };

  const submitCreate = () => {
    if (!ecueForm.name) return;
    const classes = parseClasses(ecueForm.classes);
    if (classes.length === 0) return;
    const newEcue: Ecue = {
      code: generateEcueCode(department, ecueForm.classes, ecuePrograms),
      name: ecueForm.name,
      department,
      teacher: ecueForm.teacher || "À assigner",
      classes,
      semester: ecueForm.semester,
      credits: Number(ecueForm.credits) || 0,
      hours: Number(ecueForm.hours) || 0,
      groups: [],
      syllabus: [],
      progress: classes.map((level) => ({ level, validated: false, doneHours: {} })),
    };
    setEcuePrograms((prev) => [...prev, newEcue]);
    selectEcue(newEcue.code);
    setCreateOpen(false);
  };

  const openEdit = () => {
    if (!selected) return;
    setEcueForm({
      name: selected.name,
      teacher: selected.teacher,
      classes: selected.classes.join(", "),
      semester: selected.semester,
      credits: String(selected.credits),
      hours: String(selected.hours),
    });
    setEditError(null);
    setEditOpen(true);
  };

  const submitEdit = () => {
    if (!selected) return;
    const classes = parseClasses(ecueForm.classes);
    if (classes.length === 0) return;

    const removedClasses = selected.classes.filter((c) => !classes.includes(c));
    const affectedGroups = selected.groups.filter((g) => g.classe !== "Toutes" && removedClasses.includes(g.classe));
    if (affectedGroups.length > 0) {
      setEditError(
        `Impossible : ${affectedGroups.map((g) => `${g.label} (${g.classe})`).join(", ")} ${
          affectedGroups.length > 1 ? "sont encore affectés" : "est encore affecté"
        } à une classe retirée. Réaffectez-les d'abord depuis Affectations.`
      );
      return;
    }

    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === selected.code
          ? {
              ...e,
              name: ecueForm.name,
              teacher: ecueForm.teacher,
              classes,
              semester: ecueForm.semester,
              credits: Number(ecueForm.credits) || 0,
              hours: Number(ecueForm.hours) || 0,
              progress: reconcileProgress(e.progress, classes),
            }
          : e
      )
    );
    if (!classes.includes(effectiveClasse)) setSelectedClasse(classes[0]);
    setEditOpen(false);
  };

  const submitChapter = () => {
    if (!selected || !chapterForm.title) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === selected.code
          ? {
              ...e,
              syllabus: [
                ...e.syllabus,
                { title: chapterForm.title, hours: Number(chapterForm.hours) || 0, description: chapterForm.description },
              ],
              progress: e.progress.map((p) => ({
                ...p,
                doneHours: { ...p.doneHours, [chapterForm.title]: 0 },
              })),
            }
          : e
      )
    );
    setChapterOpen(false);
    setChapterForm(emptyChapter);
  };

  const toggleValidated = () => {
    if (!selected) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === selected.code
          ? { ...e, progress: e.progress.map((p) => (p.level === effectiveClasse ? { ...p, validated: true } : p)) }
          : e
      )
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Programmes &amp; ECUE</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Gérez les unités d&apos;enseignement, les syllabus et les répartitions de crédits.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
        >
          <Plus size={16} /> Créer un ECUE
        </button>
      </div>

      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="ECUE actifs" value={String(filtered.length)} icon={BookOpen} tone="blue" />
        <StatCard
          label="Crédits cumulés"
          value={String(filtered.reduce((sum, e) => sum + e.credits, 0))}
          icon={GraduationCap}
          tone="purple"
        />
        <StatCard
          label="Heures programmées"
          value={String(filtered.reduce((sum, e) => sum + e.hours, 0))}
          suffix="h"
          icon={Clock}
          tone="teal"
        />
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] gap-4">
        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <div className="flex gap-2">
              {DEPARTMENTS.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => {
                    setDepartment(dept);
                    const first = ecuePrograms.find((e) => e.department === dept);
                    selectEcue(first?.code ?? null);
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    department === dept
                      ? "bg-accent text-white"
                      : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={exportEcues}
                className="flex items-center gap-2 rounded-full border border-border px-3 py-2 text-sm font-medium text-ink hover:bg-ink/[0.04]"
              >
                <Download size={14} /> Exporter
              </button>
            </div>
          </div>

          <table className="data-table mt-6 w-full text-left text-sm">
            <thead>
              <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 py-3 font-medium">Nom ECUE</th>
                <th className="px-6 py-3 font-medium">Responsable</th>
                <th className="px-6 py-3 font-medium">Classes</th>
                <th className="px-6 py-3 font-medium">Semestre</th>
                <th className="px-6 py-3 text-right font-medium">Crédits</th>
                <th className="px-6 py-3 text-right font-medium">Heures</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ecue) => {
                const allValidated = ecue.progress.every((p) => p.validated);
                const someValidated = ecue.progress.some((p) => p.validated);
                return (
                  <tr
                    key={ecue.code}
                    onClick={() => selectEcue(ecue.code)}
                    className={`cursor-pointer border-t border-line transition-colors ${
                      selectedCode === ecue.code ? "bg-accent-soft/60" : "hover:bg-paper"
                    }`}
                  >
                    <td className="px-6 py-4">
                      <p className="flex items-center gap-2 font-medium text-ink">
                        {ecue.name}
                        {allValidated && (
                          <span className="rounded-full bg-success-soft px-1.5 py-0.5 text-[10px] font-medium text-success">
                            Validé
                          </span>
                        )}
                        {!allValidated && someValidated && (
                          <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">
                            Partiellement validé
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-ink-muted">{ecue.code}</p>
                    </td>
                    <td className="px-6 py-4 text-ink">{ecue.teacher}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {ecue.classes.map((c) => (
                          <Badge key={c} tone="neutral">
                            {c}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-ink-muted">{semesterLabel(ecue.classes[0] ?? "", ecue.semester)}</td>
                    <td className="px-6 py-4 text-right text-ink">{ecue.credits}</td>
                    <td className="px-6 py-4 text-right text-ink">{ecue.hours}h</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        {selected && selectedProgress && (
          <Card className="flex flex-col gap-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{selected.code}</p>
                <h2 className="font-display text-xl font-medium text-ink">{selected.name}</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Responsable : {selected.teacher} · {semesterLabel(selected.classes[0] ?? "", selected.semester)} ·{" "}
                  {selected.hours} Heures
                  {selected.classes.length > 1 && " · Mutualisée entre plusieurs classes"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => selectEcue(null)}
                className="text-ink-muted hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>

            {selected.classes.length > 1 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
                  Avancement pour la classe
                </p>
                <div className="flex flex-wrap gap-2">
                  {selected.classes.map((c) => {
                    const p = selected.progress.find((pr) => pr.level === c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedClasse(c)}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                          effectiveClasse === c
                            ? "bg-accent text-white"
                            : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                        }`}
                      >
                        {c}
                        {p?.validated && <Check size={11} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="mb-3 text-sm font-semibold text-ink">Groupes &amp; Intervenants</p>
              <div className="flex flex-col gap-2">
                {selected.groups
                  .filter((g) => g.classe === effectiveClasse || g.classe === "Toutes")
                  .map((group) => (
                    <div
                      key={group.label}
                      className="flex items-center justify-between rounded-xl border border-border bg-paper px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <Badge tone="neutral">{group.type}</Badge>
                        <div>
                          <p className="text-sm font-medium text-ink">{group.label}</p>
                          <p className="text-xs text-ink-muted">{group.teacher} · {group.studentsCount} étudiants</p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-ink-muted">{group.hours}h</span>
                    </div>
                  ))}
                {selected.groups.filter((g) => g.classe === effectiveClasse || g.classe === "Toutes").length === 0 && (
                  <p className="text-sm text-ink-muted">Aucun groupe défini — gérer depuis Affectations.</p>
                )}
              </div>
            </div>

            <div>
              <p className="mb-3 text-sm font-semibold text-ink">
                Syllabus &amp; Chapitres <span className="font-normal text-ink-muted">— {effectiveClasse}</span>
              </p>
              <div className="flex flex-col gap-3 border-l-2 border-line pl-4">
                {selected.syllabus.map((chapter) => {
                  const done = selectedProgress.doneHours[chapter.title] ?? 0;
                  return (
                    <div
                      key={chapter.title}
                      className="rounded-xl border border-border bg-paper p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-ink">{chapter.title}</p>
                        <span className="shrink-0 rounded-md bg-surface px-2 py-0.5 text-xs font-medium text-ink-muted">
                          {chapter.hours}h
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">{chapter.description}</p>
                      <p className="mt-2 text-xs font-medium text-ink-muted">
                        {done}h / {chapter.hours}h réalisées
                      </p>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border">
                        <div
                          className={`h-full rounded-full ${
                            done >= chapter.hours ? "bg-success" : done > 0 ? "bg-warning" : "bg-ink-muted"
                          }`}
                          style={{ width: `${Math.min(100, (done / chapter.hours) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {selected.syllabus.length === 0 && (
                  <p className="text-sm text-ink-muted">Aucun chapitre défini pour le moment.</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setChapterOpen(true)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm font-medium text-ink-muted hover:border-accent/40 hover:text-accent"
              >
                <PlusCircle size={16} /> Ajouter un Chapitre
              </button>
            </div>

            <div className="mt-auto flex gap-3 border-t border-line pt-4">
              <button
                type="button"
                onClick={openEdit}
                className="flex-1 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
              >
                Éditer ECUE
              </button>
              {selectedProgress.validated ? (
                <div className="flex flex-1 items-center justify-center">
                  <Badge tone="success">
                    <Check size={14} /> Validé pour {effectiveClasse}
                  </Badge>
                </div>
              ) : selected.syllabus.length > 0 &&
                selected.syllabus.every((c) => (selectedProgress.doneHours[c.title] ?? 0) >= c.hours) ? (
                <button
                  type="button"
                  onClick={toggleValidated}
                  className="flex-1 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
                >
                  Valider pour {effectiveClasse}
                </button>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-1 rounded-full border border-dashed border-line px-4 py-2.5 text-center">
                  <span className="text-xs font-medium text-ink-muted">
                    Validation impossible —{" "}
                    {selected.syllabus
                      .reduce((sum, c) => sum + Math.max(0, c.hours - (selectedProgress.doneHours[c.title] ?? 0)), 0)
                      .toFixed(1)}
                    h restantes ({effectiveClasse})
                  </span>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Créer un ECUE" description={department}>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Code (généré automatiquement)">
            <p className={`${inputClasses} tabular text-ink-muted`}>
              {generateEcueCode(department, ecueForm.classes, ecuePrograms)}
            </p>
          </FormField>
          <FormField label="Classes (séparées par virgule)">
            <input
              value={ecueForm.classes}
              onChange={(e) => setEcueForm({ ...ecueForm, classes: e.target.value })}
              className={inputClasses}
              placeholder="Ex : M2 GL, M2 RT"
            />
          </FormField>
          <FormField label="Nom de l'ECUE">
            <input
              value={ecueForm.name}
              onChange={(e) => setEcueForm({ ...ecueForm, name: e.target.value })}
              className={`${inputClasses} col-span-2`}
            />
          </FormField>
          <FormField label="Responsable">
            <input
              value={ecueForm.teacher}
              onChange={(e) => setEcueForm({ ...ecueForm, teacher: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Semestre">
            <Select
              value={ecueForm.semester}
              onChange={(v) => setEcueForm({ ...ecueForm, semester: v as Ecue["semester"] })}
              options={SEMESTERS.map((s) => ({ value: s, label: semesterLabel(parseClasses(ecueForm.classes)[0] ?? "", s) }))}
            />
          </FormField>
          <FormField label="Crédits">
            <input
              type="number"
              value={ecueForm.credits}
              onChange={(e) => setEcueForm({ ...ecueForm, credits: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Heures">
            <input
              type="number"
              value={ecueForm.hours}
              onChange={(e) => setEcueForm({ ...ecueForm, hours: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setCreateOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitCreate}>Créer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Éditer l'ECUE" description={selected?.code}>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Nom de l'ECUE">
            <input
              value={ecueForm.name}
              onChange={(e) => setEcueForm({ ...ecueForm, name: e.target.value })}
              className={`${inputClasses} col-span-2`}
            />
          </FormField>
          <FormField label="Classes (séparées par virgule)">
            <input
              value={ecueForm.classes}
              onChange={(e) => {
                setEcueForm({ ...ecueForm, classes: e.target.value });
                if (editError) setEditError(null);
              }}
              className={`${inputClasses} ${editError ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
          </FormField>
          <FormField label="Responsable">
            <input
              value={ecueForm.teacher}
              onChange={(e) => setEcueForm({ ...ecueForm, teacher: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Semestre">
            <Select
              value={ecueForm.semester}
              onChange={(v) => setEcueForm({ ...ecueForm, semester: v as Ecue["semester"] })}
              options={SEMESTERS.map((s) => ({ value: s, label: semesterLabel(parseClasses(ecueForm.classes)[0] ?? "", s) }))}
            />
          </FormField>
          <FormField label="Crédits">
            <input
              type="number"
              value={ecueForm.credits}
              onChange={(e) => setEcueForm({ ...ecueForm, credits: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Heures">
            <input
              type="number"
              value={ecueForm.hours}
              onChange={(e) => setEcueForm({ ...ecueForm, hours: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        {editError && (
          <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{editError}</p>
        )}
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setEditOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitEdit}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={chapterOpen}
        onClose={() => setChapterOpen(false)}
        title="Ajouter un chapitre"
        description={selected ? `${selected.name} — s'applique à toutes les classes de cette ECUE` : undefined}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Titre">
            <input
              value={chapterForm.title}
              onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })}
              className={inputClasses}
              placeholder="Ex : Chapitre 4 : Programmation Dynamique"
            />
          </FormField>
          <FormField label="Heures prévues">
            <input
              type="number"
              value={chapterForm.hours}
              onChange={(e) => setChapterForm({ ...chapterForm, hours: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Description">
            <textarea
              rows={3}
              value={chapterForm.description}
              onChange={(e) => setChapterForm({ ...chapterForm, description: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setChapterOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitChapter}>Ajouter</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
