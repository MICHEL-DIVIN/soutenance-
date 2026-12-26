"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { StatutSms } from "@/components/auth/StatutSms";
import { Alerte, Bouton, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import type { EnseignantRef, ReponseSms } from "@/lib/api-types";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";

const VIDE = { nom: "", prenom: "", specialite: "", contact: "" };

/**
 * Création du compte d'un enseignant recruté, par l'administrateur (qui crée tous les comptes du personnel). Un
 * matricule et un mot de passe temporaire sont générés ; ce dernier part par SMS et devra être changé à la première
 * connexion. L'affectation aux ECUE reste à la division des affaires pédagogiques.
 */
export function FenetreCreationEnseignant({ ouverte, onFermer, onCree }: { ouverte: boolean; onFermer: () => void; onCree: () => void }) {
  const notifier = useToast();
  const [form, setForm] = useState(VIDE);
  const [resultat, setResultat] = useState<({ enseignant: EnseignantRef } & ReponseSms) | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const fermer = () => {
    setForm(VIDE);
    setResultat(null);
    setErreur(null);
    onFermer();
  };

  const creer = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ enseignant: EnseignantRef } & ReponseSms>("enseignants", { methode: "POST", corps: form });
      setResultat(r);
      notifier(`Compte créé pour ${r.enseignant.prenom} ${r.enseignant.nom} (${r.enseignant.matricule}).`);
      onCree();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal open={ouverte} onClose={fermer} title="Créer le compte d'un enseignant" description="Un matricule et un mot de passe temporaire sont générés ; ce dernier est envoyé par SMS et devra être changé à la première connexion.">
      {resultat ? (
        <div className="flex flex-col gap-4">
          <Alerte ton="success">
            Compte créé : identifiant <span className="font-mono">{resultat.enseignant.matricule}</span>. La division des affaires pédagogiques peut maintenant lui affecter des ECUE.
          </Alerte>
          <StatutSms sms={resultat.sms} />
          <ModalFooter>
            <Bouton onClick={fermer}>Terminer</Bouton>
          </ModalFooter>
        </div>
      ) : (
        <>
          {erreur && (
            <div className="mb-4">
              <Alerte>{erreur}</Alerte>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
            </FormField>
            <FormField label="Prénom">
              <input maxLength={120} className={inputClasses} value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })} />
            </FormField>
            <FormField label="Spécialité">
              <input maxLength={120} className={inputClasses} value={form.specialite} onChange={(e) => setForm({ ...form, specialite: e.target.value })} />
            </FormField>
            <FormField label="Téléphone">
              <input maxLength={30} className={inputClasses} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
            </FormField>
          </div>
          <ModalFooter>
            <Bouton variante="secondaire" onClick={fermer}>
              Annuler
            </Bouton>
            <Bouton icone={<UserPlus size={15} />} chargement={enCours} disabled={!form.nom.trim() || !form.prenom.trim() || !form.specialite.trim() || !form.contact.trim()} onClick={creer}>
              Créer le compte
            </Bouton>
          </ModalFooter>
        </>
      )}
    </Modal>
  );
}
