import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/scolarite">) {
  const { profil, roles } = await exigerEspace("scolarite");
  return (
    <AppShell role="scolarite" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
