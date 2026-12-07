import type { ReactNode } from "react";
import type { ProfilSession, Role } from "@/lib/domain";
import { ToastProvider } from "@/components/ui/Kit";
import { ConfirmationProvider } from "@/components/ui/Confirmation";
import { SidebarProvider } from "./SidebarContext";
import { SessionEspaceProvider } from "./SessionEspace";
import { AppShellBody } from "./AppShellBody";
import { VisiteGuideeProvider } from "./VisiteGuidee";

/** `roles` : tous les rôles du compte (un enseignant peut cumuler la Scolarité ou la Direction) ; `role` :
 * l'espace affiché. L'en-tête propose de passer aux autres espaces du compte. */
export function AppShell({ role, profil, roles, children }: { role: Role; profil: ProfilSession; roles: Role[]; children: ReactNode }) {
  return (
    <SessionEspaceProvider role={role} profil={profil}>
      <SidebarProvider>
        <ToastProvider>
          <ConfirmationProvider>
            <VisiteGuideeProvider role={role} profil={profil}>
              <AppShellBody role={role} profil={profil} roles={roles}>
                {children}
              </AppShellBody>
            </VisiteGuideeProvider>
          </ConfirmationProvider>
        </ToastProvider>
      </SidebarProvider>
    </SessionEspaceProvider>
  );
}
