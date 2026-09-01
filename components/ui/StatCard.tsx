import type { LucideIcon } from "lucide-react";
import { Card } from "./Card";
import { DuotoneBadge } from "./DuotoneBadge";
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
    const tileTone = (tone as TileTone) in TILE_CLASS ? (tone as TileTone) : "green";
    return (
      <div
        className={`stat-tile flex flex-col overflow-hidden rounded-[20px] text-white ${TILE_CLASS[tileTone]}`}
      >
        <div className="relative flex items-start justify-between gap-4 p-6">
          <div className="min-w-0 flex-1">
            {/* Hauteur minimale de deux lignes : le libellé peut passer à la ligne
                sans désaligner les cartes voisines, et n'est jamais coupé. */}
            <p className="flex min-h-[2.6em] items-start text-[13px] font-medium leading-snug text-white/85">
              {label}
            </p>
            <p className="tabular mt-1 whitespace-nowrap font-display text-[34px] font-medium leading-none">
              <CountUp value={value} />
              {suffix && <span className="ml-1.5 font-sans text-base font-medium text-white/70">{suffix}</span>}
            </p>
          </div>
          <DuotoneBadge icon={Icon} tone={tileTone} />
        </div>

        {(footLabel || footValue) && (
          <div className="stat-tile-foot relative flex items-center justify-between gap-3 bg-black/10 px-6 py-3.5 text-[12px] text-white/85">
            <span>{footLabel}</span>
            <span className="tabular font-semibold text-white">{footValue}</span>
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
