"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; disabled?: boolean };

/** Hauteur maximale du panneau (max-h-64) et marge gardée avec les bords de l'écran. */
const HAUTEUR_PANNEAU = 256;
const MARGE = 8;

type Position = { left: number; top?: number; bottom?: number; minWidth: number; maxWidth: number; maxHeight: number };

/**
 * Menu déroulant. Le panneau est rendu hors du flux (portail, position fixe) : dans une fenêtre modale qui défile, un
 * panneau en position absolue élargissait la zone défilante et décalait toute la fenêtre vers la gauche dès qu'une
 * option était plus longue que le champ. Il s'ouvre vers le haut quand la place manque en dessous.
 */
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
  /** "field" : plein largeur, style des formulaires modaux.
   *  "pill" : largeur au contenu, style des filtres de barre d'outils. */
  variant?: "field" | "pill";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const panneau = useRef<HTMLDivElement>(null);

  // Place le panneau sous le champ (ou au-dessus s'il n'y a pas la place), sans jamais sortir de l'écran.
  useLayoutEffect(() => {
    if (!open) return;
    const placer = () => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const largeurEcran = window.innerWidth;
      const dessous = window.innerHeight - r.bottom - MARGE * 2;
      const dessus = r.top - MARGE * 2;
      const versLeHaut = dessous < Math.min(HAUTEUR_PANNEAU, 160) && dessus > dessous;
      const left = Math.max(MARGE, Math.min(r.left, largeurEcran - r.width - MARGE));
      setPosition({
        left,
        ...(versLeHaut ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
        minWidth: r.width,
        maxWidth: largeurEcran - left - MARGE,
        maxHeight: Math.min(HAUTEUR_PANNEAU, versLeHaut ? dessus : dessous),
      });
    };
    placer();
    // Suit le champ quand la page ou la fenêtre modale défile.
    window.addEventListener("resize", placer);
    window.addEventListener("scroll", placer, true);
    return () => {
      window.removeEventListener("resize", placer);
      window.removeEventListener("scroll", placer, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (!ref.current?.contains(cible) && !panneau.current?.contains(cible)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Échap ferme le menu sans fermer aussi la fenêtre modale qui le contient.
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  const triggerBase =
    "flex items-center gap-2 text-left text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";
  const triggerVariant =
    variant === "pill"
      ? `justify-between whitespace-nowrap rounded-full border border-border bg-surface px-4 py-2.5 text-ink hover:bg-ink/[0.02] ${className.includes("w-full") ? "w-full" : ""}`
      : `w-full justify-between rounded-xl border bg-paper px-3 py-2.5 ${
          error ? "border-danger ring-1 ring-danger/30" : open ? "border-accent" : "border-border"
        } ${selected ? "text-ink" : "text-ink-muted"}`;

  return (
    <div ref={ref} className={`relative ${variant === "field" ? "w-full" : "inline-block"} ${className}`}>
      <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="listbox" className={`${triggerBase} ${triggerVariant}`}>
        <span className={variant === "field" ? "truncate" : ""}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={16} className={`shrink-0 text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={panneau}
            role="listbox"
            style={{ ...position, transformOrigin: position.bottom !== undefined ? "bottom" : "top" }}
            className="select-panel-enter scrollbar-hide fixed z-[60] w-max overflow-y-auto rounded-2xl border border-border bg-surface p-2 shadow-lg"
          >
            {options.length === 0 && <p className="px-3 py-2 text-sm text-ink-muted">Aucune option.</p>}
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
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
          </div>,
          document.body
        )}
    </div>
  );
}
