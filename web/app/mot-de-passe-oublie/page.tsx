"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Send } from "lucide-react";
import { CadreAuth } from "@/components/auth/CadreAuth";
import { Alerte, Bouton } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";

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
    <CadreAuth titre="Mot de passe oublié" sousTitre="Un code à usage unique vous sera envoyé par SMS." cas="CU26">
      <div className="flex flex-col gap-4 rounded-[20px] bg-surface p-6 card-elevated">
        {erreur && <Alerte>{erreur}</Alerte>}

        {etape === "demande" && (
          <form onSubmit={demander} className="flex flex-col gap-4">
            <FormField label="Identifiant">
              <input className={inputClasses} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} required autoFocus />
            </FormField>
            <FormField label="Numéro de téléphone enregistré sur le compte">
              <input className={inputClasses} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="+242 06 …" inputMode="tel" required />
            </FormField>
            <Bouton type="submit" chargement={enCours} icone={<Send size={15} />}>
              Recevoir un code
            </Bouton>
          </form>
        )}

        {etape === "code" && (
          <form onSubmit={confirmer} className="flex flex-col gap-4">
            {info && <Alerte ton="info">{info}</Alerte>}
            <FormField label="Code reçu par SMS">
              <input className={`${inputClasses} tabular tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} required />
            </FormField>
            <FormField label="Nouveau mot de passe (8 caractères, lettres et chiffres)">
              <input className={inputClasses} type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" required />
            </FormField>
            <FormField label="Confirmation">
              <input className={inputClasses} type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required />
            </FormField>
            <Bouton type="submit" chargement={enCours} icone={<KeyRound size={15} />}>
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
            <Link href="/connexion" className="rounded-full bg-accent px-5 py-2.5 text-center text-sm font-medium text-white hover:bg-accent/90">
              Aller à la connexion
            </Link>
          </>
        )}
      </div>
      <Link href="/connexion" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={15} /> Retour à la connexion
      </Link>
    </CadreAuth>
  );
}
