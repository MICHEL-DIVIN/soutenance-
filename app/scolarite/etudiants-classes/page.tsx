"use client";

import { useState } from "react";
import { UserPlus, Code2, Radio, AlertTriangle, ClipboardList } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ToneBadge, TONE_COLORS, TONE_ROTATION } from "@/components/ui/ToneBadge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { FicheEtudiantModal, type FicheStudent } from "@/components/features/FicheEtudiantModal";
import { DonutChart } from "@/components/charts/DonutChart";
import { EnrollmentTrendChart } from "@/components/charts/EnrollmentTrendChart";
import {
  departmentClassCount,
  departmentStudentCount,
  academicOverview as initialOverview,
  incompleteOffices as initialIncompleteOffices,
  classBureaus as initialClassBureaus,
  enrollmentTrend,
} from "@/lib/mock-data";
import { useSharedDepartments } from "@/lib/shared-departments";
import { useSharedEnrollment } from "@/lib/shared-enrollment";

const STATUS_TONE = {
  complet: "success",
  "non-enrole": "neutral",
  incomplet: "danger",
} as const;

const STATUS_LABEL = {
  complet: "Complet",
  "non-enrole": "Non Enrôlé",
  incomplet: "Incomplet",
};

const DEPT_ICONS = [Code2, Radio];

type Bureau = { chef: string; adjoint: string; secretaire: string };

/** Matricule toujours généré, jamais saisi — niveau extrait de la classe +
 * préfixe du département + année + numéro séquentiel, aligné sur le format
 * existant (ex. "L3GL-2026-004"). */
function generateMatricule(className: string, deptCode: string, existingCount: number): string {
  const level = className.match(/^[A-Z]+\d/)?.[0] ?? "ET";
  const deptPrefix = deptCode.split(" ")[0] ?? "";
  const year = new Date().getFullYear();
  const seq = String(existingCount + 1).padStart(3, "0");
  return `${level}${deptPrefix}-${year}-${seq}`;
}

const emptyStudent = {
  name: "",
  department: "",
  className: "",
  tutorName: "",
  tutorPhone: "",
};
const emptyBureau: Bureau = { chef: "", adjoint: "", secretaire: "" };

export default function EtudiantsClassesPage() {
  const { departments, update: setDepartments } = useSharedDepartments();
  const { enrollment: enrollmentList, update: setEnrollmentList } = useSharedEnrollment();
  const [overview, setOverview] = useState(initialOverview);
  const [incompleteOffices, setIncompleteOffices] = useState(initialIncompleteOffices);
  const [classBureaus, setClassBureaus] = useState<Record<string, Bureau>>(initialClassBureaus);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentForm, setStudentForm] = useState(emptyStudent);
  const [studentErrors, setStudentErrors] = useState<Record<string, boolean>>({});

  const [bureauModalFor, setBureauModalFor] = useState<string | null>(null);
  const [bureauForm, setBureauForm] = useState<Bureau>(emptyBureau);

  const [rosterFor, setRosterFor] = useState<string | null>(null);
  const [ficheFor, setFicheFor] = useState<FicheStudent | null>(null);

  const submitStudent = () => {
    const errors = {
      name: !studentForm.name.trim(),
      className: !studentForm.className,
      tutorName: !studentForm.tutorName.trim(),
      tutorPhone: !studentForm.tutorPhone.trim(),
    };
    setStudentErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setDepartments((prev) =>
      prev.map((d) =>
        d.name === studentForm.department
          ? {
              ...d,
              parcours: d.parcours.map((p) => ({
                ...p,
                classes: p.classes.map((c) =>
                  c.name === studentForm.className ? { ...c, students: c.students + 1 } : c
                ),
              })),
            }
          : d
      )
    );
    setOverview((prev) => ({ ...prev, totalStudents: prev.totalStudents + 1 }));
    // Le contact tuteur saisi ci-dessus n'était auparavant validé que côté
    // formulaire puis jeté — il est maintenant réellement rattaché à
    // l'étudiant, seul endroit où la fiche/l'historique SMS peuvent ensuite
    // le retrouver.
    setEnrollmentList((prev) => [
      ...prev,
      {
        matricule: generateMatricule(
          studentForm.className,
          departments.find((d) => d.name === studentForm.department)?.code ?? "",
          prev.length
        ),
        name: studentForm.name.trim(),
        className: studentForm.className,
        indexLeft: false,
        indexRight: false,
        status: "non-enrole" as const,
        tutorName: studentForm.tutorName.trim(),
        tutorPhone: studentForm.tutorPhone.trim(),
      },
    ]);
    setStudentModalOpen(false);
  };

  const openBureau = (name: string) => {
    setBureauForm(classBureaus[name] ?? emptyBureau);
    setBureauModalFor(name);
  };

  const submitBureau = () => {
    if (!bureauModalFor) return;
    setClassBureaus((prev) => ({ ...prev, [bureauModalFor]: bureauForm }));
    setIncompleteOffices((prev) => prev.filter((o) => o.className !== bureauModalFor));
    setBureauModalFor(null);
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-medium text-ink">Structure Académique</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Inscrivez les étudiants dans les classes des parcours définis par la Direction Pédagogique.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setStudentForm(emptyStudent);
                setStudentErrors({});
                setStudentModalOpen(true);
              }}
              className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
            >
              <UserPlus size={16} /> Inscrire un Étudiant
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {departments.map((dept, i) => {
            const Icon = DEPT_ICONS[i % DEPT_ICONS.length];
            const tone = TONE_ROTATION[i % TONE_ROTATION.length];
            const toneFg = TONE_COLORS[tone].fg;
            return (
              <Card
                key={dept.name}
                className="flex flex-col gap-5 rounded-[28px]"
              >
                <div className="flex items-center gap-3">
                  <ToneBadge icon={Icon} tone={tone} />
                  <div className="flex-1">
                    <p className="font-semibold text-ink">{dept.name}</p>
                    <p className="text-xs text-ink-muted">{dept.code}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-1 flex-col gap-4">
                    <div>
                      <p className="text-xl font-semibold text-ink">{departmentClassCount(dept)}</p>
                      <p className="text-xs uppercase tracking-wide text-ink-muted">Classes</p>
                    </div>
                    <div>
                      <p className="text-xl font-semibold text-ink">{departmentStudentCount(dept)}</p>
                      <p className="text-xs uppercase tracking-wide text-ink-muted">Étudiants</p>
                    </div>
                  </div>
                  <DonutChart
                    size={92}
                    strokeWidth={9}
                    centerValue={dept.attendance}
                    centerLabel="Assiduité"
                    segments={[
                      { value: parseInt(dept.attendance, 10), color: toneFg },
                      { value: 100 - parseInt(dept.attendance, 10), color: "var(--color-border)" },
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-3 border-t border-line pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Classes actives</p>
                  {dept.parcours.map((parcours) => (
                    <div key={parcours.name} className="flex flex-col gap-1.5">
                      <p className="text-xs font-medium text-ink-muted">{parcours.name}</p>
                      {parcours.classes.length > 0 ? (
                        parcours.classes.map((cls) => (
                          <div key={cls.name} className="flex items-center justify-between pl-2">
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneFg }} />
                              <span className="text-sm text-ink">{cls.name}</span>
                              <span className="text-xs text-ink-muted">{cls.students} Étudiants</span>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setRosterFor(cls.name)}
                                className="rounded-full border border-border px-3 py-1 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                              >
                                Étudiants
                              </button>
                              <button
                                type="button"
                                onClick={() => openBureau(cls.name)}
                                className="rounded-full border border-border px-3 py-1 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                              >
                                Bureau
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="pl-2 text-xs text-ink-muted/70">Aucune classe pour ce parcours.</p>
                      )}
                    </div>
                  ))}
                  {dept.parcours.length === 0 && (
                    <p className="text-xs text-ink-muted/70">
                      Aucun parcours défini pour ce département — voir Direction &gt; Départements.
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        <Card>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Évolution des Inscriptions</h2>
            <span className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-ink-muted">
              Cette Année
            </span>
          </div>
          <EnrollmentTrendChart
            labels={enrollmentTrend.labels}
            series={[
              { label: "Nouvelles inscriptions", values: enrollmentTrend.newEnrollments, color: "var(--color-accent)" },
              { label: "Désistements", values: enrollmentTrend.withdrawals, color: "var(--tone-orange)" },
            ]}
          />
        </Card>
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-6 lg:w-80">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Vue d&apos;ensemble</p>
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Total Départements</span>
              <span className="font-semibold text-ink">{overview.totalDepartments}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Total Classes</span>
              <span className="font-semibold text-ink">{overview.totalClasses}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Total Étudiants</span>
              <span className="font-semibold text-ink">{overview.totalStudents}</span>
            </div>
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Dernières Inscriptions</p>
          <div className="flex flex-col divide-y divide-line">
            {[...enrollmentList].reverse().slice(0, 4).map((student) => (
              <div key={student.matricule} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium text-ink">{student.name}</p>
                  <p className="text-xs text-ink-muted">{student.className}</p>
                </div>
                <Badge tone={STATUS_TONE[student.status]}>{STATUS_LABEL[student.status]}</Badge>
              </div>
            ))}
          </div>
        </Card>

        {incompleteOffices.length > 0 && (
          <Card className="border-danger/30 bg-danger-soft">
            <div className="flex gap-3">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger" />
              <div>
                <p className="text-sm font-semibold text-ink">Bureaux Incomplets</p>
                <p className="mt-1 text-sm text-ink-muted">
                  {incompleteOffices.length} classes n&apos;ont pas de bureau de classe défini pour ce semestre.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  {incompleteOffices.map((office) => (
                    <div key={office.className} className="flex items-center justify-between text-sm">
                      <span className="text-ink">{office.className}</span>
                      <button
                        type="button"
                        onClick={() => openBureau(office.className)}
                        className="font-medium text-danger hover:underline"
                      >
                        Composer
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}
      </aside>

      <Modal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title="Inscrire un étudiant"
        description="Rattacher un étudiant à une classe pour l'année académique en cours (UC1.3)."
      >
        <div className="flex flex-col gap-4">
          <FormField label="Nom complet">
            <input
              value={studentForm.name}
              onChange={(e) => {
                setStudentForm({ ...studentForm, name: e.target.value });
                if (studentErrors.name) setStudentErrors({ ...studentErrors, name: false });
              }}
              className={`${inputClasses} ${studentErrors.name ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {studentErrors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Département">
            <Select
              value={studentForm.department}
              onChange={(v) => setStudentForm({ ...studentForm, department: v, className: "" })}
              placeholder="Sélectionner..."
              options={departments.map((d) => ({ value: d.name, label: d.name }))}
            />
          </FormField>
          <FormField label="Classe">
            <Select
              value={studentForm.className}
              onChange={(v) => {
                setStudentForm({ ...studentForm, className: v });
                if (studentErrors.className) setStudentErrors({ ...studentErrors, className: false });
              }}
              error={studentErrors.className}
              disabled={!studentForm.department}
              placeholder="Sélectionner..."
              options={
                departments
                  .find((d) => d.name === studentForm.department)
                  ?.parcours.flatMap((p) => p.classes)
                  .map((c) => ({ value: c.name, label: c.name })) ?? []
              }
            />
            {studentErrors.className && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Matricule (généré automatiquement)">
            <p className={`${inputClasses} tabular text-ink-muted`}>
              {studentForm.className
                ? generateMatricule(
                    studentForm.className,
                    departments.find((d) => d.name === studentForm.department)?.code ?? "",
                    enrollmentList.length
                  )
                : "— choisir une classe —"}
            </p>
          </FormField>

          <div className="mt-1 flex flex-col gap-4 border-t border-line pt-4">
            <div>
              <p className="text-sm font-semibold text-ink">Contact Parent / Tuteur</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Requis pour les notifications SMS automatiques en cas d&apos;absence.
              </p>
            </div>
            <FormField label="Nom du tuteur">
              <input
                value={studentForm.tutorName}
                onChange={(e) => {
                  setStudentForm({ ...studentForm, tutorName: e.target.value });
                  if (studentErrors.tutorName) setStudentErrors({ ...studentErrors, tutorName: false });
                }}
                className={`${inputClasses} ${studentErrors.tutorName ? "border-danger ring-1 ring-danger/30" : ""}`}
              />
              {studentErrors.tutorName && <p className="text-xs font-medium text-danger">Champ requis.</p>}
            </FormField>
            <FormField label="Téléphone du tuteur">
              <input
                type="tel"
                value={studentForm.tutorPhone}
                onChange={(e) => {
                  setStudentForm({ ...studentForm, tutorPhone: e.target.value });
                  if (studentErrors.tutorPhone) setStudentErrors({ ...studentErrors, tutorPhone: false });
                }}
                placeholder="Ex : +242 06 123 45 67"
                className={`${inputClasses} ${studentErrors.tutorPhone ? "border-danger ring-1 ring-danger/30" : ""}`}
              />
              {studentErrors.tutorPhone && <p className="text-xs font-medium text-danger">Champ requis.</p>}
            </FormField>
          </div>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setStudentModalOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitStudent}>Inscrire</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={bureauModalFor !== null}
        onClose={() => setBureauModalFor(null)}
        title="Composer le bureau de classe"
        description={bureauModalFor ?? undefined}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Chef de classe">
            <input
              value={bureauForm.chef}
              onChange={(e) => setBureauForm({ ...bureauForm, chef: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Adjoint">
            <input
              value={bureauForm.adjoint}
              onChange={(e) => setBureauForm({ ...bureauForm, adjoint: e.target.value })}
              className={inputClasses}
            />
          </FormField>
          <FormField label="Secrétaire">
            <input
              value={bureauForm.secretaire}
              onChange={(e) => setBureauForm({ ...bureauForm, secretaire: e.target.value })}
              className={inputClasses}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setBureauModalFor(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitBureau}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={rosterFor !== null}
        onClose={() => setRosterFor(null)}
        title="Étudiants de la classe"
        description={rosterFor ?? undefined}
        width="max-w-2xl"
      >
        <div className="flex flex-col divide-y divide-line">
          {enrollmentList
            .filter((s) => s.className === rosterFor)
            .map((s) => (
              <div key={s.matricule} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{s.name}</p>
                  <p className="text-xs text-ink-muted">{s.matricule}</p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                  <button
                    type="button"
                    onClick={() => setFicheFor(s)}
                    className="flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-ink"
                  >
                    <ClipboardList size={14} /> Fiche
                  </button>
                </div>
              </div>
            ))}
          {enrollmentList.filter((s) => s.className === rosterFor).length === 0 && (
            <p className="py-4 text-center text-sm text-ink-muted">Aucun étudiant inscrit dans cette classe.</p>
          )}
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setRosterFor(null)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <FicheEtudiantModal student={ficheFor} open={ficheFor !== null} onClose={() => setFicheFor(null)} />
    </div>
  );
}
