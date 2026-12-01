"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export function Select({
  value,
  onChange,
  options,
  placeholder = "Sélectionner...",
  error = false,
  disabled = false,
  variant = "field",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
  /** "field" : formulaire modal ; "pill" : filtre de barre d'outils ; "filter" : filtre à coins modérés. */
  variant?: "field" | "pill" | "filter";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  const triggerBase =
    "flex items-center gap-2 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";
  const triggerVariant =
    variant === "pill"
      ? `justify-between whitespace-nowrap rounded-full border border-border bg-surface px-4 py-2.5 text-ink hover:bg-ink/[0.02] ${className.includes("w-full") ? "w-full" : ""}`
      : variant === "filter"
        ? `w-full justify-between rounded-md border border-border bg-surface px-3 py-2.5 text-ink hover:bg-ink/[0.02]`
      : `w-full justify-between rounded-xl border bg-paper px-3 py-2.5 ${
          error ? "border-danger ring-1 ring-danger/30" : open ? "border-accent" : "border-border"
        } ${selected ? "text-ink" : "text-ink-muted"}`;

  return (
    <div ref={ref} className={`relative ${variant === "field" ? "w-full" : "inline-block"} ${className}`}>
      <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} className={`${triggerBase} ${triggerVariant}`}>
        <span className={variant === "field" ? "truncate" : ""}>{selected ? selected.label : placeholder}</span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="select-panel-enter scrollbar-hide absolute left-0 top-full z-40 mt-2 max-h-64 w-max min-w-full overflow-y-auto rounded-2xl border border-border bg-surface p-2 shadow-lg">
          {options.length === 0 && <p className="px-3 py-2 text-sm text-ink-muted">Aucune option.</p>}
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              disabled={o.disabled}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={`block w-full whitespace-normal rounded-xl px-3 py-2 text-left text-sm leading-snug disabled:cursor-not-allowed disabled:opacity-40 ${
                o.value === value ? "bg-accent-soft font-medium text-accent" : "text-ink hover:bg-paper"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
