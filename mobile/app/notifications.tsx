import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Carte, Chargement, Ecran } from "@/components/Ui";
import { api, useApi } from "@/lib/api";
import { ecranMobile } from "@/lib/liens";
import type { Notification } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/** « il y a 5 min », « hier », « 12 oct. » - la date d'un avis enregistré. */
function depuis(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 24 * 60) return `Il y a ${Math.round(minutes / 60)} h`;
  if (minutes < 48 * 60) return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export default function NotificationsScreen() {
  const { donnees, erreur, chargement, recharger } = useApi<Notification[]>("notifications");
  const couleur = { accent: colors.primary, warning: colors.warning, danger: colors.danger };
  // Ce qui était non lu à l'ouverture reste mis en évidence pendant la visite, même une fois marqué lu côté serveur.
  const [nouvelles, setNouvelles] = useState<Set<string>>(new Set());
  const dejaVues = useRef(new Set<string>());

  useEffect(() => {
    if (!donnees) return;
    const aMarquer = donnees.filter((n) => !n.lue && !dejaVues.current.has(n.cle));
    if (aMarquer.length === 0) return;
    aMarquer.forEach((n) => dejaVues.current.add(n.cle));
    setNouvelles((avant) => new Set([...avant, ...aMarquer.map((n) => n.cle)]));
    // Le compteur des autres écrans se met à jour à leur retour au premier plan (rechargement au focus).
    void api("notifications/lues", { methode: "POST" }).catch(() => undefined);
  }, [donnees]);

  return (
    <Ecran onRefresh={recharger} refreshing={chargement && donnees !== null} bas={40}>
      <ScreenHeader back title="Notifications" />
      {erreur && <Bandeau texte={erreur} />}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EmptyState icon="notifications-off-outline" title="Aucune notification" />}
      <View style={{ gap: 10 }}>
        {(donnees ?? []).map((n) => {
          const cible = ecranMobile(n.lien);
          const nouvelle = nouvelles.has(n.cle);
          return (
            <Carte key={n.cle} onPress={cible ? () => router.push(cible) : undefined}>
              <View style={styles.ligne}>
                <View style={[styles.point, { backgroundColor: couleur[n.ton] }, !nouvelle && styles.pointLu]} />
                <View style={{ flex: 1, gap: 2 }}>
                  {n.titre && <Text style={[styles.titre, !nouvelle && styles.texteLu]}>{n.titre}</Text>}
                  <Text style={[styles.texte, !nouvelle && styles.texteLu]}>{n.texte}</Text>
                  {n.creeLe && <Text style={styles.date}>{depuis(n.creeLe)}</Text>}
                </View>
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
  pointLu: { opacity: 0.35 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 14.5, color: colors.ink, lineHeight: 20 },
  texte: { fontFamily: fontFamily.bodyMedium, fontSize: 14.5, color: colors.ink, lineHeight: 20 },
  texteLu: { color: colors.inkMuted },
  date: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted, marginTop: 2 },
});
