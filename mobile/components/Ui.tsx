import { ReactNode, useCallback, useEffect, useRef } from "react";
import { ActivityIndicator, Dimensions, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, ViewStyle, type ScrollViewInstance } from "react-native";
import { ContexteClavier, champActif, useHautClavier } from "@/lib/clavier";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { IoniconName } from "@/lib/icons";
import { useRafraichissementManuel } from "@/lib/rafraichissement";
import type { EtatSms, StatutJustificatif, StatutPresence, StatutSeance, StatutSignature } from "@/lib/types";
import { LIBELLE_JUSTIFICATIF, LIBELLE_PRESENCE, LIBELLE_SIGNATURE, LIBELLE_STATUT_SEANCE } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised, radius, SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export function Ecran({
  children,
  onRefresh,
  bas = 96,
}: {
  children: ReactNode;
  /** Active le « tirer pour rafraîchir ». Le spinner suit le seul geste de l'utilisateur, jamais les chargements silencieux. */
  onRefresh?: () => unknown;
  bas?: number;
}) {
  const manuel = useRafraichissementManuel(onRefresh);
  const hautClavier = useHautClavier();
  const hautClavierRef = useRef(hautClavier);
  hautClavierRef.current = hautClavier;
  const defilement = useRef<ScrollViewInstance>(null);
  const position = useRef(0);

  // Remonte le champ actif juste au-dessus du clavier s'il est caché dessous.
  const rendreChampVisible = useCallback(() => {
    const haut = hautClavierRef.current;
    const champ = champActif();
    if (haut === null || !champ) return;
    champ.measureInWindow((_x, y, _l, h) => {
      const depassement = y + h + MARGE_CLAVIER - haut;
      if (depassement > 0) defilement.current?.scrollTo({ y: position.current + depassement, animated: true });
    });
  }, []);

  // À l'ouverture du clavier : on attend que la place réservée soit mise en page avant de défiler.
  useEffect(() => {
    if (hautClavier === null) return;
    const minuterie = setTimeout(rendreChampVisible, 60);
    return () => clearTimeout(minuterie);
  }, [hautClavier, rendreChampVisible]);

  // Place réservée sous le contenu pour pouvoir faire défiler le dernier champ au-dessus du clavier. Hauteur de
  // l'écran entier (barre de navigation comprise), repère du haut du clavier : trop réserver ne gêne pas, trop
  // peu empêcherait le dernier bouton de passer au-dessus du clavier.
  const placeClavier = hautClavier === null ? 0 : Math.max(0, Dimensions.get("screen").height - hautClavier);

  return (
    <ContexteClavier.Provider value={rendreChampVisible}>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView
          ref={defilement}
          contentContainerStyle={[styles.contenu, { paddingBottom: bas + placeClavier }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            position.current = e.nativeEvent.contentOffset.y;
          }}
          refreshControl={onRefresh ? <RefreshControl refreshing={manuel.refreshing} onRefresh={manuel.onRefresh} tintColor={colors.primary} /> : undefined}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </ContexteClavier.Provider>
  );
}

/** Espace laissé entre le bas du champ actif et le haut du clavier (libellé d'erreur compris). */
const MARGE_CLAVIER = 40;

export function Carte({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (!onPress) return <View style={[styles.carte, cardRaised, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.carte, cardRaised, style, pressed && styles.appui]}>
      {children}
    </Pressable>
  );
}

type Ton = "primary" | "success" | "danger" | "warning" | "neutre" | "violet";
const TONS: Record<Ton, { bg: string; fg: string }> = {
  primary: { bg: colors.primarySoft, fg: colors.primary },
  success: { bg: colors.successSoft, fg: colors.successInk },
  danger: { bg: colors.dangerSoft, fg: colors.dangerInk },
  warning: { bg: colors.warningSoft, fg: colors.warningInk },
  neutre: { bg: colors.surfaceMuted, fg: colors.inkSecondary },
  violet: { bg: colors.violetSoft, fg: "#5B21B6" },
};

export function Pastille({ texte, ton = "neutre", icone }: { texte: string; ton?: Ton; icone?: IoniconName }) {
  const t = TONS[ton];
  return (
    <View style={[styles.pastille, { backgroundColor: t.bg }]}>
      {icone && <Ionicons name={icone} size={12} color={t.fg} />}
      <Text style={[styles.pastilleTexte, { color: t.fg }]} numberOfLines={1}>
        {texte}
      </Text>
    </View>
  );
}

const TON_SEANCE: Record<StatutSeance, Ton> = { prevue: "neutre", en_cours: "primary", effectuee: "success", annulee: "danger", reportee: "warning" };
/** `nonAssuree` : séance prévue dont l'heure de fin est passée sans démarrage (calculé par le serveur). */
export const PastilleSeance = ({ statut, nonAssuree }: { statut: StatutSeance; nonAssuree?: boolean }) =>
  nonAssuree ? <Pastille texte="Non assurée" ton="danger" /> : <Pastille texte={LIBELLE_STATUT_SEANCE[statut]} ton={TON_SEANCE[statut]} />;

const TON_PRESENCE: Record<StatutPresence, Ton> = { present: "success", absent: "danger", absent_justifie: "violet" };
export const PastillePresence = ({ statut }: { statut: StatutPresence }) => <Pastille texte={LIBELLE_PRESENCE[statut]} ton={TON_PRESENCE[statut]} />;

const TON_JUSTIF: Record<StatutJustificatif, Ton> = { en_attente: "warning", valide: "success", refuse: "danger" };
export const PastilleJustificatif = ({ statut }: { statut: StatutJustificatif }) => <Pastille texte={`Justificatif ${LIBELLE_JUSTIFICATIF[statut].toLowerCase()}`} ton={TON_JUSTIF[statut]} />;

const TON_SIGNATURE: Record<StatutSignature, Ton> = { en_attente: "warning", signe: "success", conteste: "danger" };
export const PastilleSignature = ({ statut }: { statut: StatutSignature }) => <Pastille texte={LIBELLE_SIGNATURE[statut]} ton={TON_SIGNATURE[statut]} />;

export function Bandeau({ texte, ton = "danger" }: { texte: string; ton?: "danger" | "warning" | "success" | "primary" }) {
  const t = TONS[ton];
  return (
    <View style={[styles.bandeau, { backgroundColor: t.bg }]}>
      <Ionicons name={ton === "success" ? "checkmark-circle" : ton === "primary" ? "information-circle" : "alert-circle"} size={18} color={t.fg} />
      <Text style={[styles.bandeauTexte, { color: t.fg }]}>{texte}</Text>
    </View>
  );
}

/** Dit ce qu'est devenu le SMS que l'utilisateur vient de provoquer ; son contenu n'existe que sur le téléphone du destinataire. */
export function BandeauSms({ sms }: { sms?: EtatSms | null }) {
  if (!sms) return null;
  if (sms.statut === "envoye") return <Bandeau ton="success" texte={`SMS envoyé au ${sms.destinataire}.`} />;
  if (sms.statut === "en_attente") return <Bandeau ton="primary" texte={`SMS en cours d'envoi au ${sms.destinataire} ; l'envoi est retenté automatiquement en cas de coupure.`} />;
  if (sms.statut === "non_configure") return <Bandeau ton="warning" texte="Le serveur n'a pas de passerelle SMS configurée : aucun SMS n'est parti." />;
  return <Bandeau texte={`Le SMS n'a pas pu être envoyé${sms.erreur ? ` : ${sms.erreur}` : ""}.`} />;
}

export function Chargement() {
  return (
    <View style={styles.chargement}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function Titre({ children, sous }: { children: string; sous?: string }) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.titre}>{children}</Text>
      {sous && <Text style={styles.sousTitre}>{sous}</Text>}
    </View>
  );
}

export function LigneLien({ icone, libelle, detail, onPress, ton = colors.primary }: { icone: IoniconName; libelle: string; detail?: string; onPress: () => void; ton?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.lien, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <View style={[styles.lienIcone, { backgroundColor: `${ton}18` }]}>
        <Ionicons name={icone} size={19} color={ton} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.lienLibelle}>{libelle}</Text>
        {detail && <Text style={styles.lienDetail}>{detail}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  contenu: { paddingHorizontal: SCREEN_PADDING, paddingTop: 8 },
  carte: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16 },
  appui: { opacity: 0.94, transform: [{ scale: 0.99 }] },
  pastille: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  pastilleTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12 },
  bandeau: { flexDirection: "row", gap: 10, alignItems: "flex-start", borderRadius: radius.md, padding: 12, marginBottom: 14 },
  bandeauTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 13.5, lineHeight: 19 },
  chargement: { paddingVertical: 40, alignItems: "center" },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 26, color: colors.ink, letterSpacing: -0.4 },
  sousTitre: { fontFamily: fontFamily.body, fontSize: 14, color: colors.inkSecondary, marginTop: 3, lineHeight: 20 },
  lien: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 4, borderRadius: radius.md },
  lienIcone: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  lienLibelle: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  lienDetail: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
});
