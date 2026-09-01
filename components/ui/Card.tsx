import type { CSSProperties, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export function Card({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={twMerge(
        "card-elevated rounded-[20px] bg-surface p-5",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
}
