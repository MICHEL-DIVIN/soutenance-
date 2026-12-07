import { Redirect, Tabs } from "expo-router";
import { ChecklistIcon } from "@/components/ChecklistIcon";
import { creerTabBar } from "@/components/TabBar";
import { useSession } from "@/lib/session";

const TabBarEtudiant = creerTabBar({
  gauche: ["accueil", "emploi-du-temps"],
  droite: ["presences", "profil"],
  centre: { nom: "scanner", libelle: "Scanner QR", icone: "qr-code-outline" },
  icones: {
    accueil: { active: "home", inactive: "home-outline" },
    "emploi-du-temps": { active: "calendar", inactive: "calendar-outline" },
    presences: { active: "checkbox", inactive: "checkbox-outline" },
    profil: { active: "person", inactive: "person-outline" },
  },
  iconesPersonnalisees: {
    presences: ({ couleur }) => <ChecklistIcon size={27} color={couleur} />,
  },
});

export default function LayoutEtudiant() {
  const { hydrate, profil } = useSession();
  if (!hydrate) return null;
  if (!profil) return <Redirect href="/connexion" />;
  if (profil.role !== "etudiant") return <Redirect href="/" />;
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tabs tabBar={(props: any) => <TabBarEtudiant {...props} />} screenOptions={{ headerShown: false, animation: "none" }}>
      <Tabs.Screen name="accueil" options={{ title: "Accueil" }} />
      <Tabs.Screen name="emploi-du-temps" options={{ title: "Emploi du temps" }} />
      <Tabs.Screen name="scanner" options={{ title: "Scanner QR" }} />
      <Tabs.Screen name="presences" options={{ title: "Présences" }} />
      <Tabs.Screen name="profil" options={{ title: "Profil" }} />
    </Tabs>
  );
}
