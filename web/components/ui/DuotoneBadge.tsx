import type { LucideIcon } from "lucide-react";
import type { TileTone } from "./ToneBadge";

const TONE_VAR: Record<TileTone, string> = {
  green: "var(--tone-green)",
  blue: "var(--tone-blue)",
  purple: "var(--tone-purple)",
  orange: "var(--tone-orange)",
  teal: "var(--tone-teal)",
};

export function DuotoneBadge({ icon: Icon, tone }: { icon: LucideIcon; tone: TileTone }) {
  const color = TONE_VAR[tone];
  return (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white">
      <Icon size={19} strokeWidth={2.4} style={{ color }} className="relative" />
    </span>
  );
}
