import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

/** Espace du super administrateur : comptes et droits uniquement (CU40 à CU43). */
export default async function Layout({ children }: LayoutProps<"/administration">) {
  const { profil, roles } = await exigerEspace("administrateur");
  return (
    <AppShell role="administrateur" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
