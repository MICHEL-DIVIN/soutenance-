"use client";

import { inputClasses } from "@/components/ui/Modal";

export function FiltresPeriode({ du, au, onChange, compact = false }: { du: string; au: string; onChange: (du: string, au: string) => void; compact?: boolean }) {
  return (
    <div className={`${compact ? "grid grid-cols-[auto_minmax(0,1fr)]" : "flex"} min-w-0 items-center gap-2 text-sm text-ink-muted print:hidden`}>
      <span>Du</span>
      <input type="date" className={`${inputClasses} ${compact ? "w-full min-w-0" : "w-auto"} rounded-full bg-surface py-2`} value={du} max={au} onChange={(e) => onChange(e.target.value, au)} />
      <span>au</span>
      <input type="date" className={`${inputClasses} ${compact ? "w-full min-w-0" : "w-auto"} rounded-full bg-surface py-2`} value={au} min={du} onChange={(e) => onChange(du, e.target.value)} />
    </div>
  );
}
