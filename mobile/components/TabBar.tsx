import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ChecklistIcon } from "@/components/ChecklistIcon";
import { IoniconName } from "@/data/subjects";
import { colors } from "@/theme/colors";
import { shadowTopBar } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Barre d'onglets de la maquette : carte blanche arrondie en haut, 2 onglets
// + bouton central surélevé + 2 onglets, icônes pleines quand l'onglet est
// actif. Le bouton central garde un libellé "Scanner QR" sous lui.
const TABS: Record<string, { active: IoniconName; inactive: IoniconName }> = {
  accueil: { active: "home", inactive: "home-outline" },
  "emploi-du-temps": { active: "calendar", inactive: "calendar-outline" },
  presences: { active: "checkbox", inactive: "list-outline" },
  profil: { active: "person", inactive: "person-outline" },
};

const LEFT = ["accueil", "emploi-du-temps"];
const RIGHT = ["presences", "profil"];
const CENTER = "scanner";
const FAB = 62;

// Props non typées sur BottomTabBarProps : pas d'import @react-navigation/*
// en code applicatif (cf. mobile/AGENTS.md).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function TabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();

  const go = (routeName: string) => {
    const route = state.routes.find((r: any) => r.name === routeName);
    if (!route) return;
    const focused = state.routes[state.index]?.name === routeName;
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigation.navigate(routeName);
  };

  const renderTab = (routeName: string) => {
    const route = state.routes.find((r: any) => r.name === routeName);
    if (!route) return null;
    const { options } = descriptors[route.key];
    const focused = state.routes[state.index]?.name === routeName;
    const color = focused ? colors.primary : colors.ink;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityState={focused ? { selected: true } : {}}
        accessibilityLabel={options.title ?? routeName}
        onPress={() => go(routeName)}
        style={styles.tab}
      >
        {routeName === "presences" ? (
          <ChecklistIcon size={27} color={color} />
        ) : (
          <Ionicons name={focused ? TABS[routeName].active : TABS[routeName].inactive} size={25} color={color} />
        )}
        <Text
          numberOfLines={1}
          style={[styles.label, { color, fontFamily: focused ? fontFamily.bodySemiBold : fontFamily.body }]}
        >
          {options.title}
        </Text>
      </Pressable>
    );
  };

  const centerFocused = state.routes[state.index]?.name === CENTER;
  // Le scanner est plein écran (caméra bord à bord) : pas de barre d'onglets.
  if (centerFocused) return null;

  return (
    <View style={[styles.outer, shadowTopBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar}>
        <View style={styles.side}>{LEFT.map(renderTab)}</View>
        <Pressable
          onPress={() => go(CENTER)}
          style={styles.centerSlot}
          accessibilityRole="button"
          accessibilityLabel="Scanner le QR de présence"
          accessibilityState={centerFocused ? { selected: true } : {}}
        >
          <View style={styles.fabHalo}>
            <View style={[styles.fab, centerFocused && styles.fabActive]}>
              <Ionicons name="qr-code-outline" size={26} color={colors.white} />
            </View>
          </View>
          <Text style={[styles.label, styles.centerLabel, centerFocused && { color: colors.primary }]}>Scanner QR</Text>
        </Pressable>
        <View style={styles.side}>{RIGHT.map(renderTab)}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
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
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.primarySoftStrong,
  },
  fabActive: { backgroundColor: colors.primaryDark },
});
