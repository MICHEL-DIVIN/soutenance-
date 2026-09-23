import { AppShell } from "@/components/layout/AppShell";
import { exigerEspace } from "@/lib/server/session-web";

export default async function Layout({ children }: LayoutProps<"/direction">) {
  const profil = await exigerEspace("direction");
  return (
    <AppShell role="direction" profil={profil}>
      {children}
    </AppShell>
  );
}
