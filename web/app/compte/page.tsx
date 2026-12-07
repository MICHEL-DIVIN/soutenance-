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
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";

function LigneIdentite({ libelle, valeur }: { libelle: string; valeur: string | null }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3 text-sm last:border-0">
      <span className="text-ink-muted">{libelle}</span>
      <span className="font-medium text-ink">{valeur ?? "-"}</span>
    </div>
  );
}

/** CU34 - Mettre à jour son numéro de téléphone, vérifié par un code à usage unique. */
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
      <p className="text-sm text-ink-muted">
        Numéro actuel : <span className="font-medium text-ink">{actuel}</span>. Il sert à réinitialiser votre mot de passe.
      </p>
      {erreur && <Alerte>{erreur}</Alerte>}
      {etape === "saisie" ? (
        <form onSubmit={demander} className="flex flex-col gap-4">
          <FormField label="Nouveau numéro">
            <input className={inputClasses} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} required />
          </FormField>
          <Bouton type="submit" variante="secondaire" chargement={enCours}>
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
            <Bouton type="submit" chargement={enCours}>
              Confirmer
            </Bouton>
            <Bouton variante="fantome" onClick={() => setEtape("saisie")}>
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

  return (
    <div className="flex flex-col">
      <PageHeader
        titre="Mon compte"
        cas="CU25 · CU34"
        description="Seuls le mot de passe et le numéro de téléphone vous appartiennent : les autres informations sont tenues par l'établissement."
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="flex flex-col">
          <h2 className="mb-2 text-base font-semibold text-ink">Identité</h2>
          <LigneIdentite libelle="Nom" valeur={`${profil.prenom} ${profil.nom}`} />
          <LigneIdentite libelle="Identifiant" valeur={profil.identifiant} />
          {profil.matricule && <LigneIdentite libelle="Matricule" valeur={profil.matricule} />}
          <LigneIdentite libelle="Profil" valeur={roles.map((r) => ROLE_LIBELLE[r]).join(" · ") + (profil.estDelegue ? " · délégué" : "")} />
          <LigneIdentite libelle="Téléphone" valeur={profil.contact ?? "Non renseigné"} />
          <p className="mt-3 text-xs text-ink-muted">Une erreur sur votre nom ou votre matricule ? Adressez-vous à la Scolarité.</p>
        </Card>
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-ink">
            <ShieldCheck size={17} className="text-accent" /> Mot de passe
          </h2>
          <FormulaireMotDePasse />
        </Card>
        <Card>
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-ink">
            <Phone size={17} className="text-accent" /> Téléphone
          </h2>
          <ChangementTelephone actuel={profil.contact ?? ""} onChange={(p) => setDonnees({ profil: p, roles })} />
        </Card>
      </div>
    </div>
  );
}
