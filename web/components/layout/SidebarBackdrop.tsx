"use client";

import { useSidebar } from "./SidebarContext";

/** Fond assombri derrière le tiroir mobile - clic pour refermer. */
export function SidebarBackdrop() {
  const { isMobileOpen, closeMobileSidebar } = useSidebar();

  if (!isMobileOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-ink/40 transition-opacity lg:hidden"
      onClick={closeMobileSidebar}
      aria-hidden
    />
  );
}
