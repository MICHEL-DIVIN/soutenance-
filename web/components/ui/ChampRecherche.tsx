"use client";

import { Search, X } from "lucide-react";

export function ChampRecherche({
  value,
  onChange,
  placeholder = "Rechercher…",
  label,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
}) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
      <input
        type="search"
        aria-label={label}
        className="h-11 w-full rounded-full border border-border bg-surface pl-11 pr-10 text-sm text-ink shadow-sm outline-none transition placeholder:text-ink-muted/75 focus:border-accent/50 focus:ring-4 focus:ring-accent/10"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button type="button" aria-label="Effacer la recherche" onClick={() => onChange("")} className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
