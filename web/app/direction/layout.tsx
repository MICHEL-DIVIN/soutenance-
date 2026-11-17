import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/direction">) {
  const { profil, roles } = await exigerEspace("direction");
  return (
    <AppShell role="direction" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
