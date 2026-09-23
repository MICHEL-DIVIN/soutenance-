"use client";

import { useMemo, useState } from "react";
import { Download, Check, AlertCircle, Circle, ClipboardList, Users, Fingerprint, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Badge, StatusDot } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { FingerprintScanModal } from "@/components/ui/FingerprintScanModal";
import { FicheEtudiantModal } from "@/components/features/FicheEtudiantModal";
import { TONE_COLORS } from "@/components/ui/ToneBadge";
import { Select } from "@/components/ui/Select";
import { downloadCSV } from "@/lib/csv";
import { recentScans } from "@/lib/mock-data";
import { useSharedEnrollment, type Enrollment } from "@/lib/shared-enrollment";

const TABS = ["Tous", "Enrôlés", "En attente"] as const;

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

type Student = Enrollment;

export default function EmpreintesBiometriquesPage() {
  const { enrollment: rows, update: setRows } = useSharedEnrollment();
  const classes = useMemo(() => Array.from(new Set(rows.map((r) => r.className))), [rows]);

  const [selectedClass, setSelectedClass] = useState(classes[0]);
  const effectiveClass = classes.includes(selectedClass) ? selectedClass : classes[0];
  const [tab, setTab] = useState<(typeof TABS)[number]>("En attente");
  const [ficheFor, setFicheFor] = useState<Student | null>(null);
  const [scanningFor, setScanningFor] = useState<Student | null>(null);

  const classRows = rows.filter((r) => r.className === effectiveClass);
  const filtered = classRows.filter((row) => {
    if (tab === "Tous") return true;
    if (tab === "Enrôlés") return row.status === "complet";
    return row.status !== "complet";
  });

  const totalStudents = classRows.length;
  const enrolled = classRows.filter((r) => r.status === "complet").length;
  const pending = totalStudents - enrolled;
  const enrolledRate = totalStudents ? Math.round((enrolled / totalStudents) * 100) : 0;

  const enroll = (matricule: string) => {
    setRows((prev) =>
      prev.map((r) => (r.matricule === matricule ? { ...r, indexLeft: true, indexRight: true, status: "complet" } : r))
    );
  };

  const exportReport = () => {
    downloadCSV(
      `enrolement-biometrique-${effectiveClass}`,
      ["Matricule", "Nom", "Classe", "Statut", "Index gauche", "Index droit"],
      filtered.map((r) => [r.matricule, r.name, r.className, STATUS_LABEL[r.status], r.indexLeft ? "Oui" : "Non", r.indexRight ? "Oui" : "Non"])
    );
  };

  const deactivate = (matricule: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.matricule === matricule ? { ...r, indexLeft: false, indexRight: false, status: "non-enrole" } : r
      )
    );
  };

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Gestion Biométrique</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sélectionnez une classe pour afficher ses étudiants inscrits, puis lancez leur enrôlement.
          </p>
        </div>
        <div className="flex gap-3">
          <Select
            variant="pill"
            value={effectiveClass}
            onChange={setSelectedClass}
            options={classes.map((c) => ({ value: c, label: c }))}
          />
          <button
            type="button"
            onClick={exportReport}
            className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            <Download size={16} /> Rapport
          </button>
        </div>
      </div>

      <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Étudiants de la classe" value={String(totalStudents)} icon={Users} tone="blue" />
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Enrôlés</span>
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full"
              style={{ background: TONE_COLORS.teal.bg, color: TONE_COLORS.teal.fg }}
            >
              <Fingerprint size={18} />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[30px] font-medium leading-none text-ink">{enrolled}</span>
            <span className="text-sm text-ink-muted">/ {totalStudents}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: TONE_COLORS.teal.bg }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${enrolledRate}%`, background: TONE_COLORS.teal.fg }}
            />
          </div>
        </Card>
        <StatCard label="En attente" value={String(pending)} suffix="Dans cette classe" icon={ShieldAlert} tone="orange" />
      </div>

      <Card className="p-0">
        <div className="flex items-center justify-between px-6 pt-6">
          <div>
            <p className="text-base font-semibold text-ink">Liste d&apos;Enrôlement</p>
            <p className="text-sm text-ink-muted">{effectiveClass}</p>
          </div>
          <div className="flex gap-2">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === t
                    ? "bg-accent text-white"
                    : "border border-border text-ink hover:bg-ink/[0.04]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table mt-6 w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 pb-3 font-medium">Matricule</th>
                <th className="px-6 pb-3 font-medium">Nom complet</th>
                <th className="px-6 pb-3 font-medium">Index Gauche</th>
                <th className="px-6 pb-3 font-medium">Index Droit</th>
                <th className="px-6 pb-3 font-medium">Statut</th>
                <th className="px-6 pb-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.matricule} className="border-t border-line">
                  <td className="px-6 py-4 text-ink-muted">{row.matricule}</td>
                  <td className="px-6 py-4 font-medium text-ink">{row.name}</td>
                  <td className="px-6 py-4">
                    {row.indexLeft ? (
                      <Check size={16} className="text-success" />
                    ) : (
                      <Circle size={16} className="text-ink-muted" />
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {row.indexRight ? (
                      <Check size={16} className="text-success" />
                    ) : row.status === "incomplet" ? (
                      <AlertCircle size={16} className="text-danger" />
                    ) : (
                      <Circle size={16} className="text-ink-muted" />
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABEL[row.status]}</Badge>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setFicheFor(row)}
                        className="flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-ink"
                      >
                        <ClipboardList size={14} /> Fiche
                      </button>
                      {row.status === "complet" && (
                        <button
                          type="button"
                          onClick={() => deactivate(row.matricule)}
                          className="text-sm font-medium text-danger hover:underline"
                        >
                          Désactiver
                        </button>
                      )}
                      {row.status === "non-enrole" && (
                        <button
                          type="button"
                          onClick={() => setScanningFor(row)}
                          className="rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent/90"
                        >
                          Enrôler
                        </button>
                      )}
                      {row.status === "incomplet" && (
                        <button
                          type="button"
                          onClick={() => setScanningFor(row)}
                          className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                        >
                          Reprendre
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-ink-muted">
                    Aucun étudiant dans cette catégorie pour {effectiveClass}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-line px-6 py-4 text-sm text-ink-muted">
          <span>
            Affichage {filtered.length} sur {totalStudents} étudiant{totalStudents > 1 ? "s" : ""} de la classe
          </span>
        </div>
      </Card>
    </div>

      <aside className="flex w-full shrink-0 flex-col gap-6 xl:w-80">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Scans Récents</p>
          <div className="flex flex-col gap-3">
            {recentScans.map((scan) => (
              <div key={scan.name} className="flex items-center gap-3">
                <Avatar name={scan.name} size="sm" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink">{scan.name}</p>
                  <p className={`text-xs ${scan.ok ? "text-ink-muted" : "font-medium text-danger"}`}>{scan.detail}</p>
                </div>
                <StatusDot tone={scan.ok ? "success" : "danger"} />
              </div>
            ))}
          </div>
        </Card>
      </aside>

      <FicheEtudiantModal student={ficheFor} open={ficheFor !== null} onClose={() => setFicheFor(null)} />

      <FingerprintScanModal
        open={scanningFor !== null}
        studentName={scanningFor ? `${scanningFor.name} · ${scanningFor.matricule}` : ""}
        onClose={() => setScanningFor(null)}
        onComplete={() => {
          if (scanningFor) enroll(scanningFor.matricule);
        }}
      />
    </div>
  );
}
