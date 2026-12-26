"use client";

import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { BOUTON_AUTH, CHAMP_AUTH } from "@/components/auth/CadreAuth";
import { Alerte, Bouton } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";

/** Changer son mot de passe (volontaire ou imposé à la première connexion). */
export function FormulaireMotDePasse({ impose = false, cadreAuth = false }: { impose?: boolean; cadreAuth?: boolean }) {
  const champ = cadreAuth ? `${inputClasses} ${CHAMP_AUTH}` : inputClasses;
  const bouton = cadreAuth ? BOUTON_AUTH : "";
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [termine, setTermine] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (nouveau !== confirmation) {
      setErreur("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }
    setEnCours(true);
    try {
      await api("auth/mot-de-passe", { methode: "POST", corps: { actuel, nouveau } });
      setTermine(true);
    } catch (err) {
      setErreur(messageErreur(err));
      setEnCours(false);
    }
  };

  if (termine) {
    return (
      <div className="flex flex-col gap-4">
        <Alerte ton="success">Mot de passe modifié. Toutes vos sessions ont été fermées : reconnectez-vous.</Alerte>
        <Bouton className={bouton} onClick={() => (window.location.href = "/connexion")}>Se reconnecter</Bouton>
      </div>
    );
  }

  return (
    <form onSubmit={soumettre} className="flex flex-col gap-4">
      {impose && <Alerte ton="warning">Vous utilisez un mot de passe temporaire : remplacez-le avant d&apos;accéder à votre espace.</Alerte>}
      {erreur && <Alerte>{erreur}</Alerte>}
      <FormField label={impose ? "Mot de passe temporaire reçu par SMS" : "Mot de passe actuel"}>
        <input maxLength={128} className={champ} type="password" value={actuel} onChange={(e) => setActuel(e.target.value)} autoComplete="current-password" required />
      </FormField>
      <FormField label="Nouveau mot de passe (8 caractères, lettres et chiffres)">
        <input maxLength={128} className={champ} type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" required />
      </FormField>
      <FormField label="Confirmation du nouveau mot de passe">
        <input maxLength={128} className={champ} type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required />
      </FormField>
      <Bouton type="submit" chargement={enCours} icone={<KeyRound size={15} />} className={bouton}>
        Changer le mot de passe
      </Bouton>
    </form>
  );
}
