import type { LucideIcon } from "lucide-react";

/** Teintes des cartes à fond dégradé — reprise directe d'eduKa. */
export type TileTone = "green" | "blue" | "purple" | "orange" | "teal";

export const TONE_COLORS: Record<TileTone, { fg: string; bg: string }> = {
  green: { fg: "var(--tone-green)", bg: "var(--tone-green-soft)" },
  blue: { fg: "var(--tone-blue)", bg: "var(--tone-blue-soft)" },
  purple: { fg: "var(--tone-purple)", bg: "var(--tone-purple-soft)" },
  orange: { fg: "var(--tone-orange)", bg: "var(--tone-orange-soft)" },
  teal: { fg: "var(--tone-teal)", bg: "var(--tone-teal-soft)" },
};

/** Rotation de teintes pour distinguer des cartes d'une même famille (départements, etc.) sans dépendre uniquement de l'accent. */
export const TONE_ROTATION: TileTone[] = ["blue", "purple", "teal", "orange", "green"];

/** Fond de carte à peine teinté — chemise de dossier, pas dégradé de tuile. */
export const TONE_WASH_CLASS: Record<TileTone, string> = {
  green: "bg-[var(--tone-green-wash)]",
  blue: "bg-[var(--tone-blue-wash)]",
  purple: "bg-[var(--tone-purple-wash)]",
  orange: "bg-[var(--tone-orange-wash)]",
  teal: "bg-[var(--tone-teal-wash)]",
};

/** Ombre teintée + léger soulèvement au survol — le relief des tuiles stat, en discret. */
export const TONE_CARD_CLASS: Record<TileTone, string> = {
  green: "tone-card tone-card-green",
  blue: "tone-card tone-card-blue",
  purple: "tone-card tone-card-purple",
  orange: "tone-card tone-card-orange",
  teal: "tone-card tone-card-teal",
};

export function ToneBadge({ icon: Icon, tone, size = 18 }: { icon: LucideIcon; tone: TileTone; size?: number }) {
  const { fg, bg } = TONE_COLORS[tone];
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
      style={{ background: bg, color: fg }}
    >
      <Icon size={size} />
    </span>
  );
}
