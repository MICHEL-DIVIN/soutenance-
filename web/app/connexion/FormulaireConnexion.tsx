"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, LogIn, Smartphone } from "lucide-react";
import { Alerte, Bouton } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import { ROLE_ESPACE, type ProfilSession } from "@/lib/domain";

const COMPTES_DEMO = [
  { identifiant: "direction", role: "Direction pédagogique" },
  { identifiant: "scolarite", role: "Gestionnaire de scolarité" },
  { identifiant: "ENS-0001", role: "Enseignant (Moussa Ndiaye)" },
  { identifiant: "CIRAS-2025-0001", role: "Étudiant délégué (L3 GL)" },
  { identifiant: "CIRAS-2025-0002", role: "Étudiante (L3 GL)" },
];

export function FormulaireConnexion({ demonstration }: { demonstration: boolean }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      const { profil } = await api<{ profil: ProfilSession }>("auth/connexion", { methode: "POST", corps: { identifiant, motDePasse } });
      window.location.href = profil.motDePasseAChanger ? "/changer-mot-de-passe" : ROLE_ESPACE[profil.role];
    } catch (err) {
      setErreur(messageErreur(err));
      setEnCours(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={soumettre} className="flex flex-col gap-4 rounded-[20px] bg-surface p-6 card-elevated">
        {erreur && <Alerte>{erreur}</Alerte>}
        <FormField label="Identifiant (matricule ou identifiant administratif)">
          <input className={inputClasses} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" required autoFocus />
        </FormField>
        <FormField label="Mot de passe">
          <div className="relative">
            <input
              className={`${inputClasses} pr-10`}
              type={visible ? "text" : "password"}
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
            >
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </FormField>
        <div className="flex items-center justify-between">
          <Link href="/mot-de-passe-oublie" className="text-sm font-medium text-accent hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        <Bouton type="submit" chargement={enCours} icone={<LogIn size={16} />} className="w-full">
          Se connecter
        </Bouton>
      </form>

      <p className="flex items-start gap-2.5 rounded-2xl bg-surface/60 px-4 py-3 text-xs leading-relaxed text-ink-muted">
        <Smartphone size={15} className="mt-0.5 shrink-0" />
        Nouvel étudiant ? Votre compte s&apos;active depuis l&apos;application mobile, avec le matricule reçu à l&apos;inscription et votre
        numéro de téléphone.
      </p>

      {demonstration && (
        <details className="rounded-2xl border border-dashed border-border px-4 py-3 text-xs text-ink-muted">
          <summary className="cursor-pointer font-medium text-ink">Comptes de démonstration (mot de passe : Ciras2026)</summary>
          <ul className="mt-3 flex flex-col gap-1.5">
            {COMPTES_DEMO.map((c) => (
              <li key={c.identifiant}>
                <button type="button" onClick={() => { setIdentifiant(c.identifiant); setMotDePasse("Ciras2026"); }} className="font-mono text-accent hover:underline">
                  {c.identifiant}
                </button>{" "}
                — {c.role}
              </li>
            ))}
            <li>
              <span className="font-mono text-ink">ENS-0007</span> / <span className="font-mono">Temp2026</span> — enseignante recrutée (mot de passe temporaire)
            </li>
          </ul>
        </details>
      )}
    </div>
  );
}
