import { StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran } from "@/components/Ui";
import { useApi } from "@/lib/api";
import type { Notification } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Les liens de l'API désignent des pages web : on les traduit vers les écrans mobiles équivalents.
function ecranMobile(lien: string): Href | null {
  if (lien.startsWith("/enseignant/seances/")) return `/seance/${lien.split("/").pop()}` as Href;
  const correspondances: Record<string, Href> = {
    "/enseignant/fiches": "/(enseignant)/fiches",
    "/enseignant/seances": "/(enseignant)/seances",
    "/etudiant/fiches-de-cours": "/fiches-de-cours",
    "/etudiant/presences": "/(etudiant)/presences",
  };
  return correspondances[lien] ?? null;
}

export default function NotificationsScreen() {
  const { donnees, erreur, chargement, recharger } = useApi<Notification[]>("notifications");
  const couleur = { accent: colors.primary, warning: colors.warning, danger: colors.danger };

  return (
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null} bas={40}>
      <ScreenHeader back title="Notifications" />
      {erreur && <Bandeau texte={erreur} />}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EmptyState icon="notifications-off-outline" title="Aucune notification" />}
      <View style={{ gap: 10 }}>
        {(donnees ?? []).map((n, i) => {
          const cible = ecranMobile(n.lien);
          return (
            <Carte key={i} onPress={cible ? () => router.push(cible) : undefined}>
              <View style={styles.ligne}>
                <View style={[styles.point, { backgroundColor: couleur[n.ton] }]} />
                <Text style={styles.texte}>{n.texte}</Text>
              </View>
            </Carte>
          );
        })}
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  point: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  texte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14.5, color: colors.ink, lineHeight: 20 },
});
