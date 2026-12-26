"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, GraduationCap, KeyRound, LogIn, UserRound, UsersRound } from "lucide-react";
import { CarteAuth } from "@/components/auth/CadreAuth";
import { Alerte } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import { ROLE_ESPACE, type ProfilSession } from "@/lib/domain";

const MOT_DE_PASSE_DEMO = "Demo2026!";
const COMPTES_DEMO = [
  { identifiant: "DAP-DC-01-26", role: "Affaires pédagogiques" },
  { identifiant: "DSE-SC-01-26", role: "Scolarité et examens" },
  { identifiant: "ENS-0001", role: "Enseignant" },
  { identifiant: "CIRAS-0001", role: "Étudiant" },
  { identifiant: "CIRAS-2026-0002", role: "Délégué" },
];

const champ = "auth-login-input h-12 border-[#dce8ee] bg-white pl-12 text-sm placeholder:text-[#8093ad] focus:border-[#5b8dbd] focus:ring-4 focus:ring-[#5b8dbd]/10 2xl:h-[62px] 2xl:text-base";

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
    <>
    {enCours && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white/65 px-5 backdrop-blur-[5px]" role="status" aria-live="polite" aria-label="Connexion en cours">
        <div className="flex min-w-[220px] flex-col items-center rounded-3xl border border-[#e5eef2] bg-white/95 px-8 py-7 shadow-[0_20px_70px_rgba(31,77,112,0.18)]">
          <div className="auth-loader-orbit" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="auth-loader-bead" style={{ transform: `rotate(${i * 45}deg) translateY(-25px)`, animationDelay: `${i * -0.08}s` }} />
            ))}
            <span className="auth-loader-core" />
          </div>
          <p className="mt-5 text-sm font-bold text-[#153c70]">Connexion en cours</p>
          <p className="mt-1 text-xs text-[#7187a6]">Préparation de votre espace…</p>
        </div>
      </div>
    )}
    <CarteAuth>
    <div className="flex flex-col gap-2.5 2xl:gap-3.5">
      <form onSubmit={soumettre} className="flex flex-col gap-3 2xl:gap-6">
        {erreur && <Alerte>{erreur}</Alerte>}
          <FormField label="Identifiant ou matricule" htmlFor="identifiant" labelClassName="text-[13px] font-bold tracking-[-0.01em] text-[#153c70] 2xl:text-[15px]" className="2xl:gap-2">
          <div className="relative">
            <UserRound aria-hidden="true" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#6682a8]" />
            <input maxLength={128} id="identifiant" className={`${inputClasses} ${champ}`} value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" required placeholder="Ex. LIC-INFO1A-AP-01-26" />
          </div>
        </FormField>
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 2xl:mb-2">
            <label htmlFor="mot-de-passe" className="text-[13px] font-bold tracking-[-0.01em] text-[#153c70] 2xl:text-[15px]">Mot de passe</label>
            <Link href="/mot-de-passe-oublie" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 2xl:text-[13px]">
              Mot de passe oublié ? <ArrowRight size={14} />
            </Link>
          </div>
            <div className="relative">
            <KeyRound aria-hidden="true" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#6682a8]" />
            <input maxLength={128} id="mot-de-passe" className={`${inputClasses} ${champ} pr-12`} type={visible ? "text" : "password"} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="current-password" required />
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#6682a8] transition-colors hover:text-[#153c70] focus-visible:outline-2 focus-visible:outline-accent">
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={enCours} className="mt-0.5 inline-flex h-12 w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-[#13b982] to-[#078d62] px-6 text-sm font-bold text-white shadow-[0_9px_22px_rgba(8,157,108,0.2)] transition-[filter,transform] hover:brightness-[0.98] active:scale-[0.99] disabled:cursor-wait disabled:opacity-75 2xl:mt-1 2xl:h-16 2xl:text-[15px]">
          <LogIn size={19} />
          <span className="flex-1 text-center">Accéder à mon espace</span>
          <ArrowRight size={19} />
        </button>
      </form>

      <div className="mt-0.5 flex items-center gap-3 rounded-2xl bg-[#edf8f6] px-3.5 py-3 sm:px-4 2xl:gap-4 2xl:px-6 2xl:py-[18px]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d7f1e9] text-[#159778] 2xl:h-12 2xl:w-12"><UsersRound size={22} fill="currentColor" strokeWidth={1.5} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-[#153c70] 2xl:text-[15px]">Nouveau sur eduKa ?</p>
          <p className="mt-0.5 text-xs leading-[1.1rem] text-[#7187a6] 2xl:text-sm 2xl:leading-5">Les étudiants activent leur compte depuis l’application mobile, avec le matricule remis à l’inscription.</p>
        </div>
        <ArrowRight size={19} className="hidden shrink-0 text-emerald-600 sm:block" />
      </div>

      {demonstration && (
        <details className="group rounded-2xl bg-[#f1f7fb] px-3.5 py-2.5 sm:px-4 2xl:px-5 2xl:py-3">
          <summary className="flex cursor-pointer list-none items-center gap-4 [&::-webkit-details-marker]:hidden">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dceeff] text-[#1682df] 2xl:h-11 2xl:w-11"><GraduationCap size={21} fill="currentColor" strokeWidth={1.5} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-[#153c70] 2xl:text-[15px]">Accès de démonstration</span>
              <span className="mt-0.5 block text-xs leading-4 text-[#7187a6] 2xl:text-[13px] 2xl:leading-5">Tester l’espace avec un compte de démonstration</span>
            </span>
            <ArrowRight size={19} className="shrink-0 text-[#4c8dc4] transition-transform group-open:rotate-90" />
          </summary>
          <div className="ml-[3.75rem] mt-3 border-t border-[#dce8f0] pt-3">
            <p className="text-xs text-[#7187a6]">Mot de passe : <span className="font-mono font-semibold text-[#153c70]">{MOT_DE_PASSE_DEMO}</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COMPTES_DEMO.map((c) => (
                <button key={c.identifiant} type="button" title={c.identifiant} onClick={() => { setIdentifiant(c.identifiant); setMotDePasse(MOT_DE_PASSE_DEMO); }} className="rounded-full border border-[#d4e2eb] bg-white px-3 py-1.5 text-xs font-semibold text-[#375a84] transition-colors hover:border-emerald-500 hover:text-emerald-700">
                  {c.role}
                </button>
              ))}
            </div>
          </div>
        </details>
      )}
    </div>
    </CarteAuth>
    </>
  );
}
