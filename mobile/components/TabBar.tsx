import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarDays, FileText, Home, QrCode, User } from "lucide-react-native";
import { colors } from "@/theme/colors";
import { shadowTopBar } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Même structure que components/home/BottomTabBar.tsx dans GestionBiblio :
// carte blanche flottante à coins arrondis en haut, deux groupes de 2
// onglets répartis de part et d'autre d'un bouton central surélevé — même
// répartition 2+FAB+2 que l'original, maintenant qu'Accueil porte le total à
// 4 destinations réelles.
const ICONS: Record<string, typeof CalendarDays> = {
  accueil: Home,
  "emploi-du-temps": CalendarDays,
  justifications: FileText,
  profil: User,
};

const LEFT_ROUTES = ["accueil", "emploi-du-temps"];
const RIGHT_ROUTES = ["justifications", "profil"];
const CENTER_ROUTE = "scanner";
const FAB_SIZE = 56;

// Props volontairement non typées sur BottomTabBarProps de
// @react-navigation/bottom-tabs : eduKa (Expo SDK 57) n'importe plus depuis
// les paquets @react-navigation/* en code applicatif (cf. mobile/AGENTS.md).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function TabBar({ state, descriptors, navigation }: any) {
  const insets = useSafeAreaInsets();

  const centerRoute = state.routes.find((r: any) => r.name === CENTER_ROUTE);
  const centerIndex = state.routes.findIndex((r: any) => r.name === CENTER_ROUTE);
  const isCenterFocused = state.index === centerIndex;

  const renderTab = (routeName: string) => {
    const route = state.routes.find((r: any) => r.name === routeName);
    if (!route) return null;
    const index = state.routes.findIndex((r: any) => r.key === route.key);
    const { options } = descriptors[route.key];
    const focused = state.index === index;
    const Icon = ICONS[routeName];
    const color = focused ? colors.accent : colors.inkMuted;

    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityState={focused ? { selected: true } : {}}
        accessibilityLabel={options.title ?? route.name}
        onPress={() => {
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        }}
        style={styles.tabBtn}
      >
        <Icon size={22} color={color} strokeWidth={focused ? 2.4 : 2} />
        <Text style={[styles.tabLabel, { color, fontFamily: focused ? fontFamily.bodySemiBold : fontFamily.bodyMedium }]}>
          {options.title}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrapper}>
      <View style={[styles.outer, shadowTopBar, { paddingBottom: insets.bottom || 10 }]}>
        <View style={styles.bar}>
          <View style={styles.sideGroup}>{LEFT_ROUTES.map(renderTab)}</View>
          <View style={styles.fabSlot} />
          <View style={styles.sideGroup}>{RIGHT_ROUTES.map(renderTab)}</View>
        </View>

        {centerRoute && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={isCenterFocused ? { selected: true } : {}}
            accessibilityLabel="Scanner de présence"
            onPress={() => {
              const event = navigation.emit({
                type: "tabPress",
                target: centerRoute.key,
                canPreventDefault: true,
              });
              if (!isCenterFocused && !event.defaultPrevented) navigation.navigate(CENTER_ROUTE);
            }}
            style={[styles.fab, isCenterFocused && styles.fabActive]}
          >
            <QrCode size={26} color={colors.white} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: "100%" },
  outer: {
    width: "100%",
    backgroundColor: colors.surface,
    position: "relative",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
    borderBottomWidth: 0,
  },
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingTop: 10,
    paddingHorizontal: 6,
  },
  sideGroup: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  fabSlot: { width: FAB_SIZE + 16 },
  tabBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 4, gap: 3, minHeight: 44 },
  tabLabel: { fontSize: 11 },
  fab: {
    position: "absolute",
    top: -18,
    alignSelf: "center",
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.white,
    ...Platform.select({
      ios: { shadowColor: colors.accent, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 10 },
      android: { elevation: 8 },
    }),
  },
  fabActive: { backgroundColor: "#0C9A6E" },
});
