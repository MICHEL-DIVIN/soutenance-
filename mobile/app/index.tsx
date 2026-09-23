import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";
import { useOnboarding } from "@/lib/onboarding";

export default function Index() {
  const { hydrate, profil } = useSession();
  const { seen, hydrated } = useOnboarding();

  if (!hydrate || !hydrated) return null;
  if (!seen) return <Redirect href="/onboarding" />;
  if (!profil) return <Redirect href="/connexion" />;
  if (profil.motDePasseAChanger) return <Redirect href="/changer-mot-de-passe" />;
  return <Redirect href={profil.role === "enseignant" ? "/(enseignant)/accueil" : "/(etudiant)/accueil"} />;
}
