"use client";

import { useState } from "react";
import { AlertTriangle, Clock, Check } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ToneBadge } from "@/components/ui/ToneBadge";
import { alertThresholds as initialThresholds } from "@/lib/mock-data";

export function AlertThresholdsForm() {
  const [saved, setSaved] = useState(initialThresholds);
  const [draft, setDraft] = useState(initialThresholds);
  const [justSaved, setJustSaved] = useState(false);

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  const save = () => {
    setSaved(draft);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2000);
  };

  const cancel = () => setDraft(saved);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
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
            <select
              value={draft.lateTolerance}
              onChange={(e) => setDraft({ ...draft, lateTolerance: e.target.value })}
              className="mt-2 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              <option>5 minutes</option>
              <option>10 minutes</option>
              <option>15 minutes</option>
            </select>
          </div>
          <div>
            <label className="text-sm text-ink">Conversion en Absence</label>
            <select
              value={draft.lateConversion}
              onChange={(e) => setDraft({ ...draft, lateConversion: e.target.value })}
              className="mt-2 w-full rounded-xl border border-border bg-paper px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
            >
              <option>Après 3 retards = 1 absence</option>
              <option>Après 5 retards = 1 absence</option>
            </select>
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
  );
}
