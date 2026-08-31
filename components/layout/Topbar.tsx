"use client";

import { Search, Bell, Menu, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import type { CurrentUser } from "@/lib/nav-config";
import { useSidebar } from "./SidebarContext";

function greetingFor(name: string) {
  const firstName = name.split(" ")[0].replace(/^(Dr\.|Pr\.|M\.|Mme\.)$/, "") || name;
  const hour = new Date().getHours();
  const moment = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  return `${moment}, ${firstName}`;
}

function todayLabel() {
  const formatted = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function Topbar({ user }: { user: CurrentUser }) {
  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();

  // En dessous de lg (1024px) la sidebar est un tiroir hors-écran : ce bouton
  // l'ouvre/la ferme. Au-dessus, il replie/déplie la sidebar en permanence —
  // même geste que le lien « Réduire » en pied de sidebar.
  const handleToggle = () => {
    if (window.innerWidth >= 1024) {
      toggleSidebar();
    } else {
      toggleMobileSidebar();
    }
  };

  return (
    <header className="flex items-center gap-4 px-8 pb-3 pt-8">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isMobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
      >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      <div className="min-w-0">
        <h1 className="truncate font-display text-[26px] font-medium leading-tight text-ink">
          {greetingFor(user.name)}
        </h1>
        <p className="mt-0.5 text-[12px] font-medium uppercase tracking-[0.08em] text-ink-muted">
          {todayLabel()}
        </p>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-4">
        <div className="relative hidden w-64 xl:block">
          <Search
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="text"
            placeholder="Rechercher un élève, une classe..."
            className="w-full rounded-full bg-surface py-2.5 pl-11 pr-4 text-[13px] text-ink shadow-[0_1px_3px_rgba(30,42,59,0.06)] transition-shadow placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
        </div>

        <button
          type="button"
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink-muted shadow-[0_1px_3px_rgba(30,42,59,0.06)] hover:text-ink"
          aria-label="Notifications"
        >
          <Bell size={18} />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />
        </button>

        <div className="flex items-center gap-2.5">
          <Avatar name={user.name} />
          <div className="hidden leading-tight lg:block">
            <p className="text-[13px] font-semibold text-ink">{user.name}</p>
            <p className="text-[11px] text-ink-muted">{user.role}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
