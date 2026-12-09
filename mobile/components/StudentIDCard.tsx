import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Avatar } from "@/components/Avatar";
import { colors } from "@/theme/colors";
import { radius, shadowFloat } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Carte numerique eduKa, dans la couleur de marque de CIRAS.
const BARCODE = [3, 1, 2, 1, 4, 1, 2, 3, 1, 1, 2, 4, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 1, 3, 2, 1, 4];

export function StudentIDCard({
  nom,
  prenom,
  matricule,
  classe,
  photoUri,
  academicYear,
  libelleCarte = "CARTE ÉTUDIANT",
  icone = "school",
  onEditPhoto,
}: {
  nom: string;
  prenom: string;
  matricule: string;
  classe?: string | null;
  photoUri?: string | null;
  academicYear: string;
  /** Surtitre de la carte ; « CARTE ÉTUDIANT » par défaut. */
  libelleCarte?: string;
  icone?: "school" | "easel";
  onEditPhoto?: (e: GestureResponderEvent) => void;
}) {
  return (
    <View style={[styles.shadow, shadowFloat]}>
      <View style={[styles.card, { backgroundColor: colors.primary }]}>
        <View style={styles.topRow}>
          <Text style={styles.eyebrow}>
            {libelleCarte} · {academicYear}
          </Text>
          <Ionicons name={icone} size={20} color="rgba(255,255,255,0.9)" />
        </View>

        <View style={styles.identity}>
          <Pressable onPress={onEditPhoto} disabled={!onEditPhoto} accessibilityLabel="Changer la photo">
            <Avatar name={`${prenom} ${nom}`} uri={photoUri} size={64} />
            {onEditPhoto && (
              <View style={styles.editBadge}>
                <Ionicons name="camera" size={12} color={colors.primary} />
              </View>
            )}
          </Pressable>
          <View style={styles.identityText}>
            <Text style={styles.name}>
              {prenom} {nom}
            </Text>
            <Text style={styles.className}>{classe ?? "-"}</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.matricule} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
            {matricule}
          </Text>
          <View style={styles.barcode}>
            {BARCODE.map((w, i) => (
              <View key={i} style={[styles.bar, { width: w }]} />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: radius.xl, backgroundColor: colors.primary },
  card: { borderRadius: radius.xl, padding: 20, gap: 18, overflow: "hidden" },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5, letterSpacing: 1.2, color: "rgba(255,255,255,0.9)" },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  editBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primarySoftStrong,
  },
  identityText: { flex: 1 },
  name: { fontFamily: fontFamily.bodyBold, fontSize: 21, color: colors.white, letterSpacing: -0.2 },
  className: { fontFamily: fontFamily.bodyMedium, fontSize: 14, color: "rgba(255,255,255,0.88)", marginTop: 2 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  matricule: { flexShrink: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 15, letterSpacing: 0.6, color: colors.white },
  barcode: { flexDirection: "row", alignItems: "center", gap: 2, height: 24 },
  bar: { height: "100%", backgroundColor: "rgba(255,255,255,0.6)", borderRadius: 1 },
});
