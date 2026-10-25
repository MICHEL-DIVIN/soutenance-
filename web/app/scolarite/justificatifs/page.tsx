"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, FileCheck2, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeJustificatif, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { api, messageErreur, urlApi, useDonnees } from "@/lib/client/api";
import type { JustificatifVue } from "@/lib/api-types";
import type { StatutJustificatif } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";

export default function PageJustificatifs() {
  const notifier = useToast();
  const [onglet, setOnglet] = useState<StatutJustificatif>("en_attente");
  const { donnees, erreur, recharger } = useDonnees<JustificatifVue[]>("justificatifs?statut=tous");
  const [apercu, setApercu] = useState<JustificatifVue | null>(null);
  const [piece, setPiece] = useState(0); // pièce affichée dans l'aperçu quand le justificatif en compte plusieurs
  const [action, setAction] = useState<string | null>(null);

  // "valide"/"refuse" : la valeur attendue par `DecisionJustificatifDto` côté backend, pas l'infinitif du bouton.
  const statuer = async (j: JustificatifVue, decision: "valide" | "refuse") => {
    setAction(j.presenceId + decision);
    try {
      await api(`presences/${j.presenceId}/decision`, { methode: "POST", corps: { decision } });
      notifier(
        decision === "valide"
          ? `Absence régularisée pour ${j.etudiant.prenom} ${j.etudiant.nom}.`
          : `Justificatif refusé : l'absence reste comptabilisée.`
      );
      setApercu(null);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  const compte = (s: StatutJustificatif) => donnees?.filter((j) => j.statut === s).length ?? 0;
  const liste = donnees?.filter((j) => j.statut === onglet) ?? [];

  const decisions = (j: JustificatifVue) =>
    j.statut === "en_attente" ? (
      <div className="flex gap-2">
        <Bouton taille="sm" icone={<Check size={13} />} chargement={action === j.presenceId + "valide"} onClick={() => statuer(j, "valide")}>
          Valider
        </Bouton>
        <Bouton taille="sm" variante="secondaire" icone={<X size={13} />} chargement={action === j.presenceId + "refuse"} onClick={() => statuer(j, "refuse")}>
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
      <div className="mb-5">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { valeur: "en_attente", libelle: "En attente", compteur: compte("en_attente") },
            { valeur: "valide", libelle: "Validés", compteur: compte("valide") },
            { valeur: "refuse", libelle: "Refusés", compteur: compte("refuse") },
          ]}
        />
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide icone={<FileCheck2 size={20} />} titre={onglet === "en_attente" ? "Aucun justificatif à traiter" : "Aucun justificatif"} />}
      <div className="grid gap-4 xl:grid-cols-2">
        {liste.map((j) => (
          <Card key={j.presenceId} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link href={`/scolarite/etudiants/${j.etudiant.id}`} className="font-semibold text-ink hover:text-accent">
                  {j.etudiant.prenom} {j.etudiant.nom}
                </Link>
                <p className="text-xs text-ink-muted">
                  <span className="font-mono">{j.etudiant.matricule}</span> · {j.classe}
                </p>
              </div>
              <BadgeJustificatif statut={j.statut} />
            </div>
            <p className="text-sm text-ink-muted">
              Absence au cours <span className="font-medium text-ink">{j.seance.ue}</span> — {formatDateLongue(j.seance.date)}, {j.seance.heureDebut}–{j.seance.heureFin}
            </p>
            <p className="rounded-2xl bg-paper px-4 py-3 text-sm text-ink">« {j.motif} »</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {j.fichiers.length > 0 ? (
                <Bouton taille="sm" variante="fantome" icone={<ExternalLink size={13} />} onClick={() => { setApercu(j); setPiece(0); }}>
                  {j.fichiers.length > 1 ? `Examiner les ${j.fichiers.length} pièces jointes` : "Examiner la pièce jointe"}
                </Bouton>
              ) : (
                <span className="text-xs text-ink-muted">Aucune pièce jointe</span>
              )}
              {j.dateValidation && <span className="text-xs text-ink-muted">Traité le {j.dateValidation}</span>}
              {decisions(j)}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={apercu !== null} onClose={() => setApercu(null)} width="max-w-4xl" title="Pièce justificative" description={apercu ? `${apercu.etudiant.prenom} ${apercu.etudiant.nom} — ${apercu.motif}` : undefined}>
        {apercu && apercu.fichiers.length > 0 && (
          <>
            {apercu.fichiers.length > 1 && (
              <div role="tablist" aria-label="Pièces du justificatif" className="mb-3 flex flex-wrap gap-2">
                {apercu.fichiers.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={i === piece}
                    onClick={() => setPiece(i)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${i === piece ? "bg-accent text-white" : "bg-paper text-ink hover:bg-border"}`}
                  >
                    Pièce {i + 1}
                  </button>
                ))}
              </div>
            )}
            <iframe src={urlApi(apercu.fichiers[piece]?.url ?? apercu.fichiers[0].url)} title="Pièce justificative" className="h-[60vh] w-full rounded-xl border border-border bg-paper" />
            <p className="mt-2 text-xs text-ink-muted">
              <a href={urlApi(apercu.fichiers[piece]?.url ?? apercu.fichiers[0].url)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                Ouvrir dans un nouvel onglet
              </a>
            </p>
            <ModalFooter>
              {decisions(apercu)}
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}
