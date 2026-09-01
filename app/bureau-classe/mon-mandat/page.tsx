"use client";

import { useState } from "react";
import { Star, Users2, Info, ArrowLeftRight, History, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { MiniCalendarCard } from "@/components/ui/MiniCalendarCard";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { mandateInfo, bureauMembers, bureauActionHistory } from "@/lib/mock-data";

const DELEGABLE_TASKS = [
  "Confirmation des séances (cahier de texte)",
  "Présence manuelle",
  "Déclaration d'incidents",
];

type Delegation = {
  task: string;
  to: string;
  reason: string;
  period: string;
};

export default function MonMandatPage() {
  const [delegations, setDelegations] = useState<Delegation[]>([]);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [form, setForm] = useState({ task: DELEGABLE_TASKS[0], to: bureauMembers[0]?.name ?? "", reason: "", period: "" });
  const [formErrors, setFormErrors] = useState<{ reason?: boolean; period?: boolean }>({});

  const openDelegate = () => {
    setForm({ task: DELEGABLE_TASKS[0], to: bureauMembers[0]?.name ?? "", reason: "", period: "" });
    setFormErrors({});
    setDelegateOpen(true);
  };

  const submitDelegate = () => {
    const nextErrors = { reason: !form.reason.trim(), period: !form.period.trim() };
    setFormErrors(nextErrors);
    if (nextErrors.reason || nextErrors.period) return;
    setDelegations((prev) => [...prev, { ...form }]);
    setDelegateOpen(false);
  };

  const revoke = (index: number) => {
    setDelegations((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">Mon Mandat</h1>
          <p className="mt-1 text-sm text-ink-muted">Gérez votre rôle et l&apos;équipe du bureau de classe.</p>
        </div>

        <div className="grid grid-cols-[1.4fr_1fr] gap-4">
          <Card className="flex items-center gap-6">
            <Avatar name={mandateInfo.name} size="md" />
            <div className="flex-1">
              <Badge tone="accent">
                <Star size={12} /> {mandateInfo.badge}
              </Badge>
              <h2 className="mt-2 font-display text-2xl font-medium text-ink">{mandateInfo.name}</h2>
              <p className="text-sm text-ink-muted">{mandateInfo.title}</p>

              <div className="mt-4 flex gap-3">
                <div className="rounded-xl bg-paper px-4 py-2.5">
                  <p className="text-xs uppercase tracking-wide text-ink-muted">Classe</p>
                  <p className="text-sm font-semibold text-ink">{mandateInfo.className}</p>
                </div>
                <div className="rounded-xl bg-paper px-4 py-2.5">
                  <p className="text-xs uppercase tracking-wide text-ink-muted">Période du mandat</p>
                  <p className="text-sm font-semibold text-ink">{mandateInfo.period}</p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">Bureau de classe</h2>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-white">
                <Users2 size={16} />
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {bureauMembers.map((member) => (
                <div key={member.name} className="flex items-center gap-3">
                  <Avatar name={member.name} size="sm" />
                  <div>
                    <p className="text-sm font-medium text-ink">{member.name}</p>
                    <p className="text-xs text-ink-muted">{member.role}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-auto flex gap-3 rounded-xl bg-accent-soft p-3 text-sm text-accent">
              <Info size={16} className="mt-0.5 shrink-0" />
              <p>Les membres du bureau peuvent se substituer pour la confirmation des séances.</p>
            </div>
          </Card>
        </div>

        {delegations.length > 0 && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-base font-semibold text-ink">Délégations actives</h2>
            {delegations.map((d, i) => (
              <div key={i} className="flex items-center justify-between rounded-xl border border-border bg-paper p-3">
                <div>
                  <p className="text-sm font-medium text-ink">{d.task}</p>
                  <p className="text-xs text-ink-muted">
                    Confiée à {d.to} · {d.period} · Motif : {d.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revoke(i)}
                  className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
                >
                  <X size={12} /> Révoquer
                </button>
              </div>
            ))}
          </Card>
        )}

        <div className="grid grid-cols-2 gap-4">
          <button type="button" onClick={openDelegate} className="text-left">
            <Card className="flex items-center justify-between bg-ink text-white transition-colors hover:bg-ink/90">
              <div>
                <p className="font-semibold">Déléguer une tâche</p>
                <p className="text-sm text-white/70">Assigner temporairement des droits à un membre du bureau</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <ArrowLeftRight size={18} />
              </span>
            </Card>
          </button>
          <button type="button" onClick={() => setHistoryOpen(true)} className="text-left">
            <Card className="flex items-center justify-between transition-colors hover:border-ink/20">
              <div>
                <p className="font-semibold text-ink">Historique des actions</p>
                <p className="text-sm text-ink-muted">Consulter le registre du bureau</p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-paper text-ink-muted">
                <History size={18} />
              </span>
            </Card>
          </button>
        </div>
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <MiniCalendarCard />
      </aside>

      <Modal
        open={delegateOpen}
        onClose={() => setDelegateOpen(false)}
        title="Déléguer une tâche"
        description="La responsabilité reste la vôtre — le délégué agit en votre nom pour la période indiquée."
      >
        <div className="flex flex-col gap-4">
          <FormField label="Tâche à déléguer">
            <select
              value={form.task}
              onChange={(e) => setForm({ ...form, task: e.target.value })}
              className={inputClasses}
            >
              {DELEGABLE_TASKS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Délégué à">
            <select
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
              className={inputClasses}
            >
              {bureauMembers.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} ({m.role})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Motif">
            <input
              value={form.reason}
              onChange={(e) => {
                setForm({ ...form, reason: e.target.value });
                if (formErrors.reason) setFormErrors({ ...formErrors, reason: false });
              }}
              placeholder="Ex : Indisponibilité, stage, examen..."
              className={`${inputClasses} ${formErrors.reason ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {formErrors.reason && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Période">
            <input
              value={form.period}
              onChange={(e) => {
                setForm({ ...form, period: e.target.value });
                if (formErrors.period) setFormErrors({ ...formErrors, period: false });
              }}
              placeholder="Ex : 20 Nov - 27 Nov 2025"
              className={`${inputClasses} ${formErrors.period ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {formErrors.period && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDelegateOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitDelegate}>Confirmer la délégation</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Historique des actions"
        description="Registre des actions du bureau de classe."
      >
        <ul className="flex flex-col gap-4">
          {bureauActionHistory.map((entry) => (
            <li key={entry.text} className="flex gap-3 border-l-2 border-accent pl-3">
              <div>
                <p className="text-sm font-medium text-ink">{entry.text}</p>
                <p className="text-xs text-ink-muted">{entry.meta}</p>
              </div>
            </li>
          ))}
        </ul>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setHistoryOpen(false)}>
            Fermer
          </ModalButton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
