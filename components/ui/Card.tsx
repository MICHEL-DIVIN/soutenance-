import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={twMerge(
        "card-elevated rounded-[20px] bg-surface p-5",
        className
      )}
    >
      {children}
    </div>
  );
}
