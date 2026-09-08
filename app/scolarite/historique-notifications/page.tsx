"use client";

import { useMemo, useState } from "react";
import {
  Download,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  Send,
  Clock3,
  XCircle,
  Users,
  Phone,
  History,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, StatusDot, type BadgeTone } from "@/components/ui/Badge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { downloadCSV } from "@/lib/csv";
import {
  smsLog as initialSmsLog,
  deliveryOverview as initialDeliveryOverview,
  messageTemplates as initialTemplates,
  type MessageTemplate,
} from "@/lib/mock-data";
import { useSharedEnrollment } from "@/lib/shared-enrollment";

const STATUS_TONE = {
  delivre: "success",
  "en-attente": "neutral",
  echoue: "danger",
} as const;

const STATUS_LABEL = {
  delivre: "Délivré",
  "en-attente": "En attente",
  echoue: "Échoué",
};

const TABS = ["Registre SMS", "Tuteurs", "Modèles de Messages"] as const;
const ALL_TYPES = "Tous les types";
const ALL_STATUSES = "Tous les statuts";

const TEMPLATE_CATEGORIES: MessageTemplate["category"][] = ["Absence", "Retard", "Convocation", "Information"];
const TEMPLATE_TONE: Record<MessageTemplate["category"], BadgeTone> = {
  Absence: "danger",
  Retard: "warning",
  Convocation: "accent",
  Information: "neutral",
};

const emptyTemplateForm = { category: TEMPLATE_CATEGORIES[0], label: "", body: "" };

export default function HistoriqueNotificationsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  const { enrollment: enrollmentList } = useSharedEnrollment();
  const [smsLog, setSmsLog] = useState(initialSmsLog);
  const [deliveryOverview, setDeliveryOverview] = useState(initialDeliveryOverview);
  const [justRetried, setJustRetried] = useState(false);
  const [typeFilter, setTypeFilter] = useState(ALL_TYPES);
  const [statusFilter, setStatusFilter] = useState(ALL_STATUSES);

  const [guardianFor, setGuardianFor] = useState<string | null>(null);

  const [templates, setTemplates] = useState<MessageTemplate[]>(initialTemplates);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState(emptyTemplateForm);
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<MessageTemplate | null>(null);
  const [templateErrors, setTemplateErrors] = useState<{ label?: boolean; body?: boolean }>({});

  const failedCount = smsLog.filter((e) => e.status === "echoue").length;
  const deliveredCount = smsLog.filter((e) => e.status === "delivre").length;
  const pendingCount = smsLog.filter((e) => e.status === "en-attente").length;

  const typeOptions = [ALL_TYPES, ...new Set(smsLog.map((e) => e.type))];
  const visibleSmsLog = smsLog.filter(
    (e) => (typeFilter === ALL_TYPES || e.type === typeFilter) && (statusFilter === ALL_STATUSES || e.status === statusFilter)
  );

  const exportLog = () => {
    downloadCSV(
      "registre-sms",
      ["Étudiant", "Classe", "Date & Heure", "Type", "Statut"],
      visibleSmsLog.map((e) => [e.student, e.className, e.dateTime, e.type, STATUS_LABEL[e.status]])
    );
  };

  const retryFailed = () => {
    if (failedCount === 0) return;
    setSmsLog((prev) => prev.map((e) => (e.status === "echoue" ? { ...e, status: "delivre" as const } : e)));
    setDeliveryOverview((prev) => ({
      ...prev,
      delivered: prev.delivered + prev.failed,
      failed: 0,
      failedToday: 0,
    }));
    setJustRetried(true);
    setTimeout(() => setJustRetried(false), 3000);
  };

  // Un tuteur est identifié par (nom + téléphone) — un même tuteur peut avoir
  // plusieurs enfants inscrits, regroupés ici plutôt que dupliqués par élève.
  const guardians = useMemo(() => {
    const map = new Map<string, { key: string; name: string; phone: string; children: typeof enrollmentList }>();
    for (const s of enrollmentList) {
      const key = `${s.tutorName}|${s.tutorPhone}`;
      const entry = map.get(key) ?? { key, name: s.tutorName, phone: s.tutorPhone, children: [] };
      entry.children.push(s);
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [enrollmentList]);

  const guardianDetail = guardians.find((g) => g.key === guardianFor);
  const guardianMessages = guardianDetail
    ? smsLog.filter((m) => guardianDetail.children.some((c) => c.name === m.student))
    : [];

  const openCreateTemplate = () => {
    setEditingTemplateId(null);
    setTemplateForm(emptyTemplateForm);
    setTemplateErrors({});
    setTemplateModalOpen(true);
  };

  const openEditTemplate = (template: MessageTemplate) => {
    setEditingTemplateId(template.id);
    setTemplateForm({ category: template.category, label: template.label, body: template.body });
    setTemplateErrors({});
    setTemplateModalOpen(true);
  };

  const submitTemplate = () => {
    const nextErrors = { label: !templateForm.label.trim(), body: !templateForm.body.trim() };
    setTemplateErrors(nextErrors);
    if (nextErrors.label || nextErrors.body) return;
    setTemplates((prev) =>
      editingTemplateId
        ? prev.map((t) =>
            t.id === editingTemplateId
              ? { ...t, category: templateForm.category, label: templateForm.label.trim(), body: templateForm.body.trim() }
              : t
          )
        : [
            ...prev,
            {
              id: crypto.randomUUID(),
              category: templateForm.category,
              label: templateForm.label.trim(),
              body: templateForm.body.trim(),
            },
          ]
    );
    setTemplateModalOpen(false);
  };

  const confirmDeleteTemplate = () => {
    if (!deleteTemplateTarget) return;
    setTemplates((prev) => prev.filter((t) => t.id !== deleteTemplateTarget.id));
    setDeleteTemplateTarget(null);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Délivrés" value={String(deliveredCount)} icon={Send} tone="green" />
          <StatCard label="En attente" value={String(pendingCount)} icon={Clock3} tone="orange" />
          <StatCard label="Échoués" value={String(failedCount)} icon={XCircle} tone="danger" />
        </div>

        <div className="flex gap-6 border-b border-line">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`border-b-2 pb-3 text-sm font-medium transition-colors ${
                tab === t ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === TABS[0] && (
        <>
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <Select
              variant="pill"
              value={typeFilter}
              onChange={setTypeFilter}
              options={typeOptions.map((t) => ({ value: t, label: t }))}
            />
            <Select
              variant="pill"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: ALL_STATUSES, label: ALL_STATUSES },
                { value: "delivre", label: STATUS_LABEL.delivre },
                { value: "en-attente", label: STATUS_LABEL["en-attente"] },
                { value: "echoue", label: STATUS_LABEL.echoue },
              ]}
            />
          </div>
          <button
            type="button"
            onClick={exportLog}
            className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
          >
            <Download size={16} /> Exporter Log
          </button>
        </div>

        <Card className="p-0">
          <div className="flex items-center justify-between px-6 pt-6">
            <p className="text-base font-semibold text-ink">Registre SMS</p>
            <p className="text-xs text-ink-muted">Dernière mise à jour : Aujourd&apos;hui, 10:42</p>
          </div>
          <table className="data-table mt-6 w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 pb-3 font-medium">Étudiant</th>
                <th className="px-6 pb-3 font-medium">Date &amp; Heure</th>
                <th className="px-6 pb-3 font-medium">Type</th>
                <th className="px-6 pb-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {visibleSmsLog.map((entry, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={entry.student} size="sm" />
                      <div>
                        <p className="font-medium text-ink">{entry.student}</p>
                        <p className="text-xs text-ink-muted">{entry.className}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-ink-muted">{entry.dateTime}</td>
                  <td className="px-6 py-4">
                    <Badge tone={entry.type === "Absence" ? "danger" : entry.type === "Retard" ? "warning" : "accent"}>
                      {entry.type}
                    </Badge>
                  </td>
                  <td className="px-6 py-4">
                    <span className="flex items-center gap-2">
                      <StatusDot tone={STATUS_TONE[entry.status]} />
                      <span className="text-ink">{STATUS_LABEL[entry.status]}</span>
                    </span>
                  </td>
                </tr>
              ))}
              {visibleSmsLog.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-sm text-ink-muted">
                    Aucun message ne correspond à ces filtres.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-line px-6 py-4 text-sm text-ink-muted">
            <span>Affichage 1-{visibleSmsLog.length} sur {smsLog.length}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled
                aria-label="Page précédente"
                className="flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg border border-border text-ink-muted/40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled
                aria-label="Page suivante"
                className="flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg border border-border text-ink-muted/40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </Card>
        </>
        )}

        {tab === TABS[1] && (
          <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
            {guardians.map((g) => (
              <Card key={g.key} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Users size={18} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">{g.name}</p>
                    <p className="flex items-center gap-1 text-xs text-ink-muted">
                      <Phone size={11} /> {g.phone}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 rounded-xl bg-paper p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {g.children.length} enfant{g.children.length > 1 ? "s" : ""} inscrit
                    {g.children.length > 1 ? "s" : ""}
                  </p>
                  {g.children.map((c) => (
                    <div key={c.matricule} className="flex items-center justify-between text-sm">
                      <span className="text-ink">{c.name}</span>
                      <span className="text-xs text-ink-muted">{c.className}</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setGuardianFor(g.key)}
                  className="flex w-fit items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink hover:bg-ink/[0.04]"
                >
                  <History size={14} /> Voir l&apos;historique
                </button>
              </Card>
            ))}
            {guardians.length === 0 && (
              <p className="sm:col-span-2 py-8 text-center text-sm text-ink-muted">Aucun tuteur enregistré.</p>
            )}
          </div>
        )}

        {tab === TABS[2] && (
          <>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openCreateTemplate}
                className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
              >
                <Plus size={16} /> Nouveau modèle
              </button>
            </div>
            <div className="stagger-in grid grid-cols-1 gap-4 sm:grid-cols-2">
              {templates.map((t) => (
                <Card key={t.id} className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge tone={TEMPLATE_TONE[t.category]}>{t.category}</Badge>
                      <p className="mt-2 text-sm font-semibold text-ink">{t.label}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => openEditTemplate(t)}
                        aria-label="Modifier"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-ink/[0.06] hover:text-ink"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTemplateTarget(t)}
                        aria-label="Supprimer"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <p className="rounded-xl bg-paper p-3 text-sm text-ink-muted">{t.body}</p>
                </Card>
              ))}
              {templates.length === 0 && (
                <p className="sm:col-span-2 py-8 text-center text-sm text-ink-muted">Aucun modèle défini.</p>
              )}
            </div>
          </>
        )}
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Aperçu Livraison (Aujourd&apos;hui)</p>
          <div className="flex flex-col gap-4">
            <DeliveryBar tone="success" label="Délivrés" value={deliveryOverview.delivered} />
            <DeliveryBar tone="neutral" label="En attente" value={deliveryOverview.pending} />
            <DeliveryBar tone="danger" label="Échoués" value={deliveryOverview.failed} />
          </div>
        </Card>

        <Card className="border-accent bg-accent text-white">
          {deliveryOverview.failedToday > 0 ? (
            <>
              <p className="text-sm font-semibold">Problèmes de livraison ?</p>
              <p className="mt-2 text-sm text-white/75">
                {deliveryOverview.failedToday} messages ont échoué aujourd&apos;hui. Souhaitez-vous relancer l&apos;envoi ?
              </p>
              <button
                type="button"
                onClick={retryFailed}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-paper px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper/90"
              >
                <RotateCcw size={16} /> Relancer les échecs
              </button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm font-medium">
              <Check size={16} /> Aucun message en échec actuellement.
            </p>
          )}
        </Card>
        {justRetried && (
          <p className="rounded-xl bg-success-soft px-4 py-2.5 text-sm font-medium text-success">
            Tous les messages en échec ont été relancés avec succès.
          </p>
        )}
      </aside>

      <Modal
        open={guardianFor !== null}
        onClose={() => setGuardianFor(null)}
        title={guardianDetail ? guardianDetail.name : "Historique"}
        description={
          guardianDetail
            ? `${guardianDetail.phone} · ${guardianDetail.children.map((c) => c.name).join(", ")}`
            : undefined
        }
      >
        <div className="flex flex-col divide-y divide-line">
          {guardianMessages.map((m, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone={m.type === "Absence" ? "danger" : m.type === "Retard" ? "warning" : "accent"}>
                    {m.type}
                  </Badge>
                  <span className="font-medium text-ink">{m.student}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{m.dateTime}</p>
              </div>
              <span className="flex items-center gap-1.5 text-xs">
                <StatusDot tone={STATUS_TONE[m.status]} />
                <span className="text-ink">{STATUS_LABEL[m.status]}</span>
              </span>
            </div>
          ))}
          {guardianMessages.length === 0 && (
            <p className="py-4 text-center text-sm text-ink-muted">Aucun message envoyé pour le moment.</p>
          )}
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setGuardianFor(null)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title={editingTemplateId ? "Modifier le modèle" : "Nouveau modèle"}
        description="Jetons disponibles : {etudiant}, {classe}, {date}."
      >
        <div className="flex flex-col gap-4">
          <FormField label="Catégorie">
            <Select
              value={templateForm.category}
              onChange={(v) => setTemplateForm({ ...templateForm, category: v as MessageTemplate["category"] })}
              options={TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </FormField>
          <FormField label="Nom du modèle">
            <input
              value={templateForm.label}
              onChange={(e) => {
                setTemplateForm({ ...templateForm, label: e.target.value });
                if (templateErrors.label) setTemplateErrors({ ...templateErrors, label: false });
              }}
              className={`${inputClasses} ${templateErrors.label ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex : Absence non justifiée"
            />
            {templateErrors.label && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Texte du message">
            <textarea
              rows={4}
              value={templateForm.body}
              onChange={(e) => {
                setTemplateForm({ ...templateForm, body: e.target.value });
                if (templateErrors.body) setTemplateErrors({ ...templateErrors, body: false });
              }}
              className={`${inputClasses} ${templateErrors.body ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="eduKa : {etudiant} ({classe})..."
            />
            {templateErrors.body && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setTemplateModalOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitTemplate}>{editingTemplateId ? "Enregistrer" : "Créer"}</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deleteTemplateTarget !== null}
        onClose={() => setDeleteTemplateTarget(null)}
        title="Supprimer ce modèle ?"
        description={deleteTemplateTarget?.label}
      >
        <p className="text-sm text-ink-muted">Cette action retire définitivement le modèle de la liste.</p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeleteTemplateTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDeleteTemplate}>
            Supprimer
          </ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}

function DeliveryBar({
  tone,
  label,
  value,
}: {
  tone: "success" | "neutral" | "danger";
  label: string;
  value: number;
}) {
  const barColor = {
    success: "bg-success",
    neutral: "bg-ink-muted",
    danger: "bg-danger",
  }[tone];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-ink-muted">
          <StatusDot tone={tone} /> {label}
        </span>
        <span className="font-semibold text-ink">{value}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
