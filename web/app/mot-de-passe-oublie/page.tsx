"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Send } from "lucide-react";
import { BOUTON_AUTH, CadreAuth, CarteAuth, CHAMP_AUTH } from "@/components/auth/CadreAuth";
import { Alerte, Bouton } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";

export default function PageMotDePasseOublie() {
  const [etape, setEtape] = useState<"demande" | "code" | "termine">("demande");
  const [identifiant, setIdentifiant] = useState("");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const demander = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ message: string }>("auth/mot-de-passe-oublie", { methode: "POST", corps: { identifiant, contact } });
      setInfo(r.message);
      setEtape("code");
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  };

  const confirmer = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (nouveau !== confirmation) {
      setErreur("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }
    setEnCours(true);
    try {
      await api("auth/mot-de-passe-oublie/confirmation", { methode: "POST", corps: { identifiant, code, nouveau } });
      setEtape("termine");
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <CadreAuth titre="Mot de passe oublié" sousTitre="Un code à usage unique vous sera envoyé par SMS.">
      <CarteAuth>
        <div className="flex flex-col gap-4">
        {erreur && <Alerte>{erreur}</Alerte>}

        {etape === "demande" && (
          <form onSubmit={demander} className="flex flex-col gap-4">
            <FormField label="Identifiant">
              <input maxLength={128} className={`${inputClasses} ${CHAMP_AUTH}`} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} required autoFocus />
            </FormField>
            <FormField label="Numéro de téléphone enregistré sur le compte">
              <input maxLength={30} className={`${inputClasses} ${CHAMP_AUTH}`} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} required />
            </FormField>
            <Bouton type="submit" chargement={enCours} icone={<Send size={15} />} className={BOUTON_AUTH}>
              Recevoir un code
            </Bouton>
          </form>
        )}

        {etape === "code" && (
          <form onSubmit={confirmer} className="flex flex-col gap-4">
            {info && <Alerte ton="info">{info}</Alerte>}
            <FormField label="Code reçu par SMS">
              <input className={`${inputClasses} ${CHAMP_AUTH} tabular tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} required />
            </FormField>
            <FormField label="Nouveau mot de passe (8 caractères, lettres et chiffres)">
              <input maxLength={128} className={`${inputClasses} ${CHAMP_AUTH}`} type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" required />
            </FormField>
            <FormField label="Confirmation">
              <input maxLength={128} className={`${inputClasses} ${CHAMP_AUTH}`} type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required />
            </FormField>
            <Bouton type="submit" chargement={enCours} icone={<KeyRound size={15} />} className={BOUTON_AUTH}>
              Enregistrer le nouveau mot de passe
            </Bouton>
            <button type="button" onClick={() => setEtape("demande")} className="text-sm text-ink-muted hover:text-ink">
              Demander un nouveau code
            </button>
          </form>
        )}

        {etape === "termine" && (
          <>
            <Alerte ton="success">Votre mot de passe a été réinitialisé. Vous pouvez vous connecter.</Alerte>
            <Link href="/connexion" className="rounded-xl bg-accent px-5 py-3 text-center text-sm font-medium text-white hover:bg-accent/90">
              Aller à la connexion
            </Link>
          </>
        )}
        </div>
      </CarteAuth>
      <Link href="/connexion" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={15} /> Retour à la connexion
      </Link>
    </CadreAuth>
  );
}
