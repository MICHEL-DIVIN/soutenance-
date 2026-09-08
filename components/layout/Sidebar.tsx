"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, LifeBuoy, LogOut } from "lucide-react";
import {
  SCOLARITE_NAV_GROUPS,
  DIRECTION_NAV_GROUPS,
  ENSEIGNANT_NAV_GROUPS,
  BUREAU_CLASSE_NAV_GROUPS,
  type NavGroup,
} from "@/lib/nav-config";
import { useSidebar } from "./SidebarContext";
import { ScanMotif } from "@/components/ui/ScanMotif";

export type Role = "scolarite" | "direction" | "enseignant" | "bureau-classe";

const NAV_GROUPS_BY_ROLE: Record<Role, NavGroup[]> = {
  scolarite: SCOLARITE_NAV_GROUPS,
  direction: DIRECTION_NAV_GROUPS,
  enseignant: ENSEIGNANT_NAV_GROUPS,
  "bureau-classe": BUREAU_CLASSE_NAV_GROUPS,
};

function NavLink({ item, collapsed }: { item: NavGroup["items"][number]; collapsed: boolean }) {
  const pathname = usePathname();
  const active = item.href !== undefined && pathname === item.href;
  const Icon = item.icon;

  const classes = `group relative flex items-center gap-3 rounded-2xl py-2.5 text-sm transition-colors duration-150 ${
    collapsed ? "justify-center px-2" : "px-4"
  } ${
    active
      ? "font-semibold text-accent"
      : "font-medium text-ink-muted hover:bg-paper hover:text-ink"
  }`;

  const content = (
    <>
      {active && (
        // Décalage égal au padding horizontal de l'aside (px-4 replié / px-5 déplié) :
        // la barre doit atterrir pile sur le bord gauche de la sidebar, pas au-delà —
        // sinon elle sort de la boîte de l'aside et se fait couper par son scroll.
        <span
          className={`absolute inset-y-0 w-1 rounded-r-full bg-accent ${
            collapsed ? "-left-4" : "-left-5"
          }`}
        />
      )}
      <Icon
        size={19}
        strokeWidth={active ? 2.2 : 1.8}
        className="shrink-0 transition-transform duration-200 group-hover:scale-110"
      />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </>
  );

  if (!item.href) {
    return <span className={classes}>{content}</span>;
  }

  return (
    <Link href={item.href} className={classes} title={collapsed ? item.label : undefined}>
      {content}
    </Link>
  );
}

export function Sidebar({ role }: { role: Role }) {
  const groups = NAV_GROUPS_BY_ROLE[role];
  const { isExpanded, isHovered, isMobileOpen, setIsHovered, toggleSidebar } = useSidebar();

  const showLabel = isExpanded || isHovered || isMobileOpen;
  const collapsed = !showLabel;

  return (
    <aside
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`print:hidden scrollbar-hidden fixed left-0 top-0 z-50 flex h-screen shrink-0 flex-col justify-between overflow-x-hidden overflow-y-auto bg-surface py-7 transition-all duration-300 ease-in-out ${
        showLabel ? "w-[236px] px-5" : "w-[88px] px-4"
      } ${isMobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
    >
      <div className="flex flex-col gap-8">
        <Link href="/" className="relative flex items-center gap-2 px-1 py-2">
          <ScanMotif
            className={`pointer-events-none absolute text-accent/[0.07] transition-all duration-300 ease-in-out ${
              collapsed ? "-left-4 -top-4 h-16 w-16" : "-left-2 -top-6 h-28 w-28"
            }`}
          />
          <span className="relative font-display text-2xl font-semibold tracking-tight">
            {showLabel ? (
              <>
                <span className="text-ink">edu</span>
                <span className="text-accent">Ka</span>
              </>
            ) : (
              <span className="text-accent">e</span>
            )}
          </span>
        </Link>

        {/* Les groupes de nav-config ne servent plus qu'à espacer : eduKa n'affiche
            pas d'intitulé de section, et les libellés d'items se suffisent ici. */}
        <nav className="flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1.5">
              {group.items.map((item) => (
                <NavLink key={item.label} item={item} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-10 flex flex-col gap-1.5">
        <span
          className={`flex items-center gap-3 rounded-2xl py-2.5 text-sm font-medium text-ink-muted hover:bg-paper hover:text-ink ${
            collapsed ? "justify-center px-2" : "px-4"
          }`}
        >
          <LifeBuoy size={19} strokeWidth={1.8} className="shrink-0" />
          {!collapsed && <span>Assistance</span>}
        </span>
        <span
          className={`flex items-center gap-3 rounded-2xl py-2.5 text-sm font-medium text-ink-muted hover:bg-paper hover:text-ink ${
            collapsed ? "justify-center px-2" : "px-4"
          }`}
        >
          <LogOut size={19} strokeWidth={1.8} className="shrink-0" />
          {!collapsed && <span>Déconnexion</span>}
        </span>
        <button
          type="button"
          onClick={toggleSidebar}
          className={`mt-2 flex items-center gap-3 rounded-2xl py-2.5 text-sm font-medium text-ink-muted hover:bg-paper hover:text-ink ${
            collapsed ? "justify-center px-2" : "px-4"
          }`}
        >
          <ChevronsLeft
            size={19}
            strokeWidth={1.8}
            className={`shrink-0 transition-transform ${isExpanded ? "" : "rotate-180"}`}
          />
          {!collapsed && <span>Réduire</span>}
        </button>
      </div>
    </aside>
  );
}
