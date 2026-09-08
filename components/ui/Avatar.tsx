const PALETTE = [
  "bg-accent-soft text-accent",
  "bg-warning-soft text-warning",
  "bg-info-soft text-info",
  "bg-danger-soft text-danger",
];

function toneFor(seed: string) {
  const code = seed.charCodeAt(0) + (seed.charCodeAt(1) ?? 0);
  return PALETTE[code % PALETTE.length];
}

export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md";
}) {
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const dimension = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-white ${dimension} ${toneFor(
        initials
      )}`}
    >
      {initials}
    </span>
  );
}
