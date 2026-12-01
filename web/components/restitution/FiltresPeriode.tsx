"use client";

import { twMerge } from "tailwind-merge";
import { inputClasses } from "@/components/ui/Modal";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";

export function FiltresPeriode({ du, au, onChange, compact = false }: { du: string; au: string; onChange: (du: string, au: string) => void; compact?: boolean }) {
  return (
    <div className="print:hidden">
      <LibelleFiltre>Période</LibelleFiltre>
      <div className="flex items-center gap-2 text-sm text-ink-muted">
        <input aria-label="Date de début" type="date" className={twMerge(inputClasses, "w-auto rounded-md bg-surface py-2")} value={du} max={au} onChange={(e) => onChange(e.target.value, au)} />
        <span>au</span>
        <input aria-label="Date de fin" type="date" className={twMerge(inputClasses, "w-auto rounded-md bg-surface py-2")} value={au} min={du} onChange={(e) => onChange(du, e.target.value)} />
      </div>
    </div>
  );
}
