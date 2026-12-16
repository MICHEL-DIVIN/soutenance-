"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Moon, Sun, Sunrise } from "lucide-react";
import type { Role } from "@/lib/domain";
import { useSessionEspace } from "@/components/layout/SessionEspace";

/** Ce que l'espace permet, en une phrase : le bandeau dit d'abord à quoi sert la page d'entrée. */
const MISSION: Record<Role, string> = {
  etudiant: "Votre emploi du temps, vos présences et le cahier de texte de votre classe, au même endroit.",
  enseignant: "Démarrez vos séances, faites l'appel par QR code et signez les fiches de cours de vos classes.",
  scolarite: "Suivez l'assiduité, traitez les justificatifs d'absence et tenez à jour le dossier des étudiants.",
  direction: "Organisez l'emploi du temps et suivez l'avancement réel des programmes, classe par classe.",
  administrateur: "Gérez les comptes et les accès, réglez la plateforme et surveillez sa bonne marche.",
};

function momentDuJour(): { salut: string; Icone: typeof Sun } {
  const heure = new Date().getHours();
  if (heure < 12) return { salut: "Bonjour", Icone: Sunrise };
  if (heure < 18) return { salut: "Bon après-midi", Icone: Sun };
  return { salut: "Bonsoir", Icone: Moon };
}

function dateLongue(): string {
  const s = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Bandeau d'accueil des pages d'entrée de chaque espace (refonte « carte d'accueil » à photo) : salutation au
 * prénom, mission de l'espace, date du jour, et une ou deux actions directes. `indicateurs` : petites pastilles
 * d'information (ex. « 3 séances aujourd'hui ») fournies par la page, qui seule connaît ses données.
 *
 * À partir de md, la photo occupe la droite du cadre et un panneau vert à bord courbe (doublé d'une bande plus
 * claire) porte le texte à gauche ; en dessous, le panneau couvre tout le bandeau et la photo reste cachée.
 */
export function BandeauAccueil({ actions, indicateurs, className }: { actions?: ReactNode; indicateurs?: ReactNode; className?: string }) {
  const { role, profil } = useSessionEspace();
  const { salut, Icone } = momentDuJour();
  return (
    <section data-visite="bandeau" className={`bandeau-accueil relative overflow-hidden rounded-[26px] text-white print:hidden md:min-h-[250px] xl:min-h-[330px] ${className ?? "mb-6"}`}>
      <div className="bandeau-photo-arrivee pointer-events-none absolute inset-y-0 right-0 hidden w-[58%] md:block" aria-hidden>
        <Image src="/images/photo_accueil_scolarite.jpg" alt="" fill priority sizes="(min-width: 768px) 60vw, 0px" className="object-cover object-[50%_30%]" />
      </div>
      <div className="bandeau-bande pointer-events-none absolute inset-0 hidden md:block" aria-hidden />
      <div className="bandeau-panneau absolute inset-0" aria-hidden />

      <div className="bandeau-entree relative z-10 flex flex-col gap-4 px-6 py-6 sm:px-8 sm:py-7 md:max-w-[46%] xl:max-w-[48%]">
        <div>
          <p className="flex items-center gap-1.5 text-lg font-medium text-white/80">
            {salut} <Icone size={15} className="opacity-80" />
          </p>
          {/* h2 : le titre (h1) de la page reste celui de son en-tête, sous le bandeau. */}
          <h2 className="font-display text-[28px] font-bold leading-tight sm:text-[34px]">Bon retour, {profil.prenom}</h2>
          <p className="mt-2 max-w-md text-[15px] leading-relaxed text-white/90">{MISSION[role]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PastilleBandeau>{dateLongue()}</PastilleBandeau>
          {indicateurs}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </section>
  );
}

/** Pastille d'information du bandeau (fond vert sombre translucide). */
export function PastilleBandeau({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-2 rounded-full bg-black/20 px-4 py-2 text-sm font-medium">{children}</span>;
}

/** Action du bandeau : bouton blanc à texte vert, le contraste le plus fort de la page. */
export function ActionBandeau({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[15px] font-semibold text-accent shadow-sm transition hover:bg-[#f1faf5]">
      {children}
    </Link>
  );
}
