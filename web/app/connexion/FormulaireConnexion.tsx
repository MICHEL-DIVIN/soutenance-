"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { BOUTON_AUTH, CHAMP_AUTH, CarteAuth } from "@/components/auth/CadreAuth";
import { Alerte } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import { ROLE_ESPACE, type ProfilSession } from "@/lib/domain";

const MOT_DE_PASSE_DEMO = "Demo2026!";
const COMPTES_DEMO = [
  { identifiant: "DIRECTION", role: "Direction" },
  { identifiant: "SCOLARITE", role: "Scolarité" },
  { identifiant: "ENS-0001", role: "Enseignant" },
  { identifiant: "CIRAS-0001", role: "Étudiant" },
  { identifiant: "CIRAS-2026-0002", role: "Délégué" },
];

const LABEL = "text-sm font-medium text-slate-700";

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
      const { profil } = await api<{ profil: ProfilSession }>("auth/connexion", {
        methode: "POST",
        corps: { identifiant, motDePasse },
      });
      window.location.href = profil.motDePasseAChanger ? "/changer-mot-de-passe" : ROLE_ESPACE[profil.role];
    } catch (err) {
      setErreur(messageErreur(err));
      setEnCours(false);
    }
  };

  return (
    <>
      {enCours && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-white/70 px-5"
          role="status"
          aria-live="polite"
          aria-label="Connexion en cours"
        >
          <div className="flex items-center gap-3 rounded-md border border-slate-200 bg-white px-5 py-4">
            <Loader2 size={20} className="animate-spin text-[#0f7a5a] motion-reduce:animate-none" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Connexion en cours</p>
              <p className="text-xs text-slate-500">Préparation de votre espace</p>
            </div>
          </div>
        </div>
      )}

      <CarteAuth>
        <form onSubmit={soumettre} className="flex flex-col gap-4">
          {erreur && <Alerte>{erreur}</Alerte>}

          <FormField label="Identifiant ou matricule" htmlFor="identifiant" labelClassName={LABEL}>
            <input
              id="identifiant"
              className={`${inputClasses} ${CHAMP_AUTH}`}
              value={identifiant}
              onChange={(e) => setIdentifiant(e.target.value)}
              autoComplete="username"
              required
              placeholder="Ex. CIRAS-2026-0002"
            />
          </FormField>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <label htmlFor="mot-de-passe" className={LABEL}>
                Mot de passe
              </label>
              <Link
                href="/mot-de-passe-oublie"
                className="text-sm font-medium text-[#123c78] underline-offset-4 hover:underline"
              >
                Mot de passe oublié ?
              </Link>
            </div>
            <div className="relative">
              <input
                id="mot-de-passe"
                className={`${inputClasses} ${CHAMP_AUTH} pr-11`}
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
                aria-pressed={visible}
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-2 text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#123c78]"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={enCours} className={`${BOUTON_AUTH} w-full`}>
            Accéder à mon espace
          </button>
        </form>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <p className="text-sm font-medium text-slate-900">Première connexion ?</p>
          <p className="mt-1 text-sm leading-5 text-slate-600">
            Les étudiants activent leur compte depuis l’application mobile, avec le matricule remis à l’inscription.
          </p>
        </div>

        {demonstration && (
          <details className="group mt-4 rounded-sm border border-dashed border-slate-300 px-3 py-2.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-slate-700 [&::-webkit-details-marker]:hidden">
              Comptes de démonstration
              <span aria-hidden="true" className="text-slate-400 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-3 text-xs text-slate-600">
              Mot de passe commun : <span className="font-mono font-semibold text-slate-900">{MOT_DE_PASSE_DEMO}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COMPTES_DEMO.map((c) => (
                <button
                  key={c.identifiant}
                  type="button"
                  title={c.identifiant}
                  onClick={() => {
                    setIdentifiant(c.identifiant);
                    setMotDePasse(MOT_DE_PASSE_DEMO);
                  }}
                  className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#123c78] hover:text-[#123c78] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#123c78]"
                >
                  {c.role}
                </button>
              ))}
            </div>
          </details>
        )}
      </CarteAuth>
    </>
  );
}