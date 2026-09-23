import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/etudiant">) {
  const profil = await exigerEspace("etudiant");
  return (
    <AppShell role="etudiant" profil={profil}>
      {children}
    </AppShell>
  );
}
