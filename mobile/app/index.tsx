import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";
import { useOnboarding } from "@/lib/onboarding";

export default function Index() {
  const { student, hydrated: sessionHydrated } = useSession();
  const { seen, hydrated: onboardingHydrated } = useOnboarding();

  if (!sessionHydrated || !onboardingHydrated) return null;

  if (student) return <Redirect href="/(tabs)/accueil" />;
  if (!seen) return <Redirect href="/onboarding" />;
  return <Redirect href="/(auth)/connexion" />;
}
