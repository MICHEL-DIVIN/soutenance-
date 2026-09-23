import { redirect } from "next/navigation";
import { ROLE_ESPACE } from "@/lib/domain";
import { sessionCourante } from "@/lib/server/session-web";

export default async function Accueil() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  if (session.profil.motDePasseAChanger) redirect("/changer-mot-de-passe");
  redirect(ROLE_ESPACE[session.profil.role]);
}
