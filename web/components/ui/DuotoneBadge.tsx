import type { LucideIcon } from "lucide-react";
import type { TileTone } from "./ToneBadge";

const TONE_VAR: Record<TileTone, string> = {
  green: "var(--tone-green)",
  blue: "var(--tone-blue)",
  purple: "var(--tone-purple)",
  orange: "var(--tone-orange)",
  teal: "var(--tone-teal)",
};

/**
 * Badge circulaire blanc avec icône « duotone » : une copie plus grande en
 * transparence derrière une copie pleine devant, dans la teinte de la carte —
 * plus riche qu'un simple trait blanc sur fond translucide, sans dépendre
 * d'une bibliothèque d'icônes duotone dédiée.
 */
export function DuotoneBadge({ icon: Icon, tone }: { icon: LucideIcon; tone: TileTone }) {
  const color = TONE_VAR[tone];
  return (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
      <Icon size={28} strokeWidth={1.6} style={{ color, opacity: 0.28 }} className="absolute" />
      <Icon size={19} strokeWidth={2.4} style={{ color }} className="relative" />
    </span>
  );
}
