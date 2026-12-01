"use client";

import { useState, type FormEvent } from "react";
import { Phone, ShieldCheck } from "lucide-react";
import { FormulaireMotDePasse } from "@/components/auth/FormulaireMotDePasse";
import { StatutSms } from "@/components/auth/StatutSms";
import { Card } from "@/components/ui/Card";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { ReponseSms } from "@/lib/api-types";
import { ROLE_LIBELLE, type ProfilSession, type Role } from "@/lib/domain";

function LigneIdentite({ libelle, valeur }: { libelle: string; valeur: string | null }) {
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start gap-3 border-b border-line py-3 last:border-0">
      <span className="pt-0.5 text-xs font-medium text-ink-muted">{libelle}</span>
      <span className="min-w-0 break-words text-right text-sm font-medium text-ink">{valeur ?? "—"}</span>
    </div>
  );
}

/** CU34 — Mettre à jour son numéro de téléphone, vérifié par un code à usage unique. */
function ChangementTelephone({ actuel, onChange }: { actuel: string; onChange: (profil: ProfilSession) => void }) {
  const notifier = useToast();
  const [etape, setEtape] = useState<"saisie" | "code">("saisie");
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [sms, setSms] = useState<ReponseSms["sms"]>();
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const demander = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<ReponseSms>("auth/telephone", { methode: "POST", corps: { nouveauContact: contact } });
      setSms(r.sms);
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
    setEnCours(true);
    try {
      const r = await api<{ profil: ProfilSession }>("auth/telephone/confirmation", { methode: "POST", corps: { code } });
      onChange(r.profil);
      notifier("Numéro de téléphone mis à jour. L'ancien numéro a été informé du changement.");
      setEtape("saisie");
      setContact("");
      setCode("");
      setSms(undefined);
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-line bg-paper/50 px-3 py-2.5">
        <p className="text-[11px] font-medium text-ink-muted">Numéro actuellement associé</p>
        <p className="mt-1 text-sm font-semibold text-ink">{actuel || "Non renseigné"}</p>
        <p className="mt-1 text-xs leading-5 text-ink-muted">Ce numéro sert à sécuriser votre compte et à réinitialiser votre mot de passe.</p>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {etape === "saisie" ? (
        <form onSubmit={demander} className="flex flex-col gap-4">
          <FormField label="Nouveau numéro">
            <input className={inputClasses} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="+242 06 …" inputMode="tel" required />
          </FormField>
          <Bouton className="rounded-md" type="submit" variante="secondaire" chargement={enCours}>
            Recevoir un code de vérification
          </Bouton>
        </form>
      ) : (
        <form onSubmit={confirmer} className="flex flex-col gap-4">
          <StatutSms sms={sms} />
          <FormField label="Code reçu sur le nouveau numéro">
            <input className={`${inputClasses} tabular tracking-[0.3em]`} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} required />
          </FormField>
          <div className="flex gap-2">
            <Bouton className="rounded-md" type="submit" chargement={enCours}>
              Confirmer
            </Bouton>
            <Bouton className="rounded-md" variante="fantome" onClick={() => setEtape("saisie")}>
              Annuler
            </Bouton>
          </div>
        </form>
      )}
    </div>
  );
}

export default function PageCompte() {
  const { donnees, setDonnees } = useDonnees<{ profil: ProfilSession; roles: Role[] }>("auth/moi");
  if (!donnees) return <Chargement />;
  const { profil, roles } = donnees;
  const initiales = `${profil.prenom.charAt(0)}${profil.nom.charAt(0)}`.toUpperCase();

  return (
    <div className="flex flex-col">
      <PageHeader
        titre="Mon compte"
        cas="CU25 · CU34"
        description="Seuls le mot de passe et le numéro de téléphone vous appartiennent : les autres informations sont tenues par l'établissement."
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          <div className="border-b border-line bg-paper/50 px-5 py-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-accent-soft font-display text-lg font-semibold text-accent">
                {initiales}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Profil personnel</p>
                <h2 className="mt-1 truncate text-base font-semibold text-ink">{profil.prenom} {profil.nom}</h2>
                <p className="mt-0.5 truncate text-xs text-ink-muted">{profil.identifiant}</p>
              </div>
            </div>
          </div>
          <div className="p-5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">Informations du compte</h3>
              <span className="rounded-sm border border-border bg-surface px-2 py-1 text-[10px] font-medium text-ink-muted">Lecture seule</span>
            </div>
            <div>
              <LigneIdentite libelle="Nom complet" valeur={`${profil.prenom} ${profil.nom}`} />
              <LigneIdentite libelle="Identifiant" valeur={profil.identifiant} />
              {profil.matricule && <LigneIdentite libelle="Matricule" valeur={profil.matricule} />}
              <LigneIdentite libelle="Rôle(s)" valeur={roles.map((r) => ROLE_LIBELLE[r]).join(" · ") + (profil.estDelegue ? " · délégué" : "")} />
              <LigneIdentite libelle="Téléphone" valeur={profil.contact ?? "Non renseigné"} />
            </div>
            <p className="mt-4 rounded-md border border-line px-3 py-2.5 text-xs leading-5 text-ink-muted">
              Pour corriger votre nom ou votre matricule, contactez le service de la Scolarité.
            </p>
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
            <div className="flex items-center gap-3 border-b border-line px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-soft text-accent"><ShieldCheck size={17} /></span>
              <div>
                <h2 className="text-sm font-semibold text-ink">Sécurité du compte</h2>
                <p className="mt-0.5 text-xs text-ink-muted">Mettez à jour votre mot de passe régulièrement.</p>
              </div>
            </div>
            <div className="p-5"><FormulaireMotDePasse /></div>
          </Card>
          <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
            <div className="flex items-center gap-3 border-b border-line px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent-soft text-accent"><Phone size={17} /></span>
              <div>
                <h2 className="text-sm font-semibold text-ink">Numéro de téléphone</h2>
                <p className="mt-0.5 text-xs text-ink-muted">Vérifiez le nouveau numéro par SMS avant son activation.</p>
              </div>
            </div>
            <div className="p-5">
              <ChangementTelephone actuel={profil.contact ?? ""} onChange={(p) => setDonnees({ profil: p, roles })} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
