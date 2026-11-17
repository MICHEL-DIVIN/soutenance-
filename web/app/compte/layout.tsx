import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { sessionCourante } from "@/lib/server/session-web";

export default async function LayoutCompte({ children }: LayoutProps<"/compte">) {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  if (session.profil.motDePasseAChanger) redirect("/changer-mot-de-passe");
  return (
    <AppShell role={session.profil.role} profil={session.profil} roles={session.roles}>
      {children}
    </AppShell>
  );
}
