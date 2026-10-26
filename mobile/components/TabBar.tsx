import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
  /** Icône sur mesure (SVG maison) pour un onglet précis — prime sur `icones`. */
  iconesPersonnalisees?: Record<string, (props: { couleur: string }) => ReactNode>;
};

const FAB = 54;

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
      // (même chemin que la barre par défaut) — sans quoi un clic sur un onglet plante.
      const event = emitter.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
      if (actif !== nom && !event.defaultPrevented) navigateToTab(r.key);
    };

    const onglet = (nom: string) => {
      const r = route(nom);
      if (!r) return null;
      const focus = actif === nom;
      const couleur = focus ? colors.primary : colors.ink;
      const iconePerso = config.iconesPersonnalisees?.[nom];
      return (
        <Pressable key={r.key} accessibilityRole="button" accessibilityState={focus ? { selected: true } : {}} onPress={() => aller(nom)} style={styles.tab}>
          {iconePerso ? iconePerso({ couleur }) : <Ionicons name={focus ? config.icones[nom].active : config.icones[nom].inactive} size={25} color={couleur} />}
          <Text numberOfLines={1} style={[styles.label, { color: couleur, fontFamily: focus ? fontFamily.bodySemiBold : fontFamily.body }]}>
            {descriptors[r.key].options.title}
          </Text>
        </Pressable>
      );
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
  side: { flex: 2, flexDirection: "row" },
  tab: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 4, minHeight: 50 },
  label: { fontSize: 10.5, letterSpacing: -0.3, color: colors.ink, fontFamily: fontFamily.body },
  centerSlot: { flex: 1, alignItems: "center", justifyContent: "flex-end", minHeight: 50 },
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
