import type { ReactNode } from "react";
import type { Role } from "./Sidebar";
import { SidebarProvider } from "./SidebarContext";
import { AppShellBody } from "./AppShellBody";
import type { CurrentUser } from "@/lib/nav-config";

export function AppShell({
  role,
  user,
  children,
}: {
  role: Role;
  user: CurrentUser;
  children: ReactNode;
}) {
  return (
    <SidebarProvider>
      <AppShellBody role={role} user={user}>
        {children}
      </AppShellBody>
    </SidebarProvider>
  );
}
