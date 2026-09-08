import { Redirect, Tabs } from "expo-router";
import { useSession } from "@/lib/session";
import { TabBar } from "@/components/TabBar";

export default function TabsLayout() {
  const { student, hydrated } = useSession();

  if (!hydrated) return null;
  if (!student) return <Redirect href="/(auth)/connexion" />;

  return (
    <Tabs
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tabBar={(props: any) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="accueil" options={{ title: "Accueil" }} />
      <Tabs.Screen name="emploi-du-temps" options={{ title: "Emploi du temps" }} />
      <Tabs.Screen name="scanner" options={{ title: "Scanner" }} />
      <Tabs.Screen name="justifications" options={{ title: "Justifications" }} />
      <Tabs.Screen name="profil" options={{ title: "Profil" }} />
    </Tabs>
  );
}
