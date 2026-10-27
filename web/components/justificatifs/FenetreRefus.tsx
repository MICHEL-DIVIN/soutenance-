"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Bouton } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";

/** Motifs de refus fréquents, proposés en un clic (modifiables avant l'envoi). */
const MOTIFS_COURANTS = [
  "Pièce illisible : merci de la reprendre en entier.",
  "Document sans cachet ni signature.",
  "Les dates ne couvrent pas la séance manquée.",
  "Document non recevable pour ce type d'absence.",
];

/**
 * Refus d'un justificatif : le motif est obligatoire (le serveur l'exige aussi) et l'étudiant le lira, dans
 * l'application comme dans la notification. Partagée par la page des justificatifs et le dossier de l'étudiant.
 */
export function FenetreRefus({
  ouvert,
  description,
  enCours,
  onAnnuler,
  onConfirmer,
}: {
  ouvert: boolean;
  description?: string;
  enCours: boolean;
  onAnnuler: () => void;
  onConfirmer: (motif: string) => void;
}) {
  const [motif, setMotif] = useState("");
  const fermer = () => {
    setMotif("");
    onAnnuler();
  };
  return (
    <Modal open={ouvert} onClose={fermer} title="Refuser le justificatif" description={description}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (motif.trim()) onConfirmer(motif.trim());
        }}
        className="flex flex-col gap-4"
      >
        <FormField label="Motif du refus (visible par l'étudiant)">
          <textarea
            className={`${inputClasses} min-h-28`}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            maxLength={500}
            placeholder="Ex. Le certificat est illisible : merci de le photographier en entier."
            required
            autoFocus
          />
        </FormField>
        <div className="flex flex-wrap gap-2">
          {MOTIFS_COURANTS.map((m) => (
            <button key={m} type="button" onClick={() => setMotif(m)} className="rounded-full border border-border px-3 py-1 text-xs text-ink hover:border-accent hover:text-accent">
              {m}
            </button>
          ))}
        </div>
        <p className="text-xs text-ink-muted">L&apos;absence reste comptabilisée ; l&apos;étudiant est notifié et peut déposer un nouveau justificatif.</p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={fermer}>
            Annuler
          </Bouton>
          <Bouton type="submit" variante="danger" icone={<X size={15} />} chargement={enCours} disabled={!motif.trim()}>
            Refuser
          </Bouton>
        </ModalFooter>
      </form>
    </Modal>
  );
}
