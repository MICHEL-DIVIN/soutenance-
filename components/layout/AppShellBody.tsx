"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar, type Role } from "./Sidebar";
import { SidebarBackdrop } from "./SidebarBackdrop";
import { Topbar } from "./Topbar";
import { useSidebar } from "./SidebarContext";
import type { CurrentUser } from "@/lib/nav-config";

export function AppShellBody({
  role,
  user,
  children,
}: {
  role: Role;
  user: CurrentUser;
  children: ReactNode;
}) {
  const { isExpanded, isHovered } = useSidebar();
  const contentMargin = isExpanded || isHovered ? "lg:ml-[236px]" : "lg:ml-[88px]";
  const pathname = usePathname();

  return (
    <div className="h-screen w-full overflow-hidden bg-paper print:h-auto print:overflow-visible">
      <Sidebar role={role} />
      <SidebarBackdrop />
      <div
        className={`flex h-full flex-col overflow-hidden transition-[margin] duration-300 ease-in-out print:ml-0 print:h-auto print:overflow-visible ${contentMargin}`}
      >
        <Topbar user={user} />
        <main className="scrollbar-hidden flex-1 overflow-y-auto px-8 pb-10 pt-4 print:overflow-visible print:p-0">
          {/* Keyed by route so the entrance animation replays on every navigation,
              not just on the layout's first mount (React would otherwise keep the
              same DOM node across client-side route changes and never re-fire it). */}
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
