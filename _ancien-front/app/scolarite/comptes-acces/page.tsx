"use client";

import { useState } from "react";
import { Download, UserPlus, ChevronLeft, ChevronRight, Pencil, Ban, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, StatusDot, type BadgeTone } from "@/components/ui/Badge";
import { Modal, FormField, inputClasses, ModalFooter, ModalButton } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { downloadCSV } from "@/lib/csv";
import { userAccounts as initialAccounts, accessOverview, securityActivity } from "@/lib/mock-data";

const ROLE_FILTERS = ["Tous les rôles", "Scolarité", "Direction", "Enseignant", "Bureau de Classe"];
const ROLES = ["Scolarité", "Direction", "Enseignant", "Bureau de Classe"];

// Une teinte par rôle - les quatre rôles réels de l'app, pas une liste
// arbitraire - réutilisée à la fois dans la liste "Aperçu des Accès" et sur
// le badge de rôle du tableau, pour que les deux racontent la même histoire.
const ROLE_TONE: Record<string, BadgeTone> = {
  "Scolarité": "accent",
  "Direction": "warning",
  "Enseignant": "success",
  "Bureau de Classe": "info",
};

type Account = (typeof initialAccounts)[number];

const emptyForm = { name: "", email: "", role: ROLES[0] };

export default function ComptesAccesPage() {
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [activeFilter, setActiveFilter] = useState(ROLE_FILTERS[0]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean }>({});
  const [deactivateTarget, setDeactivateTarget] = useState<Account | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const notify = (message: string) => {
    setFeedback(message);
    setTimeout(() => setFeedback(null), 3000);
  };

  const filteredAccounts =
    activeFilter === "Tous les rôles"
      ? accounts
      : accounts.filter((account) => account.role === activeFilter);

  const openCreate = () => {
    setForm(emptyForm);
    setErrors({});
    setCreateOpen(true);
  };

  const submitCreate = () => {
    const nextErrors = { name: !form.name.trim(), email: !form.email.trim() };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.email) return;
    setAccounts((prev) => [
      { name: form.name, email: form.email, role: form.role, status: "actif", lastLogin: "Jamais connecté" },
      ...prev,
    ]);
    setCreateOpen(false);
    notify(`Compte créé pour ${form.name}.`);
  };

  const openEdit = (account: Account) => {
    setForm({ name: account.name, email: account.email, role: account.role });
    setErrors({});
    setEditing(account);
  };

  const submitEdit = () => {
    if (!editing) return;
    const nextErrors = { name: !form.name.trim() };
    setErrors(nextErrors);
    if (nextErrors.name) return;
    setAccounts((prev) =>
      prev.map((a) => (a.email === editing.email ? { ...a, name: form.name, role: form.role } : a))
    );
    setEditing(null);
    notify(`Compte de ${form.name} modifié.`);
  };

  const exportAccounts = () => {
    downloadCSV(
      "comptes-utilisateurs",
      ["Nom", "Email", "Rôle", "Statut", "Dernière connexion"],
      filteredAccounts.map((a) => [a.name, a.email, a.role, a.status, a.lastLogin])
    );
  };

  const reactivate = (account: Account) => {
    setAccounts((prev) => prev.map((a) => (a.email === account.email ? { ...a, status: "actif" } : a)));
    notify(`Compte de ${account.name} réactivé.`);
  };

  const confirmDeactivate = () => {
    if (!deactivateTarget) return;
    setAccounts((prev) =>
      prev.map((a) => (a.email === deactivateTarget.email ? { ...a, status: "inactif" } : a))
    );
    notify(`Compte de ${deactivateTarget.name} désactivé.`);
    setDeactivateTarget(null);
  };

  return (
    <div className="flex gap-8">
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="font-display text-2xl font-medium text-ink">Gestion des Accès</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Gérez les comptes utilisateurs, les rôles et les permissions d&apos;accès au système.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={exportAccounts}
              className="flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04]"
            >
              <Download size={16} /> Exporter
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-accent/90"
            >
              <UserPlus size={16} /> Nouvel Utilisateur
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          {ROLE_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setActiveFilter(filter)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                activeFilter === filter
                  ? "bg-accent text-white"
                  : "border border-border text-ink hover:bg-ink/[0.04]"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        <Card className="p-0">
          <table className="data-table w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-6 pb-3 pt-6 font-medium">Utilisateur</th>
                <th className="px-6 pb-3 pt-6 font-medium">Rôle</th>
                <th className="px-6 pb-3 pt-6 font-medium">Statut</th>
                <th className="px-6 pb-3 pt-6 font-medium">Dernière connexion</th>
                <th className="px-6 pb-3 pt-6 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.map((account) => (
                <tr key={account.email} className="border-t border-line">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={account.name} />
                      <div>
                        <p className="font-medium text-ink">{account.name}</p>
                        <p className="text-xs text-ink-muted">{account.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <Badge tone={ROLE_TONE[account.role] ?? "neutral"}>{account.role}</Badge>
                  </td>
                  <td className="px-6 py-4">
                    <span className="flex items-center gap-2">
                      <StatusDot tone={account.status === "actif" ? "success" : "neutral"} />
                      <span className="capitalize text-ink">{account.status}</span>
                    </span>
                  </td>
                  <td className="px-6 py-4 text-ink-muted">{account.lastLogin}</td>
                  <td className="px-6 py-4">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(account)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-ink/[0.06] hover:text-ink"
                        aria-label="Modifier"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          account.status === "actif" ? setDeactivateTarget(account) : reactivate(account)
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-ink/[0.06] hover:text-ink"
                        aria-label={account.status === "actif" ? "Désactiver" : "Réactiver"}
                      >
                        {account.status === "actif" ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-line px-6 py-4 text-sm text-ink-muted">
            <span>Affichage de 1 à {filteredAccounts.length} sur {accounts.length} utilisateurs</span>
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
      </div>

      <aside className="flex w-80 shrink-0 flex-col gap-6">
        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Aperçu des Accès</p>
          <div className="stagger-in flex flex-col gap-3">
            {accessOverview.map((role) => (
              <div
                key={role.role}
                className="flex items-center justify-between rounded-xl bg-paper px-4 py-3"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  <StatusDot tone={ROLE_TONE[role.role] ?? "neutral"} />
                  {role.role}
                </span>
                <span className="font-display text-lg font-medium text-ink">{role.count}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="mb-4 text-sm font-semibold text-ink">Activité Sécurité</p>
          <ul className="flex flex-col gap-4">
            {securityActivity.map((activity) => (
              <li key={activity.text} className="flex gap-3">
                <StatusDot tone={activity.tone} />
                <div>
                  <p className="text-sm font-medium text-ink">{activity.text}</p>
                  <p className="text-xs text-ink-muted">{activity.meta}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </aside>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvel utilisateur"
        description="Créer un compte et lui attribuer un rôle (UC0.3)."
      >
        <div className="flex flex-col gap-4">
          <FormField label="Nom complet">
            <input
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                if (errors.name) setErrors({ ...errors, name: false });
              }}
              className={`${inputClasses} ${errors.name ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="Ex : Awa Ndour"
            />
            {errors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Email">
            <input
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                if (errors.email) setErrors({ ...errors, email: false });
              }}
              className={`${inputClasses} ${errors.email ? "border-danger ring-1 ring-danger/30" : ""}`}
              placeholder="prenom.nom@eduka.edu"
            />
            {errors.email && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Rôle">
            <Select
              value={form.role}
              onChange={(v) => setForm({ ...form, role: v })}
              options={ROLES.map((r) => ({ value: r, label: r }))}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setCreateOpen(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitCreate}>Créer le compte</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Modifier l'utilisateur"
        description={editing?.email}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Nom complet">
            <input
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                if (errors.name) setErrors({ ...errors, name: false });
              }}
              className={`${inputClasses} ${errors.name ? "border-danger ring-1 ring-danger/30" : ""}`}
            />
            {errors.name && <p className="text-xs font-medium text-danger">Champ requis.</p>}
          </FormField>
          <FormField label="Rôle">
            <Select
              value={form.role}
              onChange={(v) => setForm({ ...form, role: v })}
              options={ROLES.map((r) => ({ value: r, label: r }))}
            />
          </FormField>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setEditing(null)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={submitEdit}>Enregistrer</ModalButton>
        </ModalFooter>
      </Modal>

      <Modal
        open={deactivateTarget !== null}
        onClose={() => setDeactivateTarget(null)}
        title="Désactiver ce compte ?"
        description={deactivateTarget ? `${deactivateTarget.name} - ${deactivateTarget.email}` : undefined}
      >
        <p className="text-sm text-ink-muted">
          Le compte ne pourra plus se connecter tant qu&apos;il n&apos;aura pas été réactivé.
        </p>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setDeactivateTarget(null)}>
            Annuler
          </ModalButton>
          <ModalButton variant="danger" onClick={confirmDeactivate}>
            Désactiver
          </ModalButton>
        </ModalFooter>
      </Modal>

      {feedback && (
        <p className="fixed bottom-6 right-6 z-50 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-xl">
          {feedback}
        </p>
      )}
    </div>
  );
}
