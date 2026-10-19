import type { ReactNode } from "react";

export function BarreFiltres({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section aria-label="Recherche et filtres" className={`mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_2px_8px_rgba(30,42,59,0.035)] sm:gap-4 sm:px-5 ${className}`}>
      {children}
    </section>
  );
}

export function LibelleFiltre({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-muted">{children}</span>;
}
