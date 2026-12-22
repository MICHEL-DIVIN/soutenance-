"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, LogOut } from "lucide-react";
import type { ProfilSession, Role } from "@/lib/domain";
import { navigationPour, type NavItem } from "@/lib/nav-config";
import { useSidebar } from "./SidebarContext";
import { ScanMotif } from "@/components/ui/ScanMotif";
import { Avatar } from "@/components/ui/Avatar";
import { useDeconnexion } from "./deconnexion";

/** Lien de navigation sur fond vert plein : blanc atténué au repos, pastille blanche à texte vert quand la page est
 * ouverte - l'élément actif se lit d'un coup d'œil, même barre repliée. */
function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={collapsed ? (item.cas ? `${item.label} (${item.cas})` : item.label) : item.cas || undefined}
      aria-current={active ? "page" : undefined}
      data-visite={`nav:${item.href}`}
      className={`group flex items-center gap-3 rounded-2xl py-2.5 text-sm transition-colors duration-150 ${collapsed ? "justify-center px-2" : "px-3.5"} ${
        active ? "bg-white font-semibold text-accent shadow-[0_6px_16px_rgb(0_0_0/0.12)]" : "font-medium text-white/90 hover:bg-white/15 hover:text-white"
      }`}
    >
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
  const nomComplet = `${profil.prenom} ${profil.nom}`;

  const pied = `flex w-full items-center gap-3 rounded-2xl py-2.5 text-sm font-medium text-white/90 hover:bg-white/15 hover:text-white ${collapsed ? "justify-center px-2" : "px-3.5"}`;

  const { demanderDeconnexion, confirmation } = useDeconnexion();
  return (
    <aside
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`nav-pleine print:hidden scrollbar-hidden fixed left-0 top-0 z-50 flex h-screen shrink-0 flex-col justify-between overflow-x-hidden overflow-y-auto rounded-r-[28px] py-7 transition-all ${isMobileOpen ? "shadow-[8px_0_30px_rgb(7_90_52/0.18)]" : ""} lg:shadow-[8px_0_30px_rgb(7_90_52/0.18)] duration-300 ease-in-out ${
        showLabel ? "w-[256px] px-4" : "w-[88px] px-3.5"
      } ${isMobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
    >
      <div className="flex flex-col gap-8">
        <Link href="/" className="relative flex items-center gap-2 px-2 py-2">
          <ScanMotif
            className={`pointer-events-none absolute text-white/[0.09] transition-all duration-300 ease-in-out ${
              collapsed ? "-left-3 -top-4 h-16 w-16" : "-left-2 -top-6 h-28 w-28"
            }`}
          />
          <span className="relative font-display text-2xl font-bold tracking-tight">
            {showLabel ? (
              <>
                <span className="text-white">edu</span>
                <span className="text-[#9fe6be]">Ka</span>
              </>
            ) : (
              <span className="text-[#9fe6be]">e</span>
            )}
          </span>
        </Link>

        <nav className="flex flex-col gap-5">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              {!collapsed && <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">{group.label}</p>}
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-10 flex flex-col gap-1">
        <Link
          href="/compte"
          title="Mon compte"
          className={`flex items-center gap-3 rounded-2xl py-2 transition-colors ${collapsed ? "justify-center px-1" : "px-2.5"} ${
            pathname === "/compte" ? "bg-white/15" : "hover:bg-white/10"
          }`}
        >
          <span className="shrink-0 rounded-full ring-2 ring-white/70">
            <Avatar name={nomComplet} />
          </span>
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-semibold text-white">{profil.prenom}</span>
              <span className="block text-[11px] text-white/65">Mon compte</span>
            </span>
          )}
        </Link>
        <button type="button" onClick={demanderDeconnexion} className={pied}>
          <LogOut size={19} strokeWidth={1.8} className="shrink-0" />
          {!collapsed && <span>Déconnexion</span>}
        </button>
        <button type="button" onClick={toggleSidebar} className={`${pied} hidden lg:flex`}>
          <ChevronsLeft size={19} strokeWidth={1.8} className={`shrink-0 transition-transform ${isExpanded ? "" : "rotate-180"}`} />
          {!collapsed && <span>Réduire</span>}
        </button>
      </div>
      {confirmation}
    </aside>
  );
}
