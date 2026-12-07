import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { CONTENUS, referenceErreur, type NatureErreur } from "@/lib/erreurs";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

const TONS = {
  danger: { fort: colors.danger, doux: colors.dangerSoft, encre: colors.dangerInk },
  warning: { fort: colors.warning, doux: colors.warningSoft, encre: colors.warningInk },
  primary: { fort: colors.primary, doux: colors.primarySoft, encre: colors.primaryDark },
};

/** Illustration : un écran de téléphone stylisé qui flotte doucement, un halo et une pastille portant le pictogramme. */
export function IllustrationErreur({ nature }: { nature: NatureErreur }) {
  const contenu = CONTENUS[nature];
  const ton = TONS[contenu.ton];
  const flotte = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let boucle: Animated.CompositeAnimation | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduit) => {
      if (reduit) return;
      boucle = Animated.loop(
        Animated.sequence([
          Animated.timing(flotte, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(flotte, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      );
      boucle.start();
    });
    return () => boucle?.stop();
  }, [flotte]);

  const decalage = flotte.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  return (
    <View style={styles.scene} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {nature === "introuvable" && <Text style={styles.grand404}>404</Text>}
      <View style={[styles.halo, { backgroundColor: ton.doux }]} />
      <View style={[styles.bulle, { top: 22, left: 18, width: 12, height: 12, backgroundColor: ton.doux }]} />
      <View style={[styles.bulle, { top: 8, right: 30, width: 8, height: 8, backgroundColor: ton.doux }]} />
      <View style={[styles.bulle, { bottom: 46, right: 12, width: 16, height: 16, backgroundColor: ton.doux }]} />
      <Animated.View style={[styles.telephone, { transform: [{ translateY: decalage }] }]}>
        <View style={styles.encoche} />
        <View style={[styles.ligne, { width: "70%" }]} />
        <View style={[styles.ligne, { width: "92%" }]} />
        <View style={[styles.ligne, { width: "55%" }]} />
        <View style={[styles.carteFantome, { borderColor: ton.doux }]} />
      </Animated.View>
      <View style={[styles.pastille, { backgroundColor: ton.fort }]}>
        <Ionicons name={contenu.icone} size={28} color={colors.white} />
      </View>
    </View>
  );
}

type Props = {
  nature: NatureErreur;
  titre?: string;
  /** Message précis de l'API : il devient l'explication d'une action refusée, sinon il reste dans les détails. */
  message?: string | null;
  onReessayer?: () => unknown;
  /** Identifiant technique éventuel (erreur JavaScript) ajouté au rapport. */
  detail?: string;
};

/**
 * Écran d'erreur complet, à la manière des grandes applications : ce qui se passe, pourquoi, ce que l'on peut
 * faire, et les boutons pour le faire. Le détail technique reste replié et se partage en un geste.
 */
export function EtatErreur({ nature, titre, message, onReessayer, detail }: Props) {
  const contenu = CONTENUS[nature];
  const ton = TONS[contenu.ton];
  const [reessai, setReessai] = useState(false);
  const [details, setDetails] = useState(false);
  const reference = useMemo(() => referenceErreur(), []);
  const apparition = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(apparition, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [apparition]);

  const rapport = [`Référence : ${reference}`, `Nature : ${contenu.etiquette}`, message ? `Message : ${message}` : null, detail ? `Détail : ${detail}` : null, `Date : ${new Date().toLocaleString("fr-FR")}`]
    .filter(Boolean)
    .join("\n");

  const reessayer = async () => {
    if (!onReessayer) return;
    setReessai(true);
    try {
      await onReessayer();
    } finally {
      setReessai(false);
    }
  };
  const retour = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const texte = nature === "requete" && message ? message : contenu.texte;

  return (
    <Animated.View
      accessibilityRole="alert"
      style={[styles.page, { opacity: apparition, transform: [{ translateY: apparition.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}
    >
      <IllustrationErreur nature={nature} />
      <View style={[styles.etiquette, { backgroundColor: ton.doux }]}>
        <Text style={[styles.etiquetteTexte, { color: ton.encre }]}>{contenu.etiquette.toUpperCase()}</Text>
      </View>
      <Text style={styles.titre}>{titre ?? contenu.titre}</Text>
      <Text style={styles.texte}>{texte}</Text>

      <View style={styles.conseils}>
        <View style={styles.conseilsTete}>
          <Ionicons name="bulb-outline" size={16} color={colors.primary} />
          <Text style={styles.conseilsTitre}>Que pouvez-vous faire ?</Text>
        </View>
        {contenu.conseils.map((c) => (
          <View key={c} style={styles.conseil}>
            <View style={styles.coche}>
              <Ionicons name="checkmark" size={11} color={colors.primary} />
            </View>
            <Text style={styles.conseilTexte}>{c}</Text>
          </View>
        ))}
      </View>

      {nature === "session" ? (
        <Button label="Se reconnecter" icon="log-in-outline" onPress={() => router.replace("/connexion")} style={styles.bouton} />
      ) : onReessayer ? (
        <Button label={reessai ? "Nouvelle tentative…" : "Réessayer"} icon="refresh" loading={reessai} onPress={() => void reessayer()} style={styles.bouton} />
      ) : null}
      {nature !== "session" && <Button label="Retour" icon="arrow-back" variant="outline" onPress={retour} style={styles.bouton} />}

      <Pressable onPress={() => setDetails((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: details }} style={styles.detailsBouton} hitSlop={8}>
        <Text style={styles.detailsLien}>Détails pour le support</Text>
        <Ionicons name={details ? "chevron-up" : "chevron-down"} size={14} color={colors.inkSecondary} />
      </Pressable>
      {details && (
        <View style={styles.details}>
          <Text style={styles.rapport} selectable>
            {rapport}
          </Text>
          <Pressable onPress={() => void Share.share({ message: `eduKa - rapport d'erreur\n${rapport}` })} style={styles.partager} accessibilityRole="button">
            <Ionicons name="share-outline" size={14} color={colors.ink} />
            <Text style={styles.partagerTexte}>Partager le rapport</Text>
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
}

/**
 * Remplace `{erreur && <Bandeau texte={erreur} />}` d'un écran qui charge des données : sans aucune donnée, l'état
 * d'erreur complet prend la place du contenu ; si une donnée est déjà là, un bandeau discret signale qu'elle n'a
 * pas pu être actualisée, sans effacer ce que l'utilisateur lit.
 */
export function ErreurChargement({
  erreur,
  nature,
  aDesDonnees,
  onReessayer,
  titre,
  compact,
}: {
  erreur: string | null;
  nature: NatureErreur | null;
  aDesDonnees: boolean;
  onReessayer?: () => unknown;
  titre?: string;
  /** Tableau de bord fait de plusieurs blocs : jamais d'écran complet, un bandeau même sans donnée. */
  compact?: boolean;
}) {
  if (!erreur) return null;
  const n = nature ?? "inattendue";
  if (!aDesDonnees && !compact) return <EtatErreur nature={n} message={erreur} onReessayer={onReessayer} titre={titre} />;
  const texte = aDesDonnees
    ? n === "reseau"
      ? "Hors ligne : affichage des dernières données reçues."
      : `Affichage peut-être pas à jour : ${erreur}`
    : `${CONTENUS[n].titre}. ${erreur}`;
  return (
    <View style={styles.perime} accessibilityRole="alert">
      <Ionicons name={CONTENUS[n].icone} size={18} color={colors.warningInk} />
      <Text style={styles.perimeTexte}>{texte}</Text>
      {onReessayer && (
        <Pressable onPress={() => void onReessayer()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Actualiser">
          <Ionicons name="refresh" size={18} color={colors.warningInk} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: "center", paddingHorizontal: 8, paddingVertical: 20 },
  scene: { width: 220, height: 180, alignItems: "center", justifyContent: "center" },
  grand404: { position: "absolute", top: -6, fontFamily: fontFamily.display, fontSize: 88, color: colors.primary, opacity: 0.1, letterSpacing: -4 },
  halo: { position: "absolute", width: 150, height: 150, borderRadius: 75, top: 26 },
  bulle: { position: "absolute", borderRadius: 99 },
  telephone: {
    width: 104,
    height: 150,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    paddingTop: 22,
    gap: 8,
    shadowColor: "#1E2A3B",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  encoche: { position: "absolute", top: 8, alignSelf: "center", left: 38, width: 28, height: 5, borderRadius: 3, backgroundColor: colors.border },
  ligne: { height: 7, borderRadius: 4, backgroundColor: colors.line },
  carteFantome: { marginTop: 6, flex: 1, borderRadius: 10, borderWidth: 2, borderStyle: "dashed" },
  pastille: {
    position: "absolute",
    bottom: 4,
    right: 40,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 6,
    borderColor: colors.surface,
  },
  etiquette: { marginTop: 18, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 4 },
  etiquetteTexte: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.xxs, letterSpacing: 0.6 },
  titre: { marginTop: 10, fontFamily: fontFamily.display, fontSize: fontSize.xl, color: colors.ink, textAlign: "center" },
  texte: { marginTop: 8, fontFamily: fontFamily.body, fontSize: fontSize.base, lineHeight: 22, color: colors.inkSecondary, textAlign: "center", maxWidth: 340 },
  conseils: { alignSelf: "stretch", marginTop: 18, marginBottom: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 9 },
  conseilsTete: { flexDirection: "row", alignItems: "center", gap: 6 },
  conseilsTitre: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  conseil: { flexDirection: "row", alignItems: "flex-start", gap: 9 },
  coche: { marginTop: 2, width: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  conseilTexte: { flex: 1, fontFamily: fontFamily.body, fontSize: fontSize.sm, lineHeight: 19, color: colors.inkSecondary },
  bouton: { alignSelf: "stretch", marginTop: 10 },
  detailsBouton: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 18 },
  detailsLien: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.xs, color: colors.inkSecondary },
  details: { alignSelf: "stretch", marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, backgroundColor: colors.surfaceMuted },
  rapport: { fontFamily: fontFamily.body, fontSize: fontSize.xs, lineHeight: 18, color: colors.inkSecondary },
  partager: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 10, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  partagerTexte: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.xs, color: colors.ink },
  perime: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.warningSoft, marginBottom: 12 },
  perimeTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.warningInk },
});
