"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Check, Mail, MessageSquare, Smartphone } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ToneBadge } from "@/components/ui/ToneBadge";
import { Select } from "@/components/ui/Select";
import { alertThresholds as initialThresholds } from "@/lib/mock-data";
import { useSharedAlertThresholds } from "@/lib/shared-alert-thresholds";

export function AlertThresholdsForm() {
  const { thresholds: saved, save: persistThresholds } = useSharedAlertThresholds();
  const [draft, setDraft] = useState(initialThresholds);
  const [justSaved, setJustSaved] = useState(false);

  // Resynchronise le brouillon sur la politique réellement enregistrée dès
  // qu'elle change — au premier rendu (avant hydratation depuis localStorage)
  // ou après un enregistrement fait depuis l'autre route qui monte ce même
  // formulaire (Direction et Scolarité partagent maintenant une seule politique).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(saved);
  }, [saved]);

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  const save = () => {
    persistThresholds(draft);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
  };

  const cancel = () => setDraft(saved);

  const activeChannels = [
    draft.channels.email && { label: "Email", icon: Mail },
    draft.channels.sms && { label: "SMS", icon: MessageSquare },
    draft.channels.mobileApp && { label: "App Mobile", icon: Smartphone },
  ].filter(Boolean) as { label: string; icon: typeof Mail }[];

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
    <div className="flex max-w-3xl flex-1 flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-medium text-ink">Configuration des Seuils d&apos;Alerte</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Définissez les règles de déclenchement des notifications d&apos;absence et de retard pour l&apos;administration et les parents.
        </p>
      </div>

      <Card className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <ToneBadge icon={AlertTriangle} tone="orange" />
          <p className="text-base font-semibold text-ink">Seuils d&apos;Absence (Déclenchement Automatique)</p>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="text-sm text-ink">Alerte Niveau 1 (Information)</label>
            <div className="mt-2 flex items-center gap-3">
              <input
                type="number"
                value={draft.level1Consecutive}
                onChange={(e) => setDraft({ ...draft, level1Consecutive: Number(e.target.value) })}
                className="tabular w-24 rounded-xl border border-border bg-paper px-3 py-2.5 font-display text-lg font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              <span className="text-sm text-ink-muted">absences consécutives</span>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Notification envoyée à l&apos;étudiant et au parent.</p>
          </div>
          <div>
            <label className="text-sm text-ink">Alerte Niveau 2 (Convocation)</label>
            <div className="mt-2 flex items-center gap-3">
              <input
                type="number"
                value={draft.level2Cumulative}
                onChange={(e) => setDraft({ ...draft, level2Cumulative: Number(e.target.value) })}
                className="tabular w-24 rounded-xl border border-border bg-paper px-3 py-2.5 font-display text-lg font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              <span className="text-sm text-ink-muted">absences cumulées</span>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Copie systématique à la Direction.</p>
          </div>
        </div>

        <div className="border-t border-line pt-6">
          <p className="text-sm font-medium text-ink">Canaux de Notification par Défaut</p>
          <div className="mt-3 flex gap-6 text-sm text-ink">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.channels.email}
                onChange={(e) => setDraft({ ...draft, channels: { ...draft.channels, email: e.target.checked } })}
                className="h-4 w-4 accent-ink"
              />
              Email
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.channels.sms}
                onChange={(e) => setDraft({ ...draft, channels: { ...draft.channels, sms: e.target.checked } })}
                className="h-4 w-4 accent-ink"
              />
              SMS (Parents uniquement)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.channels.mobileApp}
                onChange={(e) => setDraft({ ...draft, channels: { ...draft.channels, mobileApp: e.target.checked } })}
                className="h-4 w-4 accent-ink"
              />
              Application Mobile
            </label>
          </div>
        </div>
      </Card>

      <Card className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <ToneBadge icon={Clock} tone="blue" />
          <p className="text-base font-semibold text-ink">Gestion des Retards</p>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="text-sm text-ink">Tolérance de Retard (Minutes)</label>
            <div className="mt-2">
              <Select
                value={draft.lateTolerance}
                onChange={(v) => setDraft({ ...draft, lateTolerance: v })}
                options={[
                  { value: "5 minutes", label: "5 minutes" },
                  { value: "10 minutes", label: "10 minutes" },
                  { value: "15 minutes", label: "15 minutes" },
                ]}
              />
            </div>
          </div>
          <div>
            <label className="text-sm text-ink">Conversion en Absence</label>
            <div className="mt-2">
              <Select
                value={draft.lateConversion}
                onChange={(v) => setDraft({ ...draft, lateConversion: v })}
                options={[
                  { value: "Après 3 retards = 1 absence", label: "Après 3 retards = 1 absence" },
                  { value: "Après 5 retards = 1 absence", label: "Après 5 retards = 1 absence" },
                ]}
              />
            </div>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-end gap-3">
        {justSaved && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-success">
            <Check size={14} /> Paramètres enregistrés
          </span>
        )}
        <button
          type="button"
          onClick={cancel}
          disabled={!dirty}
          className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/[0.04] disabled:opacity-40"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!dirty}
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent/90 disabled:opacity-40"
        >
          Enregistrer les Paramètres
        </button>
      </div>
    </div>

      <aside className="flex w-full shrink-0 flex-col gap-6 xl:w-80">
        <Card className={dirty ? "border-accent/40" : ""}>
          <p className="mb-4 text-sm font-semibold text-ink">Aperçu de la Règle{dirty && " (non enregistrée)"}</p>
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <p className="text-ink">
                Alerte à l&apos;étudiant et au parent dès <strong>{draft.level1Consecutive}</strong> absences
                consécutives.
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <p className="text-ink">
                Convocation (copie Direction) à partir de <strong>{draft.level2Cumulative}</strong> absences
                cumulées.
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <p className="text-ink">
                Un retard de plus de <strong>{draft.lateTolerance}</strong> est toléré ; {draft.lateConversion.toLowerCase()}.
              </p>
            </div>
            <div className="border-t border-line pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Canaux actifs
              </p>
              <div className="flex flex-wrap gap-2">
                {activeChannels.map((c) => (
                  <Badge key={c.label} tone="accent">
                    <c.icon size={12} /> {c.label}
                  </Badge>
                ))}
                {activeChannels.length === 0 && (
                  <span className="text-xs text-ink-muted">Aucun canal actif — les alertes ne seront pas envoyées.</span>
                )}
              </div>
            </div>
          </div>
        </Card>
      </aside>
    </div>
  );
}
