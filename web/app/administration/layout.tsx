import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

/** Espace de l'administrateur : comptes et droits uniquement. */
export default async function Layout({ children }: LayoutProps<"/administration">) {
  const { profil, roles } = await exigerEspace("administrateur");
  return (
    <AppShell role="administrateur" profil={profil} roles={roles}>
      {children}
    </AppShell>
  );
}
