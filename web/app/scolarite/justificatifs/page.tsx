"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, FileCheck2, Images, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeJustificatif, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { VisionneuseJustificatif } from "@/components/justificatifs/VisionneuseJustificatif";
import { FenetreRefus } from "@/components/justificatifs/FenetreRefus";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { JustificatifVue } from "@/lib/api-types";
import type { StatutJustificatif } from "@/lib/domain";
import { formatDateLongue, formatHorodatage } from "@/lib/dates";

const initiales = (j: JustificatifVue) => `${j.etudiant.prenom.charAt(0)}${j.etudiant.nom.charAt(0)}`.toUpperCase();

export default function PageJustificatifs() {
  const notifier = useToast();
  const [onglet, setOnglet] = useState<StatutJustificatif>("en_attente");
  const { donnees, erreur, recharger } = useDonnees<JustificatifVue[]>("justificatifs?statut=tous");
  const [apercu, setApercu] = useState<JustificatifVue | null>(null);
  const [action, setAction] = useState<string | null>(null);
  // Refus en cours de rédaction : le motif est obligatoire, l'étudiant le lira.
  const [aRefuser, setARefuser] = useState<JustificatifVue | null>(null);

  // "valide"/"refuse" : la valeur attendue par `DecisionJustificatifDto` côté backend, pas l'infinitif du bouton.
  const statuer = async (j: JustificatifVue, decision: "valide" | "refuse", motif?: string) => {
    setAction(j.presenceId + decision);
    try {
      await api(`presences/${j.presenceId}/decision`, { methode: "POST", corps: { decision, motif } });
      notifier(
        decision === "valide"
          ? `Absence régularisée pour ${j.etudiant.prenom} ${j.etudiant.nom}.`
          : `Justificatif refusé : l'absence reste comptabilisée.`
      );
      setApercu(null);
      setARefuser(null);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  // La visionneuse capte le clavier (R, +, −, 0, Échap) sur tout le document : on la ferme avant d'ouvrir la
  // fenêtre de refus, sinon taper le motif ferait pivoter ou zoomer la pièce.
  const ouvrirRefus = (j: JustificatifVue) => {
    setApercu(null);
    setARefuser(j);
  };

  const compte = (s: StatutJustificatif) => donnees?.filter((j) => j.statut === s).length ?? 0;
  const liste = donnees?.filter((j) => j.statut === onglet) ?? [];

  const decisions = (j: JustificatifVue) =>
    j.statut === "en_attente" ? (
      <div className="flex gap-2">
        <Bouton className="rounded-md" taille="sm" icone={<Check size={13} />} chargement={action === j.presenceId + "valide"} onClick={() => statuer(j, "valide")}>
          Valider
        </Bouton>
        <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<X size={13} />} chargement={action === j.presenceId + "refuse"} onClick={() => ouvrirRefus(j)}>
          Refuser
        </Bouton>
      </div>
    ) : null;

  return (
    <div>
      <PageHeader
        titre="Justificatifs d'absence"
        cas="CU14"
        description="Examinez le motif et la pièce jointe. Une validation régularise l'absence (l'étudiant en est notifié) ; un refus laisse l'absence comptabilisée."
      />
      {donnees && (
        <section aria-label="Résumé des justificatifs" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Total reçus", valeur: donnees.length, ton: "text-ink" },
            { label: "En attente", valeur: compte("en_attente"), ton: "text-warning" },
            { label: "Validés", valeur: compte("valide"), ton: "text-success" },
            { label: "Refusés", valeur: compte("refuse"), ton: "text-danger" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
              <p className="text-xs text-ink-muted">{stat.label}</p>
              <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
            </Card>
          ))}
        </section>
      )}
      <div role="tablist" aria-label="Filtrer par statut" className="mb-4 flex flex-wrap gap-1 rounded-md border border-border bg-paper p-1">
        {([
          { valeur: "en_attente", libelle: "À traiter" },
          { valeur: "valide", libelle: "Validés" },
          { valeur: "refuse", libelle: "Refusés" },
        ] as const).map((tab) => (
          <button
            key={tab.valeur}
            type="button"
            role="tab"
            aria-selected={onglet === tab.valeur}
            onClick={() => setOnglet(tab.valeur)}
            className={`flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${onglet === tab.valeur ? "bg-surface text-ink" : "text-ink-muted hover:bg-surface/70 hover:text-ink"}`}
          >
            {tab.libelle}
            <span className={`tabular rounded-sm px-1.5 py-0.5 text-[10px] ${onglet === tab.valeur ? "bg-accent-soft text-accent" : "bg-surface text-ink-muted"}`}>
              {compte(tab.valeur)}
            </span>
          </button>
        ))}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide icone={<FileCheck2 size={20} />} titre={onglet === "en_attente" ? "Aucun justificatif à traiter" : "Aucun justificatif"} />}
      <div className="grid items-start gap-3 xl:grid-cols-2">
        {liste.map((j) => (
          <Card key={j.presenceId} className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
            <div className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-sm font-semibold text-accent">
                    {initiales(j)}
                  </span>
                  <div className="min-w-0">
                    <Link href={`/scolarite/etudiants/${j.etudiant.id}`} className="block truncate text-sm font-semibold text-ink hover:text-accent">
                      {j.etudiant.prenom} {j.etudiant.nom}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      <span className="font-mono">{j.etudiant.matricule}</span> · {j.classe}
                    </p>
                  </div>
                </div>
                <BadgeJustificatif statut={j.statut} />
              </div>
              <div className="mt-4 rounded-md border border-line bg-paper/50 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Absence concernée</p>
                <p className="mt-1 text-sm font-semibold text-ink">{j.seance.ue}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{formatDateLongue(j.seance.date)} · {j.seance.heureDebut}–{j.seance.heureFin}</p>
              </div>
              <div className="mt-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Motif déclaré</p>
                <p className="mt-1 text-sm leading-5 text-ink">« {j.motif} »</p>
              </div>
              {j.statut === "refuse" && j.motifRefus && (
                <div className="mt-3 rounded-md border border-danger/20 bg-danger-soft p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-danger">Motif du refus</p>
                  <p className="mt-1 text-sm leading-5 text-danger">{j.motifRefus}</p>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              {j.fichiers.length > 0 ? (
                <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<Images size={13} />} onClick={() => setApercu(j)}>
                  {j.fichiers.length > 1 ? `Examiner les ${j.fichiers.length} pièces jointes` : "Examiner la pièce jointe"}
                </Bouton>
              ) : (
                <span className="text-xs text-ink-muted">Aucune pièce jointe</span>
              )}
              {j.dateValidation && <span className="text-xs text-ink-muted">Traité le {formatHorodatage(j.dateValidation)}</span>}
              {decisions(j)}
            </div>
          </Card>
        ))}
      </div>

      <FenetreRefus
        ouvert={aRefuser !== null}
        description={aRefuser ? `${aRefuser.etudiant.prenom} ${aRefuser.etudiant.nom} — ${aRefuser.seance.ue}, ${formatDateLongue(aRefuser.seance.date)}` : undefined}
        enCours={aRefuser !== null && action === aRefuser.presenceId + "refuse"}
        onAnnuler={() => setARefuser(null)}
        onConfirmer={(motif) => aRefuser && void statuer(aRefuser, "refuse", motif)}
      />

      {apercu && apercu.fichiers.length > 0 && (
        <VisionneuseJustificatif
          pieces={apercu.fichiers}
          titre={`${apercu.etudiant.prenom} ${apercu.etudiant.nom} — ${apercu.seance.ue}`}
          sousTitre={`${apercu.fichiers.length} pièce${apercu.fichiers.length > 1 ? "s" : ""} jointe${apercu.fichiers.length > 1 ? "s" : ""}`}
          onFermer={() => setApercu(null)}
          panneau={<PanneauJustificatif j={apercu} decisions={decisions(apercu)} />}
        />
      )}
    </div>
  );
}

/** Contexte affiché à côté du document : qui, quel cours, quel motif, où en est la décision. */
function PanneauJustificatif({ j, decisions }: { j: JustificatifVue; decisions: ReactNode }) {
  return (
    <div className="flex h-full flex-col gap-4">
      <section className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-sm font-semibold text-accent">
          {initiales(j)}
        </span>
        <div className="min-w-0">
          <Link href={`/scolarite/etudiants/${j.etudiant.id}`} className="block truncate text-sm font-semibold text-ink hover:text-accent">
            {j.etudiant.prenom} {j.etudiant.nom}
          </Link>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            <span className="font-mono">{j.etudiant.matricule}</span> · {j.classe}
          </p>
        </div>
      </section>
      <section className="rounded-md border border-line bg-paper/50 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Absence concernée</p>
        <p className="mt-1 text-sm font-semibold text-ink">{j.seance.ue}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{formatDateLongue(j.seance.date)} · {j.seance.heureDebut}–{j.seance.heureFin}</p>
      </section>
      <section>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Motif déclaré</p>
        <p className="mt-1 text-sm leading-5 text-ink">« {j.motif || "Aucun motif"} »</p>
      </section>
      {j.statut === "refuse" && j.motifRefus && (
        <section className="rounded-md border border-danger/20 bg-danger-soft p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-danger">Motif du refus</p>
          <p className="mt-1 text-sm leading-5 text-danger">{j.motifRefus}</p>
        </section>
      )}
      <section className="flex items-center justify-between gap-2">
        <BadgeJustificatif statut={j.statut} />
        {j.dateValidation && <span className="text-xs text-ink-muted">Traité le {formatHorodatage(j.dateValidation)}</span>}
      </section>
      {j.statut === "en_attente" && (
        <section className="mt-auto border-t border-line pt-4">
          <p className="mb-3 text-xs text-ink-muted">Valider régularise l&apos;absence (l&apos;étudiant est notifié) ; refuser la laisse comptabilisée.</p>
          {decisions}
        </section>
      )}
    </div>
  );
}
