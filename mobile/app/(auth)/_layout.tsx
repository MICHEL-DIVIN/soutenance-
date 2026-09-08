import { Redirect, Stack } from "expo-router";
import { useSession } from "@/lib/session";

export default function AuthLayout() {
  const { student, hydrated } = useSession();

  if (!hydrated) return null;
  if (student) return <Redirect href="/(tabs)/accueil" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
