"use client";

import { inputClasses } from "@/components/ui/Modal";

export function FiltresPeriode({ du, au, onChange }: { du: string; au: string; onChange: (du: string, au: string) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-muted print:hidden">
      <span>Du</span>
      <input type="date" className={`${inputClasses} w-auto rounded-full bg-surface py-2`} value={du} max={au} onChange={(e) => onChange(e.target.value, au)} />
      <span>au</span>
      <input type="date" className={`${inputClasses} w-auto rounded-full bg-surface py-2`} value={au} min={du} onChange={(e) => onChange(du, e.target.value)} />
    </div>
  );
}
