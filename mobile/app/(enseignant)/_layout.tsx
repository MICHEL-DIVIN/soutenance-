import { Redirect, Tabs } from "expo-router";
import { creerTabBar } from "@/components/TabBar";
import { useSession } from "@/lib/session";

// Même barre que l'étudiant : le bouton central est l'action-clé du rôle - lancer l'appel (CU23) - là où
// l'étudiant scanne. « fiches » reste une destination de l'onglet mais n'a pas de bouton : on y accède
// depuis l'accueil, le profil et les notifications.
const TabBarEnseignant = creerTabBar({
  gauche: ["accueil", "emploi-du-temps"],
  droite: ["seances", "profil"],
  centre: { nom: "appel", libelle: "Appel", icone: "qr-code-outline", garderBarre: true },
  icones: {
    accueil: { active: "home", inactive: "home-outline" },
    "emploi-du-temps": { active: "calendar", inactive: "calendar-outline" },
    seances: { active: "albums", inactive: "albums-outline" },
    profil: { active: "person", inactive: "person-outline" },
  },
});

export default function LayoutEnseignant() {
  const { hydrate, profil } = useSession();
  if (!hydrate) return null;
  if (!profil) return <Redirect href="/connexion" />;
  if (profil.role !== "enseignant") return <Redirect href="/" />;
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tabs tabBar={(props: any) => <TabBarEnseignant {...props} />} screenOptions={{ headerShown: false, animation: "none" }}>
      <Tabs.Screen name="accueil" options={{ title: "Accueil" }} />
      <Tabs.Screen name="emploi-du-temps" options={{ title: "Emploi du temps" }} />
      <Tabs.Screen name="appel" options={{ title: "Appel" }} />
      <Tabs.Screen name="seances" options={{ title: "Séances" }} />
      <Tabs.Screen name="fiches" options={{ title: "Fiches" }} />
      <Tabs.Screen name="profil" options={{ title: "Profil" }} />
    </Tabs>
  );
}
