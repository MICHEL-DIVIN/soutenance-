import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/etudiant">) {
  const { profil, roles } = await exigerEspace("etudiant");
  return (
    <AppShell role="etudiant" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
