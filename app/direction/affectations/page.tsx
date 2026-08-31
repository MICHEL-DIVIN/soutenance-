"use client";

import { useState } from "react";
import { Users, GraduationCap, ArrowRightLeft, Check, AlertTriangle, Archive, UserPlus, Plus } from "lucide-react";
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

  const [reassignOpen, setReassignOpen] = useState(false);
  const [reassignTarget, setReassignTarget] = useState<{ ecueCode: string; groupLabel: string } | null>(null);
  const [newTeacher, setNewTeacher] = useState("");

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

  const openReassign = (ecueCode: string, groupLabel: string, currentTeacher: string) => {
    setReassignTarget({ ecueCode, groupLabel });
    setNewTeacher(currentTeacher);
    setReassignOpen(true);
  };

  const confirmReassign = () => {
    if (!reassignTarget || !newTeacher) return;
    setEcuePrograms((prev) =>
      prev.map((e) =>
        e.code === reassignTarget.ecueCode
          ? {
              ...e,
              groups: e.groups.map((g) =>
                g.label === reassignTarget.groupLabel ? { ...g, teacher: newTeacher } : g
              ),
            }
          : e
      )
    );
    setReassignOpen(false);
  };

  const openAddTeacher = () => {
    setTeacherForm(emptyTeacherForm);
    setAddTeacherOpen(true);
  };

  const submitAddTeacher = () => {
    if (!teacherForm.name.trim()) return;
    if (teacherRoster.some((t) => t.name === teacherForm.name.trim())) return;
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
    setAddGroupOpen(true);
  };

  const submitAddGroup = () => {
    if (!groupForm.ecueCode || !groupForm.classe || !groupForm.label.trim() || !groupForm.teacher) return;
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

  const targetEcue = ecuePrograms.find((e) => e.code === reassignTarget?.ecueCode);
  const roster = targetEcue ? teacherRoster.filter((t) => t.department === targetEcue.department) : teacherRoster;
  const candidate = teacherRoster.find((t) => t.name === newTeacher);
  const candidateProjectedHours =
    candidate && targetEcue
      ? workload.find((w) => w.name === candidate.name)!.hours -
        (targetEcue.groups.find((g) => g.label === reassignTarget?.groupLabel)?.teacher === candidate.name
          ? targetEcue.groups.find((g) => g.label === reassignTarget?.groupLabel)!.hours
          : 0) +
        (targetEcue.groups.find((g) => g.label === reassignTarget?.groupLabel)?.hours ?? 0)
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
                  year === y ? "bg-ink text-white" : "border border-border text-ink-muted hover:bg-ink/[0.04]"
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
          <div className="grid grid-cols-3 gap-4">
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
                          ? "bg-ink text-white"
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
                          <button
                            type="button"
                            onClick={() => openReassign(ecue.code, group.label, group.teacher)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                          >
                            <ArrowRightLeft size={12} /> Réaffecter
                          </button>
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
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setDetailTeacher(t.name)}
                    className="rounded-xl border border-border bg-paper p-3 text-left transition-colors hover:border-accent/40"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-ink">{t.name}</p>
                        <p className="text-xs text-ink-muted">
                          {t.department} · {t.statut}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-semibold ${t.overloaded ? "text-danger" : "text-ink"}`}>
                          {t.hours}h <span className="font-normal text-ink-muted">/ {t.serviceDu}h</span>
                        </p>
                        <p className="text-xs text-ink-muted">
                          {t.groupCount} groupe{t.groupCount > 1 ? "s" : ""}
                        </p>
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
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      <Modal
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        title="Réaffecter l'enseignant"
        description={
          targetEcue && reassignTarget
            ? `${targetEcue.name} · ${reassignTarget.groupLabel}`
            : undefined
        }
      >
        <FormField label="Enseignant">
          <select value={newTeacher} onChange={(e) => setNewTeacher(e.target.value)} className={inputClasses}>
            {!roster.some((t) => t.name === newTeacher) && newTeacher && (
              <option value={newTeacher}>{newTeacher}</option>
            )}
            {roster.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.statut})
              </option>
            ))}
          </select>
        </FormField>
        {candidate && candidateProjectedHours > candidate.serviceDu && (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-danger">
            <AlertTriangle size={12} />
            {candidate.name} atteindra {candidateProjectedHours.toFixed(1)}h, au-delà de son service dû de{" "}
            {candidate.serviceDu}h. Affectation possible mais à valider en heures complémentaires.
          </p>
        )}
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setReassignOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={confirmReassign}>Confirmer l&apos;affectation</ModalButton>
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
              onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
              placeholder="Ex : Dr. A. Kane"
              className={inputClasses}
            />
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
              onChange={(e) => setGroupForm({ ...groupForm, label: e.target.value })}
              placeholder="Ex : TD Groupe C"
              className={inputClasses}
            />
          </FormField>
          <FormField label="Enseignant">
            <select
              value={groupForm.teacher}
              onChange={(e) => setGroupForm({ ...groupForm, teacher: e.target.value })}
              className={inputClasses}
            >
              <option value="">Sélectionner...</option>
              {groupFormRoster.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.statut})
                </option>
              ))}
            </select>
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
