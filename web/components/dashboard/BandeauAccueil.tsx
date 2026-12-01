"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, Moon, Sun, Sunrise } from "lucide-react";
import type { Role } from "@/lib/domain";
import { useSessionEspace } from "@/components/layout/SessionEspace";
import { IllustrationAccueil } from "./IllustrationAccueil";

/** Ce que l'espace permet, en une phrase : le bandeau dit d'abord à quoi sert la page d'entrée. */
const MISSION: Record<Role, string> = {
  etudiant: "Votre emploi du temps, vos présences et le cahier de texte de votre classe, au même endroit.",
  enseignant: "Démarrez vos séances, faites l'appel par QR code et signez les fiches de cours de vos classes.",
  scolarite: "Suivez l'assiduité, traitez les justificatifs d'absence et tenez à jour le dossier des étudiants.",
  direction: "Organisez l'emploi du temps et suivez l'avancement réel des programmes, classe par classe.",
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
 * Bandeau d'accueil des pages d'entrée de chaque espace (refonte inspirée d'un tableau de bord à carte d'accueil) :
 * salutation au prénom, mission de l'espace, date du jour, et une ou deux actions directes. `indicateurs` : petites
 * pastilles d'information (ex. « 3 séances aujourd'hui ») fournies par la page, qui seule connaît ses données.
 */
export function BandeauAccueil({ actions, indicateurs, className }: { actions?: ReactNode; indicateurs?: ReactNode; className?: string }) {
  const { role, profil } = useSessionEspace();
  const { salut, Icone } = momentDuJour();
  return (
    <section data-visite="bandeau" className={`bandeau-accueil relative overflow-hidden rounded-[26px] px-6 py-6 text-white sm:px-8 sm:py-7 print:hidden ${className ?? "mb-6"}`}>
      <div className="bandeau-entree relative z-10 flex flex-col gap-4 md:max-w-[62%]">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-white/80">
            <Icone size={16} /> {salut}
          </p>
          {/* h2 : le titre (h1) de la page reste celui de son en-tête, sous le bandeau. */}
          <h2 className="mt-1 font-display text-[26px] leading-tight sm:text-[32px]">
            Bon retour, <span className="font-bold">{profil.prenom}</span>
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/80">{MISSION[role]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[13px] font-medium backdrop-blur-sm">
            <CalendarDays size={15} /> {dateLongue()}
          </span>
          {indicateurs}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <IllustrationAccueil className="illu-arrivee pointer-events-none absolute -bottom-3 right-2 hidden h-[118%] max-h-[250px] md:block" />
    </section>
  );
}

/** Pastille d'information du bandeau (fond blanc translucide). */
export function PastilleBandeau({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[13px] font-medium backdrop-blur-sm">{children}</span>;
}

/** Action du bandeau : bouton blanc à texte vert, le contraste le plus fort de la page. */
export function ActionBandeau({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-accent shadow-sm transition hover:bg-[#f1faf5]">
      {children}
    </Link>
  );
}
