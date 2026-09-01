"use client";

import { useState } from "react";
import { Users, GraduationCap, ArrowRightLeft, Check, AlertTriangle, Archive, UserPlus, Plus, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatCard } from "@/components/ui/StatCard";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import {
  ecuePrograms as initialEcuePrograms,
  teacherRoster as initialTeacherRoster,
  academicYears,
  ecueProgramsArchive,
  type EcueGroup,
} from "@/lib/mock-data";

const REAL_DEPARTMENTS = ["Génie Logiciel", "Réseaux & Télécoms"];
const DEPARTMENTS = ["Tous", ...REAL_DEPARTMENTS];
const SEMESTERS = ["Tous", "S1", "S2"] as const;
const GROUP_TYPES: EcueGroup["type"][] = ["CM", "TD", "TP"];
const STATUTS = ["Permanent", "Vacataire"] as const;

type Ecue = (typeof initialEcuePrograms)[number];

const emptyTeacherForm = { name: "", department: REAL_DEPARTMENTS[0], statut: STATUTS[0] as (typeof STATUTS)[number], serviceDu: "192" };
const emptyGroupForm = { ecueCode: "", classe: "", type: GROUP_TYPES[0] as EcueGroup["type"], label: "", teacher: "", studentsCount: "", hours: "" };

// Le statut d'un groupe reflète l'avancement de SA classe : une ECUE mutualisée
// entre deux classes peut être validée pour l'une et encore en cours pour l'autre.
function classStatus(ecue: Ecue, classe: string) {
  const totalHours = ecue.syllabus.reduce((sum, c) => sum + c.hours, 0) || ecue.hours;
  if (classe === "Toutes") {
    const allValidated = ecue.progress.every((p) => p.validated);
    if (allValidated) return { label: "Validé (toutes classes)", tone: "success" as const };
    const anyProgress = ecue.progress.some((p) => Object.values(p.doneHours).some((h) => h > 0));
    return anyProgress
      ? { label: "En cours (classes multiples)", tone: "warning" as const }
      : { label: "Pas commencé", tone: "neutral" as const };
  }
  const progress = ecue.progress.find((p) => p.level === classe);
  if (!progress) return { label: "—", tone: "neutral" as const };
  const doneHours = ecue.syllabus.reduce((sum, c) => sum + (progress.doneHours[c.title] ?? 0), 0);
  if (progress.validated) return { label: "Validé", tone: "success" as const };
  if (doneHours >= totalHours && totalHours > 0) return { label: "Prêt à valider", tone: "accent" as const };
  if (doneHours === 0) return { label: "Pas commencé", tone: "neutral" as const };
  return { label: "En cours", tone: "warning" as const };
}

export default function AffectationsPage() {
  const [ecuePrograms, setEcuePrograms] = useState<Ecue[]>(initialEcuePrograms);
  const [department, setDepartment] = useState<(typeof DEPARTMENTS)[number]>("Tous");
  const [semester, setSemester] = useState<(typeof SEMESTERS)[number]>("Tous");
  const [year, setYear] = useState<(typeof academicYears)[number]>(academicYears[0]);

  const [editGroupOpen, setEditGroupOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<{ ecueCode: string; originalLabel: string } | null>(null);
  const [editForm, setEditForm] = useState({
    label: "",
    type: GROUP_TYPES[0] as EcueGroup["type"],
    teacher: "",
    studentsCount: "",
    hours: "",
  });
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<{ ecueCode: string; label: string } | null>(null);
  const [deleteTeacherTarget, setDeleteTeacherTarget] = useState<string | null>(null);
  const [editErrors, setEditErrors] = useState<{ label?: boolean; teacher?: boolean }>({});
  const [teacherErrors, setTeacherErrors] = useState<{ name?: boolean; duplicate?: boolean }>({});
  const [groupErrors, setGroupErrors] = useState<{ label?: boolean; teacher?: boolean }>({});

  const [detailTeacher, setDetailTeacher] = useState<string | null>(null);

  const [teacherRoster, setTeacherRoster] = useState(initialTeacherRoster);
  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [teacherForm, setTeacherForm] = useState(emptyTeacherForm);

  const [addGroupOpen, setAddGroupOpen] = useState(false);
  const [groupForm, setGroupForm] = useState(emptyGroupForm);

  const isArchived = year !== academicYears[0];

  const filtered = ecuePrograms.filter(
    (e) =>
      (department === "Tous" || e.department === department) &&
      (semester === "Tous" || e.semester === semester)
  );

  const archiveRows = (ecueProgramsArchive[year] ?? []).filter(
    (e) =>
      (department === "Tous" || e.department === department) &&
      (semester === "Tous" || e.semester === semester)
  );

  const workload = teacherRoster.map((t) => {
    const hours = ecuePrograms.reduce(
      (sum, e) => sum + e.groups.filter((g) => g.teacher === t.name).reduce((s, g) => s + g.hours, 0),
      0
    );
    const groupCount = ecuePrograms.reduce(
      (sum, e) => sum + e.groups.filter((g) => g.teacher === t.name).length,
      0
    );
    return { ...t, hours, groupCount, overloaded: hours > t.serviceDu };
  });

  const rows = filtered.flatMap((ecue) =>
    ecue.groups.map((group) => ({ ecue, group }))
  );

  const openEditGroup = (ecueCode: string, group: EcueGroup) => {
    setEditTarget({ ecueCode, originalLabel: group.label });
    setEditForm({
      label: group.label,
      type: group.type,
      teacher: group.teacher,
      studentsCount: String(group.studentsCount),
      hours: String(group.hours),
    });
    setEditErrors({});
    setEditGroupOpen(true);
  };

  const confirmEditGroup = () => {
    if (!editTarget) return;
    const nextErrors = { label: !editForm.label.trim(), teacher: !editForm.teacher };
    setEditErrors(nextErrors);
    if (nextErrors.label || nextErrors.teacher) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === editTarget.ecueCode
          ? {
              ...e,
              groups: e.groups.map((g) =>
                g.label === editTarget.originalLabel
                  ? {
                      ...g,
                      label: editForm.label.trim(),
                      type: editForm.type,
                      teacher: editForm.teacher,
                      studentsCount: Number(editForm.studentsCount) || 0,
                      hours: Number(editForm.hours) || 0,
                    }
                  : g
              ),
            }
          : e
      )
    );
    setEditGroupOpen(false);
  };

  const confirmDeleteGroup = () => {
    if (!deleteGroupTarget) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === deleteGroupTarget.ecueCode
          ? { ...e, groups: e.groups.filter((g) => g.label !== deleteGroupTarget.label) }
          : e
      )
    );
    setDeleteGroupTarget(null);
  };

  const confirmDeleteTeacher = () => {
    if (!deleteTeacherTarget) return;
    setTeacherRoster((prev) => prev.filter((t) => t.name !== deleteTeacherTarget));
    setDeleteTeacherTarget(null);
  };

  const openAddTeacher = () => {
    setTeacherForm(emptyTeacherForm);
    setTeacherErrors({});
    setAddTeacherOpen(true);
  };

  const submitAddTeacher = () => {
    if (!teacherForm.name.trim()) {
      setTeacherErrors({ name: true });
      return;
    }
    if (teacherRoster.some((t) => t.name === teacherForm.name.trim())) {
      setTeacherErrors({ duplicate: true });
      return;
    }
    setTeacherErrors({});
    setTeacherRoster((prev) => [
      ...prev,
      {
        name: teacherForm.name.trim(),
        department: teacherForm.department,
        statut: teacherForm.statut,
        serviceDu: Number(teacherForm.serviceDu) || 0,
      },
    ]);
    setAddTeacherOpen(false);
  };

  const openAddGroup = () => {
    const firstEcue = ecuePrograms[0];
    setGroupForm({ ...emptyGroupForm, ecueCode: firstEcue?.code ?? "", classe: firstEcue?.classes[0] ?? "" });
    setGroupErrors({});
    setAddGroupOpen(true);
  };

  const submitAddGroup = () => {
    if (!groupForm.ecueCode || !groupForm.classe) return;
    const nextErrors = { label: !groupForm.label.trim(), teacher: !groupForm.teacher };
    setGroupErrors(nextErrors);
    if (nextErrors.label || nextErrors.teacher) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === groupForm.ecueCode
          ? {
              ...e,
              groups: [
                ...e.groups,
                {
                  label: groupForm.label.trim(),
                  type: groupForm.type,
                  teacher: groupForm.teacher,
                  studentsCount: Number(groupForm.studentsCount) || 0,
                  hours: Number(groupForm.hours) || 0,
                  classe: groupForm.classe,
                },
              ],
            }
          : e
      )
    );
    setAddGroupOpen(false);
  };

  const groupFormEcue = ecuePrograms.find((e) => e.code === groupForm.ecueCode);
  const groupFormRoster = groupFormEcue ? teacherRoster.filter((t) => t.department === groupFormEcue.department) : teacherRoster;

  const targetEcue = ecuePrograms.find((e) => e.code === editTarget?.ecueCode);
  const roster = targetEcue ? teacherRoster.filter((t) => t.department === targetEcue.department) : teacherRoster;
  const originalGroup = targetEcue?.groups.find((g) => g.label === editTarget?.originalLabel);
  const candidate = teacherRoster.find((t) => t.name === editForm.teacher);
  const candidateProjectedHours = candidate
    ? workload.find((w) => w.name === candidate.name)!.hours -
      (originalGroup?.teacher === candidate.name ? originalGroup.hours : 0) +
      (Number(editForm.hours) || 0)
    : 0;

  const noTeacherGroups = ecuePrograms.reduce(
    (sum, e) => sum + e.groups.filter((g) => !g.teacher || g.teacher === "À assigner").length,
    0
  );

  const teacherAssignments = detailTeacher
    ? ecuePrograms.flatMap((e) =>
        e.groups
          .filter((g) => g.teacher === detailTeacher)
          .map((g) => ({
            ecueCode: e.code,
            ecueName: e.name,
            level: g.classe === "Toutes" ? e.classes.join(" + ") : g.classe,
            semester: e.semester,
            group: g,
          }))
      )
    : [];
  const teacherClasses = Array.from(new Set(teacherAssignments.map((a) => a.level)));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Affectations Pédagogiques</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Vue d&apos;ensemble Enseignant · ECUE · Groupe · Semestre — la Direction affecte et
            réaffecte chaque intervenant, arbitre la charge de service, et garde un historique par
            année académique.
          </p>
        </div>
        <div className="flex flex-col items-end gap-3">
          <div className="flex gap-2">
            {academicYears.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYear(y)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                  year === y ? "bg-accent text-white" : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                }`}
              >
                {y !== academicYears[0] && <Archive size={12} />}
                {y}
              </button>
            ))}
          </div>
          {!isArchived && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={openAddTeacher}
                className="flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/90"
              >
                <UserPlus size={16} /> Ajouter un enseignant
              </button>
              <button
                type="button"
                onClick={openAddGroup}
                className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
              >
                <Plus size={16} /> Nouvelle affectation
              </button>
            </div>
          )}
        </div>
      </div>

      {isArchived ? (
        <>
          <Card className="flex items-center gap-3 border-warning/30 bg-warning-soft/40">
            <Archive size={16} className="text-warning" />
            <p className="text-sm text-ink">
              Année <span className="font-semibold">{year}</span> archivée — lecture seule. Les
              affectations et volumes horaires sont figés à la clôture de l&apos;année.
            </p>
          </Card>

          <Card className="p-0">
            <table className="data-table w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-6 py-3 font-medium">ECUE</th>
                  <th className="px-6 py-3 font-medium">Classe</th>
                  <th className="px-6 py-3 font-medium">Semestre</th>
                  <th className="px-6 py-3 font-medium">Responsable</th>
                  <th className="px-6 py-3 text-right font-medium">Heures Réalisées</th>
                </tr>
              </thead>
              <tbody>
                {archiveRows.map((e) => (
                  <tr key={e.code} className="border-t border-line">
                    <td className="px-6 py-4">
                      <p className="font-medium text-ink">{e.name}</p>
                      <p className="text-xs text-ink-muted">{e.code}</p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge tone="neutral">{e.level}</Badge>
                    </td>
                    <td className="px-6 py-4 text-ink-muted">{e.semester}</td>
                    <td className="px-6 py-4 text-ink">{e.teacher}</td>
                    <td className="px-6 py-4 text-right text-ink">
                      {e.doneHours}h / {e.hours}h
                    </td>
                  </tr>
                ))}
                {archiveRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-sm text-ink-muted">
                      Aucune archive pour ce filtre.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>
        </>
      ) : (
        <>
          <div className="stagger-in grid grid-cols-3 gap-4">
            <StatCard label="ECUE Programmées" value={String(ecuePrograms.length)} icon={GraduationCap} />
            <StatCard label="Enseignants Mobilisés" value={String(workload.filter((t) => t.groupCount > 0).length)} icon={Users} />
            <StatCard label="Groupes Sans Enseignant" value={String(noTeacherGroups)} icon={ArrowRightLeft} tone="danger" />
          </div>

          <div className="grid grid-cols-[1.5fr_1fr] gap-4">
            <Card className="p-0">
              <div className="flex items-center justify-between px-6 pt-6">
                <div className="flex gap-2">
                  {DEPARTMENTS.map((dept) => (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setDepartment(dept)}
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
                <div className="flex items-center gap-2">
                  {SEMESTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSemester(s)}
                      className={`rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                        semester === s
                          ? "bg-accent text-white"
                          : "border border-border text-ink-muted hover:bg-ink/[0.04]"
                      }`}
                    >
                      {s === "Tous" ? "Tous semestres" : s}
                    </button>
                  ))}
                </div>
              </div>

              <table className="data-table mt-6 w-full text-left text-sm">
                <thead>
                  <tr className="border-t border-line text-xs uppercase tracking-wide text-ink-muted">
                    <th className="px-6 py-3 font-medium">ECUE</th>
                    <th className="px-6 py-3 font-medium">Groupe</th>
                    <th className="px-6 py-3 font-medium">Semestre</th>
                    <th className="px-6 py-3 font-medium">Enseignant</th>
                    <th className="px-6 py-3 font-medium">Statut ECUE</th>
                    <th className="px-6 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ ecue, group }) => {
                    const status = classStatus(ecue, group.classe);
                    const classeLabel = group.classe === "Toutes" ? ecue.classes.join(" + ") : group.classe;
                    return (
                      <tr key={`${ecue.code}-${group.label}`} className="border-t border-line hover:bg-paper">
                        <td className="px-6 py-4">
                          <p className="font-medium text-ink">{ecue.name}</p>
                          <p className="text-xs text-ink-muted">{ecue.code} · {classeLabel}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Badge tone="neutral">{group.type}</Badge>{" "}
                          <span className="text-ink-muted">{group.label}</span>
                        </td>
                        <td className="px-6 py-4 text-ink-muted">{ecue.semester}</td>
                        <td className="px-6 py-4 text-ink">{group.teacher || "À assigner"}</td>
                        <td className="px-6 py-4">
                          <Badge tone={status.tone}>
                            {status.tone === "success" && <Check size={12} />}
                            {status.label}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEditGroup(ecue.code, group)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                            >
                              <Pencil size={12} /> Modifier
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteGroupTarget({ ecueCode: ecue.code, label: group.label })}
                              aria-label="Supprimer le groupe"
                              className="inline-flex items-center justify-center rounded-full border border-border p-1.5 text-danger hover:bg-danger-soft"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-sm text-ink-muted">
                        Aucun groupe pour ce filtre.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card>

            <Card className="flex flex-col gap-4">
              <p className="text-sm font-semibold text-ink">Charge par Enseignant</p>
              <div className="flex flex-col gap-3">
                {workload.map((t) => (
                  <div
                    key={t.name}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailTeacher(t.name)}
                    onKeyDown={(e) => e.key === "Enter" && setDetailTeacher(t.name)}
                    className="cursor-pointer rounded-xl border border-border bg-paper p-3 text-left transition-colors hover:border-accent/40"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-ink">{t.name}</p>
                        <p className="text-xs text-ink-muted">
                          {t.department} · {t.statut}
                        </p>
                      </div>
                      <div className="flex items-start gap-2">
                        <div className="text-right">
                          <p className={`text-sm font-semibold ${t.overloaded ? "text-danger" : "text-ink"}`}>
                            {t.hours}h <span className="font-normal text-ink-muted">/ {t.serviceDu}h</span>
                          </p>
                          <p className="text-xs text-ink-muted">
                            {t.groupCount} groupe{t.groupCount > 1 ? "s" : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={t.groupCount > 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (t.groupCount === 0) setDeleteTeacherTarget(t.name);
                          }}
                          title={
                            t.groupCount > 0
                              ? "Réaffectez ou supprimez ses groupes avant de retirer cet enseignant."
                              : "Retirer cet enseignant"
                          }
                          aria-label="Supprimer l'enseignant"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-border">
                      <div
                        className={`h-full rounded-full ${t.overloaded ? "bg-danger" : "bg-accent"}`}
                        style={{ width: `${Math.min(100, (t.hours / t.serviceDu) * 100)}%` }}
                      />
                    </div>
                    {t.overloaded && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger">
                        <AlertTriangle size={12} /> Dépasse le service dû de {(t.hours - t.serviceDu).toFixed(1)}h
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      <Modal
        open={editGroupOpen}
        onClose={() => setEditGroupOpen(false)}
        title="Modifier le groupe"
        description={targetEcue ? `${targetEcue.name} · ${targetEcue.code}` : undefined}
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Libellé du groupe">
              <input
                value={editForm.label}
                onChange={(e) => {
                  setEditForm({ ...editForm, label: e.target.value });
                  if (editErrors.label) setEditErrors({ ...editErrors, label: false });
                }}
                className={`${inputClasses} ${editErrors.label ? "border-danger ring-1 ring-danger/30" : ""}`}
              />
              {editErrors.label && <p className="text-xs font-medium text-danger">Champ requis.</p>}
            </FormField>
            <FormField label="Type">
              <select
                value={editForm.type}
                onChange={(e) => setEditForm({ ...editForm, type: e.target.value as EcueGroup["type"] })}
                className={inputClasses}
              >
                {GROUP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Enseignant">
            <select
              value={editForm.teacher}
              onChange={(e) => {
                setEditForm({ ...editForm, teacher: e.target.value });
                if (editErrors.teacher) setEditErrors({ ...editErrors, teacher: false });
              }}
              className={`${inputClasses} ${editErrors.teacher ? "border-danger ring-1 ring-danger/30" : ""}`}
            >
              {!roster.some((t) => t.name === editForm.teacher) && editForm.teacher && (
                <option value={editForm.teacher}>{editForm.teacher}</option>
              )}
              <option value="">Sélectionner...</option>
              {roster.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.statut})
                </option>
              ))}
            </select>
            {editErrors.teacher && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Effectif">
              <input
                type="number"
                value={editForm.studentsCount}
                onChange={(e) => setEditForm({ ...editForm, studentsCount: e.target.value })}
                className={inputClasses}
              />
            </FormField>
            <FormField label="Heures">
              <input
                type="number"
                value={editForm.hours}
                onChange={(e) => setEditForm({ ...editForm, hours: e.target.value })}
                className={inputClasses}
              />
            </FormField>
          </div>
        </div>
        {candidate && candidateProjectedHours > candidate.serviceDu && (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-danger">
            <AlertTriangle size={12} />
            {candidate.name} atteindra {candidateProjectedHours.toFixed(1)}h, au-delà de son service dû de{" "}
            {candidate.serviceDu}h. Affectation possible mais à valider en heures complémentaires.
          </p>
        )}
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setEditGroupOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={confirmEditGroup}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deleteGroupTarget !== null}
        onClose={() => setDeleteGroupTarget(null)}
        title="Supprimer ce groupe ?"
        description={deleteGroupTarget?.label}
      >
        <p className="text-sm text-ink-muted">
          Le groupe et son affectation enseignant seront définitivement retirés de l&apos;ECUE.
        </p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeleteGroupTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDeleteGroup}>
            Supprimer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deleteTeacherTarget !== null}
        onClose={() => setDeleteTeacherTarget(null)}
        title="Retirer cet enseignant ?"
        description={deleteTeacherTarget ?? undefined}
      >
        <p className="text-sm text-ink-muted">
          Il ne pourra plus être sélectionné pour une nouvelle affectation. Cette action est possible
          uniquement s&apos;il n&apos;a plus aucun groupe en charge.
        </p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeleteTeacherTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDeleteTeacher}>
            Retirer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={!!detailTeacher}
        onClose={() => setDetailTeacher(null)}
        title={detailTeacher ?? ""}
        description={
          detailTeacher
            ? teacherRoster.find((t) => t.name === detailTeacher)?.department +
              " · " +
              teacherRoster.find((t) => t.name === detailTeacher)?.statut
            : undefined
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
              Affecté à {teacherClasses.length} classe{teacherClasses.length > 1 ? "s" : ""}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {teacherClasses.map((c) => (
                <Badge key={c} tone="accent">
                  {c}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {teacherAssignments.map((a) => (
              <div
                key={`${a.ecueCode}-${a.group.label}`}
                className="flex items-center justify-between rounded-xl border border-border bg-paper px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{a.group.type}</Badge>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {a.ecueName} <span className="text-ink-muted">· {a.group.label}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      {a.level} · {a.semester} · {a.ecueCode}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-ink-muted">{a.group.hours}h</span>
              </div>
            ))}
            {teacherAssignments.length === 0 && (
              <p className="text-sm text-ink-muted">Aucune affectation pour le moment.</p>
            )}
          </div>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDetailTeacher(null)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={addTeacherOpen}
        onClose={() => setAddTeacherOpen(false)}
        title="Ajouter un enseignant"
        description="Il pourra ensuite être affecté à un groupe d'ECUE."
      >
        <div className="flex flex-col gap-4">
          <FormField label="Nom">
            <input
              value={teacherForm.name}
              onChange={(e) => {
                setTeacherForm({ ...teacherForm, name: e.target.value });
                if (teacherErrors.name || teacherErrors.duplicate) setTeacherErrors({});
              }}
              placeholder="Ex : Dr. A. Kane"
              className={`${inputClasses} ${
                teacherErrors.name || teacherErrors.duplicate ? "border-danger ring-1 ring-danger/30" : ""
              }`}
            />
            {teacherErrors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
            {teacherErrors.duplicate && (
              <p className="text-xs font-medium text-danger">Un enseignant porte déjà ce nom.</p>
            )}
          </FormField>
          <FormField label="Département">
            <select
              value={teacherForm.department}
              onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
              className={inputClasses}
            >
              {REAL_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Statut">
            <select
              value={teacherForm.statut}
              onChange={(e) =>
                setTeacherForm({
                  ...teacherForm,
                  statut: e.target.value as (typeof STATUTS)[number],
                  serviceDu: e.target.value === "Permanent" ? "192" : "96",
                })
              }
              className={inputClasses}
            >
              {STATUTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Service dû (heures/an)">
            <input
              type="number"
              value={teacherForm.serviceDu}
              onChange={(e) => setTeacherForm({ ...teacherForm, serviceDu: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setAddTeacherOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitAddTeacher}>Ajouter l&apos;enseignant</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={addGroupOpen}
        onClose={() => setAddGroupOpen(false)}
        title="Nouvelle affectation"
        description="Rattacher un enseignant à un groupe (CM/TD/TP) d'une ECUE existante."
      >
        <div className="flex flex-col gap-4">
          <FormField label="ECUE">
            <select
              value={groupForm.ecueCode}
              onChange={(e) => {
                const ecue = ecuePrograms.find((x) => x.code === e.target.value);
                setGroupForm({ ...groupForm, ecueCode: e.target.value, teacher: "", classe: ecue?.classes[0] ?? "" });
              }}
              className={inputClasses}
            >
              {ecuePrograms.map((e) => (
                <option key={e.code} value={e.code}>
                  {e.name} · {e.code} ({e.classes.join(" + ")})
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Type">
              <select
                value={groupForm.type}
                onChange={(e) => setGroupForm({ ...groupForm, type: e.target.value as EcueGroup["type"] })}
                className={inputClasses}
              >
                {GROUP_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Classe">
              <select
                value={groupForm.classe}
                onChange={(e) => setGroupForm({ ...groupForm, classe: e.target.value })}
                className={inputClasses}
              >
                {(groupFormEcue?.classes ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                {(groupFormEcue?.classes.length ?? 0) > 1 && <option value="Toutes">Toutes (CM mutualisé)</option>}
              </select>
            </FormField>
          </div>
          <FormField label="Libellé du groupe">
            <input
              value={groupForm.label}
              onChange={(e) => {
                setGroupForm({ ...groupForm, label: e.target.value });
                if (groupErrors.label) setGroupErrors({ ...groupErrors, label: false });
              }}
              placeholder="Ex : TD Groupe C"
              className={`${inputClasses} ${groupErrors.label ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {groupErrors.label && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Enseignant">
            <select
              value={groupForm.teacher}
              onChange={(e) => {
                setGroupForm({ ...groupForm, teacher: e.target.value });
                if (groupErrors.teacher) setGroupErrors({ ...groupErrors, teacher: false });
              }}
              className={`${inputClasses} ${groupErrors.teacher ? "border-danger ring-1 ring-danger/30" : ""}`}
            >
              <option value="">Sélectionner...</option>
              {groupFormRoster.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.statut})
                </option>
              ))}
            </select>
            {groupErrors.teacher && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Effectif">
              <input
                type="number"
                value={groupForm.studentsCount}
                onChange={(e) => setGroupForm({ ...groupForm, studentsCount: e.target.value })}
                className={inputClasses}
              />
            </FormField>
            <FormField label="Heures">
              <input
                type="number"
                value={groupForm.hours}
                onChange={(e) => setGroupForm({ ...groupForm, hours: e.target.value })}
                className={inputClasses}
              />
            </FormField>
          </div>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setAddGroupOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitAddGroup}>Créer l&apos;affectation</ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
