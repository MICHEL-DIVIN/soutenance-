import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/enseignant">) {
  const { profil, roles } = await exigerEspace("enseignant");
  return (
    <AppShell role="enseignant" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
