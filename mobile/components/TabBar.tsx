import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/lib/icons";
import { colors } from "@/theme/colors";
import { shadowTopBar } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type ConfigOnglets = {
  gauche: string[];
  droite: string[];
  /** Onglet central surélevé (scanner QR de l'étudiant), masqué quand il est actif. */
  centre?: {
    nom: string;
    libelle: string;
    icone: IoniconName;
    /** Garde la barre visible quand l'onglet central est actif (l'enseignant y reste ; le scanner étudiant est plein écran). */
    garderBarre?: boolean;
  };
  icones: Record<string, { active: IoniconName; inactive: IoniconName }>;
  /** Icône sur mesure (SVG maison) pour un onglet précis - prime sur `icones`. */
  iconesPersonnalisees?: Record<string, (props: { couleur: string }) => ReactNode>;
};

const FAB = 54;

/**
 * Un onglet de la barre. Un seul réglage anime tout, de 0 (replié) à 1 (déployé) : la pastille verte s'estompe en fondu,
 * le libellé s'ouvre à droite de l'icône en gagnant sa largeur peu à peu, et le remplissage de la pastille grandit.
 * Comme la largeur de l'onglet change à chaque image, les autres onglets glissent avec lui au lieu de sauter.
 * L'ancien onglet actif se referme de la même façon, en même temps. L'animation reste dans la barre : la page n'est
 * jamais touchée.
 */
const DUREE_ONGLET = 280;
const ECART_LIBELLE = 6;

function Onglet({ actif, icone, titre, couleur, onPress }: { actif: boolean; icone: ReactNode; titre: string; couleur: string; onPress: () => void }) {
  const progres = useRef(new Animated.Value(actif ? 1 : 0)).current;
  // Largeur du libellé, mesurée sur un double invisible : on ne peut animer vers « la largeur du texte » qu'en la connaissant.
  const [largeurTexte, setLargeurTexte] = useState(0);

  useEffect(() => {
    // Largeur et marges ne s'animent pas avec le pilote natif ; l'élément est petit, le coût est négligeable.
    Animated.timing(progres, { toValue: actif ? 1 : 0, duration: DUREE_ONGLET, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [actif, progres]);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={titre} accessibilityState={actif ? { selected: true } : {}} onPress={onPress} style={styles.tab}>
      <Animated.View style={[styles.tabContenu, { paddingHorizontal: progres.interpolate({ inputRange: [0, 1], outputRange: [7.5, 10] }) }]}>
        <Animated.View style={[styles.tabFond, { opacity: progres }]} />
        {icone}
        <Animated.View style={{ width: progres.interpolate({ inputRange: [0, 1], outputRange: [0, largeurTexte + ECART_LIBELLE + 2] }), overflow: "hidden", opacity: progres }}>
          <Text numberOfLines={1} style={[styles.labelActif, { color: couleur, marginLeft: ECART_LIBELLE, width: largeurTexte + 2 }]}>
            {titre}
          </Text>
        </Animated.View>
        {/* Double invisible dans une rangée large : le texte y prend sa largeur naturelle, sans être rogné par l'onglet. */}
        <View style={styles.mesure} pointerEvents="none">
          <Text style={styles.labelActif} onLayout={(e) => setLargeurTexte(Math.ceil(e.nativeEvent.layout.width))}>
            {titre}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

// Props non typées : pas d'import @react-navigation/* en code applicatif.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function creerTabBar(config: ConfigOnglets) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function TabBar({ state, descriptors, emitter, navigateToTab }: any) {
    const insets = useSafeAreaInsets();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const route = (nom: string) => state.routes.find((r: any) => r.name === nom);
    const actif = state.routes[state.index]?.name;

    const aller = (nom: string) => {
      const r = route(nom);
      if (!r) return;
      // Expo Router 58 ne passe plus `navigation` à une barre d'onglets personnalisée : `emitter` et `navigateToTab`
      // (même chemin que la barre par défaut) - sans quoi un clic sur un onglet plante.
      const event = emitter.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
      if (actif !== nom && !event.defaultPrevented) {
        // Surtout pas de LayoutAnimation ici : elle animerait aussi la mise en page de la page qui s'affiche, qui
        // « bougerait » à chaque changement d'onglet. Seul le libellé s'anime (voir `LibelleActif`), dans la barre.
        navigateToTab(r.key);
      }
    };

    const onglet = (nom: string) => {
      const r = route(nom);
      if (!r) return null;
      const focus = actif === nom;
      const couleur = focus ? colors.primary : colors.ink;
      const iconePerso = config.iconesPersonnalisees?.[nom];
      const icone = iconePerso ? iconePerso({ couleur }) : <Ionicons name={focus ? config.icones[nom].active : config.icones[nom].inactive} size={25} color={couleur} />;
      const titre: string = descriptors[r.key].options.title;
      return <Onglet key={r.key} actif={focus} icone={icone} titre={titre} couleur={couleur} onPress={() => aller(nom)} />;
    };

    if (config.centre && actif === config.centre.nom && !config.centre.garderBarre) return null;

    return (
      <View style={[styles.outer, shadowTopBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.bar}>
          <View style={styles.side}>{config.gauche.map(onglet)}</View>
          {config.centre && (
            <Pressable onPress={() => aller(config.centre!.nom)} style={styles.centerSlot} accessibilityRole="button" accessibilityLabel={config.centre.libelle}>
              <View style={styles.fabHalo}>
                <View style={styles.fab}>
                  <Ionicons name={config.centre.icone} size={26} color={colors.white} />
                </View>
              </View>
              <Text style={[styles.label, styles.centerLabel]}>{config.centre.libelle}</Text>
            </Pressable>
          )}
          <View style={styles.side}>{config.droite.map(onglet)}</View>
        </View>
      </View>
    );
  };
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderColor: colors.border,
  },
  bar: { flexDirection: "row", alignItems: "flex-end", paddingTop: 10, paddingHorizontal: 2 },
  side: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-evenly", minHeight: 50 },
  tab: { height: 44, justifyContent: "center" },
  tabContenu: { height: 44, minWidth: 40, alignItems: "center", justifyContent: "center", flexDirection: "row" },
  tabFond: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22, backgroundColor: colors.primarySoft },
  // Double du libellé, hors flux et invisible : sert uniquement à mesurer sa largeur.
  mesure: { position: "absolute", left: 0, top: 0, width: 300, flexDirection: "row", opacity: 0 },
  labelActif: { flexShrink: 1, fontSize: 12, letterSpacing: -0.2, fontFamily: fontFamily.bodySemiBold },
  label: { fontSize: 10.5, letterSpacing: -0.3, color: colors.ink, fontFamily: fontFamily.body },
  centerSlot: { width: 76, alignItems: "center", justifyContent: "flex-end", minHeight: 50 },
  centerLabel: { marginTop: 4 },
  fabHalo: {
    position: "absolute",
    bottom: 22,
    width: FAB + 12,
    height: FAB + 12,
    borderRadius: (FAB + 12) / 2,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.ink,
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
  },
});
