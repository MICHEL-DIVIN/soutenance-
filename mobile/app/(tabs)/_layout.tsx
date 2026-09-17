import { Tabs } from "expo-router";
import { useSession } from "@/lib/session";
import { TabBar } from "@/components/TabBar";

export default function TabsLayout() {
  const { hydrated } = useSession();

  if (!hydrated) return null;

  return (
    <Tabs
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tabBar={(props: any) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="accueil" options={{ title: "Accueil" }} />
      <Tabs.Screen name="emploi-du-temps" options={{ title: "Emploi du temps" }} />
      <Tabs.Screen name="scanner" options={{ title: "Scanner QR" }} />
      <Tabs.Screen name="presences" options={{ title: "Présences" }} />
      <Tabs.Screen name="profil" options={{ title: "Profil" }} />
    </Tabs>
  );
}
