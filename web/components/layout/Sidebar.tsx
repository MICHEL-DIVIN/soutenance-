"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, LogOut, UserRound } from "lucide-react";
import type { ProfilSession, Role } from "@/lib/domain";
import { navigationPour, type NavItem } from "@/lib/nav-config";
import { useSidebar } from "./SidebarContext";
import { ScanMotif } from "@/components/ui/ScanMotif";
import { deconnecter } from "./deconnexion";

function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={collapsed ? `${item.label} (${item.cas})` : item.cas}
      className={`group relative flex items-center gap-3 rounded-2xl py-2.5 text-sm transition-colors duration-150 ${
        collapsed ? "justify-center px-2" : "px-4"
      } ${active ? "font-semibold text-accent" : "font-medium text-ink-muted hover:bg-paper hover:text-ink"}`}
    >
      {active && <span className={`absolute inset-y-0 w-1 rounded-r-full bg-accent ${collapsed ? "-left-4" : "-left-5"}`} />}
      <Icon size={19} strokeWidth={active ? 2.2 : 1.8} className="shrink-0 transition-transform duration-200 group-hover:scale-110" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

export function Sidebar({ role, profil }: { role: Role; profil: ProfilSession }) {
  const groups = navigationPour(role, profil);
  const { isExpanded, isHovered, isMobileOpen, setIsHovered, toggleSidebar } = useSidebar();
  const showLabel = isExpanded || isHovered || isMobileOpen;
  const collapsed = !showLabel;
  const pathname = usePathname();

  const pied = `flex w-full items-center gap-3 rounded-2xl py-2.5 text-sm font-medium ${collapsed ? "justify-center px-2" : "px-4"}`;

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

        <nav className="flex flex-col gap-5">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1.5">
              {!collapsed && <p className="px-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted/70">{group.label}</p>}
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-10 flex flex-col gap-1.5">
        <Link
          href="/compte"
          title="Mon compte (CU25 · CU34)"
          className={`${pied} ${pathname === "/compte" ? "font-semibold text-accent" : "text-ink-muted hover:bg-paper hover:text-ink"}`}
        >
          <UserRound size={19} strokeWidth={1.8} className="shrink-0" />
          {!collapsed && <span>Mon compte</span>}
        </Link>
        <button type="button" onClick={deconnecter} className={`${pied} text-ink-muted hover:bg-paper hover:text-ink`}>
          <LogOut size={19} strokeWidth={1.8} className="shrink-0" />
          {!collapsed && <span>Déconnexion</span>}
        </button>
        <button type="button" onClick={toggleSidebar} className={`${pied} mt-2 hidden text-ink-muted hover:bg-paper hover:text-ink lg:flex`}>
          <ChevronsLeft size={19} strokeWidth={1.8} className={`shrink-0 transition-transform ${isExpanded ? "" : "rotate-180"}`} />
          {!collapsed && <span>Réduire</span>}
        </button>
      </div>
    </aside>
  );
}
