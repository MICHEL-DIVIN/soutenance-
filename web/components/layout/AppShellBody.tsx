"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { ProfilSession, Role } from "@/lib/domain";
import { Sidebar } from "./Sidebar";
import { SidebarBackdrop } from "./SidebarBackdrop";
import { Topbar } from "./Topbar";
import { useSidebar } from "./SidebarContext";

export function AppShellBody({ role, profil, roles, children }: { role: Role; profil: ProfilSession; roles: Role[]; children: ReactNode }) {
  const { isExpanded, isHovered, panneauOuvert } = useSidebar();
  const contentMargin = isExpanded || isHovered ? "lg:ml-[256px]" : "lg:ml-[88px]";
  // Assistant ouvert : place du panneau (largeur + marges), voir AssistantAvancement.
  const panneauMargin = panneauOuvert ? "xl:mr-[396px] 2xl:mr-[456px]" : "";
  const pathname = usePathname();

  return (
    <div className="h-screen w-full overflow-hidden bg-paper print:h-auto print:overflow-visible">
      <Sidebar role={role} profil={profil} />
      <SidebarBackdrop />
      <div
        className={`flex h-full flex-col overflow-hidden transition-[margin] duration-300 ease-in-out print:mx-0 print:h-auto print:overflow-visible ${contentMargin} ${panneauMargin}`}
      >
        <Topbar role={role} profil={profil} roles={roles} />
        <main className="scrollbar-hidden flex-1 overflow-y-auto px-4 pb-10 pt-4 sm:px-8 print:overflow-visible print:p-0">
          {/* Clé sur la route : l'animation d'entrée rejoue à chaque navigation. */}
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
