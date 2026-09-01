import type { ReactNode } from "react";

export type BadgeTone = "success" | "danger" | "warning" | "accent" | "info" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  accent: "bg-accent-soft text-accent",
  info: "bg-info-soft text-info",
  neutral: "bg-paper text-ink-muted",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

export function StatusDot({ tone = "neutral" }: { tone?: BadgeTone }) {
  const dotColor: Record<BadgeTone, string> = {
    success: "bg-success",
    danger: "bg-danger",
    warning: "bg-warning",
    accent: "bg-accent",
    info: "bg-info",
    neutral: "bg-ink-muted",
  };
  return <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor[tone]}`} />;
}
