import type { ReactNode } from "react";
import type { ProfilSession, Role } from "@/lib/domain";
import { ToastProvider } from "@/components/ui/Kit";
import { SidebarProvider } from "./SidebarContext";
import { AppShellBody } from "./AppShellBody";

export function AppShell({ role, profil, children }: { role: Role; profil: ProfilSession; children: ReactNode }) {
  return (
    <SidebarProvider>
      <ToastProvider>
        <AppShellBody role={role} profil={profil}>
          {children}
        </AppShellBody>
      </ToastProvider>
    </SidebarProvider>
  );
}
