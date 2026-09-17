import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Student } from "@/data/students";
import { Avatar } from "@/components/Avatar";
import { colors } from "@/theme/colors";
import { radius, shadowFloat } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Carte étudiant numérique, en bleu uni (même
// bleu que la carte "Séance en cours" de l'accueil).
const BARCODE = [3, 1, 2, 1, 4, 1, 2, 3, 1, 1, 2, 4, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 1, 3, 2, 1, 4];

export function StudentIDCard({
  student,
  photoUri,
  academicYear,
  onEditPhoto,
}: {
  student: Student;
  photoUri?: string | null;
  academicYear: string;
  onEditPhoto?: () => void;
}) {
  return (
    <View style={[styles.shadow, shadowFloat]}>
      <View style={[styles.card, { backgroundColor: colors.primary }]}>
        <View style={styles.topRow}>
          <Text style={styles.eyebrow}>CARTE ÉTUDIANT · {academicYear}</Text>
          <Ionicons name="school" size={20} color="rgba(255,255,255,0.9)" />
        </View>

        <View style={styles.identity}>
          <Pressable onPress={onEditPhoto} disabled={!onEditPhoto} accessibilityLabel="Changer la photo">
            <Avatar name={student.name} uri={photoUri} size={64} />
            {onEditPhoto && (
              <View style={styles.editBadge}>
                <Ionicons name="camera" size={12} color={colors.primary} />
              </View>
            )}
          </Pressable>
          <View style={styles.identityText}>
            <Text style={styles.name}>{student.name}</Text>
            <Text style={styles.className}>{student.className}</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.matricule}>{student.matricule}</Text>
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
  matricule: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, letterSpacing: 1.2, color: colors.white },
  barcode: { flexDirection: "row", alignItems: "center", gap: 2, height: 24 },
  bar: { height: "100%", backgroundColor: "rgba(255,255,255,0.6)", borderRadius: 1 },
});
