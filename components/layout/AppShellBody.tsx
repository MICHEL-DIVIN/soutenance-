"use client";

import type { ReactNode } from "react";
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
  const contentMargin = isExpanded || isHovered ? "lg:ml-[280px]" : "lg:ml-[88px]";

  return (
    <div className="h-screen w-full overflow-hidden bg-paper">
      <Sidebar role={role} />
      <SidebarBackdrop />
      <div
        className={`flex h-full flex-col overflow-hidden transition-[margin] duration-300 ease-in-out ${contentMargin}`}
      >
        <Topbar user={user} />
        <main className="scrollbar-hidden flex-1 overflow-y-auto px-8 pb-10 pt-4">
          <div className="page-enter">{children}</div>
        </main>
      </div>
    </div>
  );
}
