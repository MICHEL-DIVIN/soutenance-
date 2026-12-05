import Image from "next/image";
import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { ScanMotif } from "@/components/ui/ScanMotif";

export const CHAMP_AUTH = "auth-login-input h-12 border-[#dce8ee] bg-white text-sm placeholder:text-[#8093ad] focus:border-[#5b8dbd] focus:ring-4 focus:ring-[#5b8dbd]/10 2xl:h-[58px] 2xl:text-base";
export const BOUTON_AUTH = "h-12 rounded-2xl bg-gradient-to-r from-[#13b982] to-[#078d62] px-6 text-sm font-bold text-white shadow-[0_9px_22px_rgba(8,157,108,0.2)] hover:brightness-[0.98] 2xl:h-[58px] 2xl:text-[15px]";

export function CarteAuth({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-[#e7eff3] bg-white/95 p-4 shadow-[0_18px_55px_rgba(38,93,131,0.09)] sm:p-5 lg:p-6 2xl:p-[34px]">
      {children}
      <footer className="mt-4 flex items-center justify-center gap-3 text-[10px] text-[#91a4be] sm:text-[11px] 2xl:mt-6">
        <span className="h-px w-7 bg-[#dce8f0]" />
        <span>CFI-CIRAS · Plateforme de suivi pédagogique</span>
        <span className="h-px w-7 bg-[#dce8f0]" />
      </footer>
    </section>
  );
}

export function CadreAuth({ titre, sousTitre, children }: { titre: string; sousTitre: string; cas?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-[#f0f9f7] px-12 py-10 lg:flex xl:px-16 2xl:px-20">
        <ScanMotif className="pointer-events-none absolute -right-28 -top-28 h-[38rem] w-[38rem] text-emerald-700/[0.055]" />
        <div className="relative z-10">
          <Image src="/images/logo_eduka.png" alt="eduKa" width={420} height={193} priority className="h-[60px] w-auto object-contain object-left 2xl:h-[74px]" />
        </div>
        <div className="relative z-10 -mt-3 max-w-[780px]">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">CFI-CIRAS · Brazzaville</p>
          <h2 className="font-display text-[2.7rem] font-bold leading-[1.04] tracking-[-0.04em] text-[#123c78] 2xl:text-[3.55rem]">
            Le suivi pédagogique,<br />
            <span className="text-emerald-700">en toute simplicité.</span>
          </h2>
          <p className="mt-4 max-w-[620px] text-[15px] leading-6 text-[#657fa5]">
            Suivez la progression, gérez les parcours,<br /> et accompagnez la réussite de chaque apprenant.
          </p>
        </div>
        <div className="relative z-10 mx-auto h-[clamp(230px,47vh,460px)] w-full max-w-[670px]">
          <div aria-hidden="true" className="auth-hero-haze" />
          <Image src="/images/hero_connexion_etudiants.png" alt="Étudiants du CFI-CIRAS" fill priority sizes="(max-width: 1280px) 44vw, 670px" className="object-contain object-bottom" />
          <div aria-hidden="true" className="auth-hero-fade" />
        </div>
        <div className="pointer-events-none absolute -bottom-32 -left-28 h-72 w-72 rounded-full bg-emerald-300/25 blur-3xl" />
      </aside>

      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_80%_20%,rgba(222,245,233,0.32),transparent_48%),#fff] px-5 py-3 sm:px-10 lg:px-12 xl:px-16 2xl:px-20 2xl:py-10">
        <div aria-hidden="true" className="auth-corner-glow auth-corner-glow-menthe" />
        <div aria-hidden="true" className="auth-corner-glow auth-corner-glow-green" />
        <p className="pointer-events-none absolute right-8 top-7 hidden -rotate-6 font-serif text-sm italic leading-[1.05] text-[#456a9f]/70 xl:block 2xl:right-14 2xl:top-10 2xl:text-base">
          Apprendre<br />aujourd’hui,<br />réussir demain
          <span className="mx-auto mt-2 block h-0.5 w-10 rotate-[-18deg] bg-emerald-600" />
        </p>
        <div className="relative z-10 w-full max-w-[800px] lg:w-[94%]">
          <header className="mb-4 flex items-center gap-4 sm:mb-5 2xl:mb-8">
            <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-2xl bg-[#eef7fb] text-[#17447f] sm:h-[68px] sm:w-[68px] 2xl:h-[84px] 2xl:w-[84px]">
              <UserRound size={34} className="2xl:h-[42px] 2xl:w-[42px]" strokeWidth={1.8} />
            </span>
            <div>
              <h1 className="font-display text-[2rem] font-bold leading-tight tracking-[-0.035em] text-[#123c78] sm:text-[2.25rem]">{titre}</h1>
              <p className="mt-1 text-sm text-[#7187a6] sm:text-base">{sousTitre}</p>
            </div>
          </header>

          {children}
          <div className="relative mx-auto mt-6 h-36 w-full max-w-[320px] lg:hidden">
            <Image src="/images/hero_connexion_etudiants.png" alt="Étudiants du CFI-CIRAS" fill sizes="320px" className="object-contain" />
          </div>
        </div>
      </main>
    </div>
  );
}
