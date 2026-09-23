"use client";

import { useState } from "react";
import { Building2, Pencil, Plus, Users, GraduationCap, Layers, BookOpen } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ToneBadge, TONE_COLORS, TONE_ROTATION } from "@/components/ui/ToneBadge";
import { Modal, FormField, inputClasses, ModalButton, ModalFooter } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import {
  departmentClassCount,
  departmentStudentCount,
  cycleBreakdown,
  NIVEAUX,
  NIVEAU_LABEL,
  type Department,
  type Niveau,
} from "@/lib/mock-data";
import { useSharedDepartments } from "@/lib/shared-departments";

const emptyDepartment = { name: "" };
const emptyParcours = { name: "" };
const STOPWORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "d", "l"]);

/** Initiales des mots significatifs du nom (accents et connecteurs ignorés) —
 * ex. "Réseaux & Télécoms" → "RT", "Développement & Architecture Logicielle" → "DAL". */
function initials(name: string): string {
  return name
    .split(/[\s&]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !STOPWORDS.has(w.toLowerCase()))
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Code toujours dérivé du nom, jamais saisi — désambiguïsé par un suffixe
 * numérique en cas de collision plutôt que laissé à la saisie manuelle. */
function generateCode(name: string, taken: Set<string>, prefix = "", fallback = "XX"): string {
  const base = `${prefix}${initials(name) || fallback}`;
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

export default function DepartementsPage() {
  const { departments, update: setDepartments } = useSharedDepartments();

  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState(emptyDepartment);
  const [open, setOpen] = useState(false);
  const [formErrors, setFormErrors] = useState<{ name?: boolean }>({});

  const [parcoursModalFor, setParcoursModalFor] = useState<string | null>(null);
  const [parcoursForm, setParcoursForm] = useState(emptyParcours);
  const [parcoursErrors, setParcoursErrors] = useState<{ name?: boolean }>({});

  const [classModalFor, setClassModalFor] = useState<{ department: string; parcours: string } | null>(null);
  const [className, setClassName] = useState("");
  const [classNiveau, setClassNiveau] = useState<Niveau | "">("");
  const [classNameError, setClassNameError] = useState(false);
  const [classNiveauError, setClassNiveauError] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyDepartment);
    setFormErrors({});
    setOpen(true);
  };

  const openEdit = (department: Department) => {
    setEditing(department);
    setForm({ name: department.name });
    setFormErrors({});
    setOpen(true);
  };

  const saveDepartment = () => {
    const nextErrors = { name: !form.name.trim() };
    setFormErrors(nextErrors);
    if (nextErrors.name) return;
    if (editing) {
      // Le code ne change pas au renommage — il a été fixé à la création et
      // reste la clé stable référencée ailleurs (ECUE, emploi du temps).
      setDepartments((current) =>
        current.map((department) =>
          department.name === editing.name ? { ...department, name: form.name.trim() } : department
        )
      );
    } else {
      const taken = new Set(departments.map((d) => d.code.split(" ")[0]));
      const code = generateCode(form.name.trim(), taken, "", "DP");
      setDepartments((current) => [...current, { name: form.name.trim(), code, attendance: "—", parcours: [] }]);
    }
    setOpen(false);
  };

  const openAddParcours = (departmentName: string) => {
    setParcoursForm(emptyParcours);
    setParcoursErrors({});
    setParcoursModalFor(departmentName);
  };

  const saveParcours = () => {
    if (!parcoursModalFor) return;
    const nextErrors = { name: !parcoursForm.name.trim() };
    setParcoursErrors(nextErrors);
    if (nextErrors.name) return;
    const parentDept = departments.find((d) => d.name === parcoursModalFor);
    const prefix = `${parentDept?.code.split(" ")[0] ?? ""}-`;
    const taken = new Set((parentDept?.parcours ?? []).map((p) => p.code));
    const code = generateCode(parcoursForm.name.trim(), taken, prefix, "PX");
    setDepartments((current) =>
      current.map((department) =>
        department.name === parcoursModalFor
          ? {
              ...department,
              parcours: [
                ...department.parcours,
                { name: parcoursForm.name.trim(), code, classes: [] },
              ],
            }
          : department
      )
    );
    setParcoursModalFor(null);
  };

  const openAddClass = (departmentName: string, parcoursName: string) => {
    setClassName("");
    setClassNiveau("");
    setClassNameError(false);
    setClassNiveauError(false);
    setClassModalFor({ department: departmentName, parcours: parcoursName });
  };

  const saveClass = () => {
    if (!classModalFor) return;
    const nextNameError = !className.trim();
    const nextNiveauError = !classNiveau;
    setClassNameError(nextNameError);
    setClassNiveauError(nextNiveauError);
    if (nextNameError || nextNiveauError) return;
    setDepartments((current) =>
      current.map((department) =>
        department.name !== classModalFor.department
          ? department
          : {
              ...department,
              parcours: department.parcours.map((parcours) =>
                parcours.name !== classModalFor.parcours
                  ? parcours
                  : {
                      ...parcours,
                      classes: [
                        ...parcours.classes,
                        { name: className.trim(), niveau: classNiveau as Niveau, students: 0 },
                      ],
                    }
              ),
            }
      )
    );
    setClassModalFor(null);
  };

  const deptCodePreview = editing
    ? editing.code
    : generateCode(form.name, new Set(departments.map((d) => d.code.split(" ")[0])), "", "DP");

  const parcoursParentDept = departments.find((d) => d.name === parcoursModalFor);
  const parcoursCodePreview = generateCode(
    parcoursForm.name,
    new Set((parcoursParentDept?.parcours ?? []).map((p) => p.code)),
    `${parcoursParentDept?.code.split(" ")[0] ?? ""}-`,
    "PX"
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-accent">Direction pédagogique</p>
          <h1 className="mt-1 font-display text-2xl font-medium text-ink">Départements</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Créez et organisez la structure académique de l&apos;établissement : départements, parcours et classes.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
        >
          <Plus size={16} /> Nouveau département
        </button>
      </div>

      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Parcours"
          value={String(departments.reduce((sum, d) => sum + d.parcours.length, 0))}
          icon={Layers}
          tone="accent"
        />
        <StatCard
          label="Classes"
          value={String(departments.reduce((sum, d) => sum + departmentClassCount(d), 0))}
          icon={GraduationCap}
          tone="accent"
        />
        <StatCard
          label="Étudiants"
          value={String(departments.reduce((sum, d) => sum + departmentStudentCount(d), 0))}
          icon={Users}
          tone="accent"
        />
      </div>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <BookOpen size={16} className="text-ink-muted" />
          <p className="text-sm font-semibold text-ink">Répartition par Cycle (Système LMD)</p>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line">
          {(Object.entries(cycleBreakdown(departments)) as [string, number][]).map(([cycle, count]) => (
            <div key={cycle} className="px-4 first:pl-0">
              <p className="font-display text-2xl font-medium text-ink">{count}</p>
              <p className="text-sm text-ink-muted">{cycle}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {departments.map((department, i) => {
          const tone = TONE_ROTATION[i % TONE_ROTATION.length];
          const toneFg = TONE_COLORS[tone].fg;
          return (
          <Card
            key={department.name}
            className="flex flex-col gap-5 rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <ToneBadge icon={Building2} tone={tone} size={20} />
                <div>
                  <h2 className="font-semibold text-ink">{department.name}</h2>
                  <p className="mt-0.5 text-sm text-ink-muted">{department.code}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openEdit(department)}
                className="rounded-xl p-2 text-ink-muted hover:bg-accent-soft hover:text-accent"
                aria-label={`Modifier ${department.name}`}
              >
                <Pencil size={16} />
              </button>
            </div>

            <div className="grid grid-cols-3 border-t border-line pt-4 text-sm">
              <div>
                <p className="text-xl font-semibold text-ink">{department.parcours.length}</p>
                <p className="text-ink-muted">Parcours</p>
              </div>
              <div className="border-l border-line pl-4">
                <p className="text-xl font-semibold text-ink">{departmentClassCount(department)}</p>
                <p className="text-ink-muted">Classes</p>
              </div>
              <div className="border-l border-line pl-4">
                <p className="flex items-center gap-1 text-xl font-semibold text-ink">
                  <Users size={16} style={{ color: toneFg }} />
                  {departmentStudentCount(department)}
                </p>
                <p className="text-ink-muted">Étudiants</p>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-line pt-4">
              {department.parcours.map((parcours) => (
                <div key={parcours.name} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <GraduationCap size={14} className="text-ink-muted" />
                      <span className="font-medium text-ink">{parcours.name}</span>
                      <span className="text-xs text-ink-muted">{parcours.code}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddClass(department.name, parcours.name)}
                      className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                    >
                      <Plus size={12} /> Classe
                    </button>
                  </div>
                  {parcours.classes.length > 0 ? (
                    <ul className="flex flex-col gap-1.5 pl-6">
                      {parcours.classes.map((cls) => (
                        <li key={cls.name} className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2 text-ink">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneFg }} />
                            {cls.name}
                            <span className="rounded-md bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                              {cls.niveau}
                            </span>
                          </span>
                          <span className="text-xs text-ink-muted">{cls.students} Étudiants</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="pl-6 text-xs text-ink-muted/70">Aucune classe pour ce parcours.</p>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={() => openAddParcours(department.name)}
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2.5 text-sm font-medium text-ink-muted hover:border-accent/40 hover:text-accent"
              >
                <Plus size={14} /> Ajouter un parcours
              </button>
            </div>
          </Card>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Modifier le département" : "Nouveau département"}>
        <div className="flex flex-col gap-4">
          <FormField label="Nom">
            <input
              value={form.name}
              onChange={(event) => {
                setForm({ ...form, name: event.target.value });
                if (formErrors.name) setFormErrors({ ...formErrors, name: false });
              }}
              className={`${inputClasses} ${formErrors.name ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex. Génie Civil"
            />
            {formErrors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Code (généré automatiquement)">
            <p className={`${inputClasses} tabular text-ink-muted`}>{deptCodePreview}</p>
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={saveDepartment}>{editing ? "Enregistrer" : "Créer"}</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={parcoursModalFor !== null}
        onClose={() => setParcoursModalFor(null)}
        title="Nouveau parcours"
        description={parcoursModalFor ?? undefined}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Nom du parcours">
            <input
              value={parcoursForm.name}
              onChange={(event) => {
                setParcoursForm({ ...parcoursForm, name: event.target.value });
                if (parcoursErrors.name) setParcoursErrors({ ...parcoursErrors, name: false });
              }}
              className={`${inputClasses} ${parcoursErrors.name ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex. Développement & Architecture Logicielle"
            />
            {parcoursErrors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Code (généré automatiquement)">
            <p className={`${inputClasses} tabular text-ink-muted`}>{parcoursCodePreview}</p>
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setParcoursModalFor(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={saveParcours}>Créer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={classModalFor !== null}
        onClose={() => setClassModalFor(null)}
        title="Nouvelle classe"
        description={classModalFor ? `${classModalFor.department} — ${classModalFor.parcours}` : undefined}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Niveau (LMD)">
            <Select
              value={classNiveau}
              onChange={(v) => {
                setClassNiveau(v as Niveau);
                if (classNiveauError) setClassNiveauError(false);
              }}
              error={classNiveauError}
              placeholder="Sélectionner un niveau..."
              options={NIVEAUX.map((n) => ({ value: n, label: NIVEAU_LABEL[n] }))}
            />
            {classNiveauError && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Nom de la classe">
            <input
              value={className}
              onChange={(event) => {
                setClassName(event.target.value);
                if (classNameError) setClassNameError(false);
              }}
              className={`${inputClasses} ${classNameError ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex. L3 GL (C)"
            />
            {classNameError && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setClassModalFor(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={saveClass}>Créer</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
