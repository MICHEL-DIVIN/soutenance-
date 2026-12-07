import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SqueletteLignes } from "@/components/Squelette";
import { Carte, Ecran } from "@/components/Ui";
import { api, useApi } from "@/lib/api";
import { ecranMobile } from "@/lib/liens";
import type { IoniconName } from "@/lib/icons";
import type { Notification } from "@/lib/types";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

/** « il y a 5 min », « hier », « 12 oct. » - la date d'un avis enregistré. */
function depuis(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 24 * 60) return `Il y a ${Math.round(minutes / 60)} h`;
  if (minutes < 48 * 60) return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

/** Teinte de la pastille d'icône selon la gravité de l'avis. */
const TEINTE: Record<Notification["ton"], { fond: string; icone: string }> = {
  accent: { fond: colors.primarySoft, icone: colors.primary },
  warning: { fond: colors.warningSoft, icone: colors.warningInk },
  danger: { fond: colors.dangerSoft, icone: colors.dangerInk },
};

/** L'icône dit de quoi parle l'avis (séance, fiche, présence…) ; à défaut, sa gravité. */
function iconeDe(n: Notification): IoniconName {
  if (n.lien.startsWith("/enseignant/seances")) return "school-outline";
  if (n.lien.includes("fiches")) return "create-outline";
  if (n.lien.includes("presences")) return "checkbox-outline";
  if (n.lien.includes("emploi-du-temps")) return "calendar-outline";
  if (n.lien === "/compte") return "shield-checkmark-outline";
  return n.ton === "danger" ? "alert-circle-outline" : n.ton === "warning" ? "time-outline" : "notifications-outline";
}

/** Les avis datés sont rangés par jour ; ceux qui décrivent un état courant (« 3 fiches à signer ») n'ont pas de date. */
function groupe(n: Notification): string {
  if (!n.creeLe) return "À traiter";
  const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ecart = Math.round((jour(new Date()) - jour(new Date(n.creeLe))) / 86_400_000);
  if (ecart <= 0) return "Aujourd'hui";
  if (ecart === 1) return "Hier";
  if (ecart < 7) return "Cette semaine";
  return "Plus ancien";
}
const ORDRE_GROUPES = ["À traiter", "Aujourd'hui", "Hier", "Cette semaine", "Plus ancien"];

export default function NotificationsScreen() {
  const { donnees, erreur, nature, recharger } = useApi<Notification[]>("notifications");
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

  const groupes = useMemo(() => {
    const parGroupe = new Map<string, Notification[]>();
    for (const n of donnees ?? []) parGroupe.set(groupe(n), [...(parGroupe.get(groupe(n)) ?? []), n]);
    return ORDRE_GROUPES.filter((g) => parGroupe.has(g)).map((g) => ({ titre: g, items: parGroupe.get(g)! }));
  }, [donnees]);

  const sousTitre = !donnees ? undefined : nouvelles.size > 0 ? `${nouvelles.size} nouvelle${nouvelles.size > 1 ? "s" : ""}` : donnees.length > 0 ? "Tout est à jour" : undefined;

  return (
    <Ecran onRefresh={recharger} bas={40}>
      <ScreenHeader back title="Notifications" subtitle={sousTitre} />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
      {!donnees && !erreur && <SqueletteLignes lignes={4} />}
      {donnees && donnees.length === 0 && (
        <EmptyState icon="notifications-off-outline" title="Aucune notification" text="Les séances, fiches et justificatifs qui vous concernent apparaîtront ici." />
      )}

      <View style={styles.groupes}>
        {groupes.map((g) => (
          <View key={g.titre}>
            <View style={styles.groupeTete}>
              <Text style={styles.groupeTitre}>{g.titre}</Text>
              <View style={styles.groupeFilet} />
              <Text style={styles.groupeNombre}>{g.items.length}</Text>
            </View>
            <View style={{ gap: 10 }}>
              {g.items.map((n) => {
                const cible = ecranMobile(n.lien);
                const nouvelle = nouvelles.has(n.cle);
                const teinte = TEINTE[n.ton];
                return (
                  <Carte key={n.cle} onPress={cible ? () => router.push(cible) : undefined} style={nouvelle ? styles.carteNouvelle : undefined}>
                    <View style={styles.ligne}>
                      <View style={[styles.tuile, { backgroundColor: teinte.fond }, !nouvelle && styles.tuileLue]}>
                        <Ionicons name={iconeDe(n)} size={20} color={teinte.icone} />
                      </View>
                      <View style={styles.corps}>
                        {n.titre && <Text style={[styles.titre, !nouvelle && styles.texteLu]}>{n.titre}</Text>}
                        <Text style={[styles.texte, !nouvelle && styles.texteLu]}>{n.texte}</Text>
                        {n.creeLe && <Text style={styles.date}>{depuis(n.creeLe)}</Text>}
                      </View>
                      {nouvelle && <View style={styles.pastilleNouvelle} accessibilityLabel="Nouvelle" />}
                      {cible && <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />}
                    </View>
                  </Carte>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  groupes: { gap: 22 },
  groupeTete: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  groupeTitre: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  groupeFilet: { flex: 1, height: 1, backgroundColor: colors.border },
  groupeNombre: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  carteNouvelle: { borderColor: colors.primarySoftStrong },
  ligne: { flexDirection: "row", gap: 12, alignItems: "center" },
  tuile: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  tuileLue: { opacity: 0.6 },
  corps: { flex: 1, gap: 2 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 14.5, color: colors.ink, lineHeight: 20 },
  texte: { fontFamily: fontFamily.bodyMedium, fontSize: 14.5, color: colors.ink, lineHeight: 20 },
  texteLu: { color: colors.inkSecondary },
  date: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted, marginTop: 2 },
  pastilleNouvelle: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
});
