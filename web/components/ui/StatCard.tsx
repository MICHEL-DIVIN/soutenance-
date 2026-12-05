import type { LucideIcon } from "lucide-react";
import { Card } from "./Card";
import { CountUp } from "./CountUp";
import { TONE_COLORS, type TileTone } from "./ToneBadge";

export type { TileTone };

const TILE_CLASS: Record<TileTone, string> = {
  green: "stat-green",
  blue: "stat-blue",
  purple: "stat-purple",
  orange: "stat-orange",
  teal: "stat-teal",
};

type SoftTone = "accent" | "danger";

export function StatCard({
  label,
  value,
  suffix,
  footLabel,
  footValue,
  icon: Icon,
  tone = "accent",
  variant = "soft",
}: {
  label: string;
  value: string;
  suffix?: string;
  /** Bandeau de pied : « Cette semaine », « vs hier »… */
  footLabel?: string;
  footValue?: string;
  icon: LucideIcon;
  tone?: TileTone | SoftTone;
  variant?: "tile" | "soft";
}) {
  if (variant === "tile") {
    // Refonte : carte blanche dont seule la valeur porte la couleur (comme la carte de température du modèle),
    // plutôt qu'une tuile entièrement en dégradé — quatre tuiles colorées côte à côte chargeaient la page.
    const tileTone = (tone as TileTone) in TILE_CLASS ? (tone as TileTone) : "green";
    const { fg, bg } = TONE_COLORS[tileTone];
    return (
      <div className="card-elevated relative flex flex-col overflow-hidden rounded-[22px] bg-surface">
        {/* Téléphone : deux cartes par rangée, donc marges, chiffre et icône réduits pour tenir dans ~170 px. */}
        <div className="relative flex items-start justify-between gap-2 p-4 sm:gap-4 sm:p-5">
          <div className="min-w-0 flex-1">
            {/* Hauteur minimale de deux lignes : le libellé peut passer à la ligne
                sans désaligner les cartes voisines, et n'est jamais coupé. */}
            <p className="flex min-h-[2.6em] items-start text-[11px] font-bold uppercase leading-snug tracking-[0.05em] text-ink-muted sm:text-[12px] sm:tracking-[0.06em]">
              {label}
            </p>
            <p className="tabular mt-1 whitespace-nowrap font-display text-[28px] font-bold leading-none sm:text-[36px]" style={{ color: fg }}>
              <CountUp value={value} />
              {suffix && <span className="ml-1 font-sans text-base font-semibold opacity-70 sm:text-lg">{suffix}</span>}
            </p>
          </div>
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:flex" style={{ background: bg, color: fg }}>
            <Icon size={22} />
          </span>
        </div>

        {(footLabel || footValue) && (
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-line px-4 py-2.5 text-[11px] text-ink-muted sm:px-5 sm:py-3 sm:text-[12px]">
            <span>{footLabel}</span>
            <span className="tabular font-semibold text-ink">{footValue}</span>
          </div>
        )}
      </div>
    );
  }

  const namedTone = tone === "danger" || tone === "accent" ? tone : undefined;
  const iconClasses = namedTone
    ? namedTone === "danger"
      ? "bg-danger-soft text-danger"
      : "bg-accent-soft text-accent"
    : "";
  const iconStyle = namedTone ? undefined : TONE_COLORS[tone as TileTone];
  const valueClasses = tone === "danger" ? "text-danger" : "text-ink";

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconClasses}`}
          style={iconStyle ? { background: iconStyle.bg, color: iconStyle.fg } : undefined}
        >
          <Icon size={18} />
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className={`tabular font-display text-[30px] font-medium leading-none ${valueClasses}`}>
          <CountUp value={value} />
        </span>
        {suffix && <span className="text-sm text-ink-muted">{suffix}</span>}
      </div>
      {(footLabel || footValue) && (
        <div className="flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-muted">
          <span>{footLabel}</span>
          <span className="tabular font-semibold text-ink">{footValue}</span>
        </div>
      )}
    </Card>
  );
}
