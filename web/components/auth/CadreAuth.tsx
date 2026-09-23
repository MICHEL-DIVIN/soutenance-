import type { ReactNode } from "react";
import { ScanMotif } from "@/components/ui/ScanMotif";

export function CadreAuth({ titre, sousTitre, cas, children }: { titre: string; sousTitre: string; cas: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-paper">
      <aside className="relative hidden w-[42%] max-w-xl flex-col justify-between overflow-hidden bg-ink p-12 text-white lg:flex">
        <ScanMotif className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] text-white/[0.05]" />
        <p className="relative font-display text-3xl font-semibold tracking-tight">
          edu<span className="text-accent">Ka</span>
        </p>
        <div className="relative">
          <p className="font-display text-4xl font-medium leading-tight">
            Suivi pédagogique
            <br />
            et gestion des présences
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
            Plateforme du CFI-CIRAS : pointage par QR dynamique, fiches de cours signées, dossier d&apos;assiduité et pilotage de
            l&apos;enseignement.
          </p>
        </div>
        <p className="relative text-xs text-white/40">CFI-CIRAS · Brazzaville</p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <p className="mb-8 font-display text-3xl font-semibold tracking-tight lg:hidden">
            edu<span className="text-accent">Ka</span>
          </p>
          <div className="mb-6 flex items-center gap-2">
            <h1 className="font-display text-2xl font-medium text-ink">{titre}</h1>
            <span className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">{cas}</span>
          </div>
          <p className="-mt-4 mb-6 text-sm text-ink-muted">{sousTitre}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
