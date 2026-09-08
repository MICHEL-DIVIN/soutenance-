import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Camera, GraduationCap } from "lucide-react-native";
import { Student } from "@/data/students";
import { radius } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

// L'élément signature de l'app : une carte d'étudiant numérique, pas une
// simple tuile de couleur. Elle reprend le geste du web (identité vérifiée
// par empreinte, cf. empreintes-biometriques) sous une forme propre au
// mobile — la bande de traits façon code-barres en bas de carte, plutôt
// qu'un motif d'empreinte déjà utilisé puis écarté à l'écran de connexion.
const BARCODE_WIDTHS = [3, 1, 2, 1, 4, 1, 2, 3, 1, 1, 2, 4, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 1];

export function StudentIDCard({
  student,
  photoUri,
  onEditPhoto,
}: {
  student: Student;
  photoUri?: string | null;
  onEditPhoto?: () => void;
}) {
  const initials = student.name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <LinearGradient
      colors={["#12C48B", "#0B7A54"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.topRow}>
        <Text style={styles.eyebrow}>CARTE ÉTUDIANT</Text>
        <GraduationCap size={18} color="rgba(255,255,255,0.85)" />
      </View>

      <View style={styles.identityRow}>
        <Pressable onPress={onEditPhoto} disabled={!onEditPhoto} style={styles.avatarWrap}>
          <View style={styles.avatar}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
          </View>
          {onEditPhoto && (
            <View style={styles.editBadge}>
              <Camera size={11} color="#0B7A54" />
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
          {BARCODE_WIDTHS.map((w, i) => (
            <View key={i} style={[styles.barcodeBar, { width: w }]} />
          ))}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 18,
    gap: 16,
  },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: {
    fontFamily: fontFamily.bodyBold,
    fontSize: 11,
    letterSpacing: 1.4,
    color: "rgba(255,255,255,0.85)",
  },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatarWrap: { width: 48, height: 48 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { fontFamily: fontFamily.displaySemiBold, fontSize: fontSize.lg, color: "#FFFFFF" },
  editBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#0B7A54",
  },
  identityText: { flex: 1 },
  name: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.lg, color: "#FFFFFF" },
  className: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: "rgba(255,255,255,0.85)", marginTop: 1 },
  footer: { gap: 8 },
  matricule: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.sm,
    letterSpacing: 1,
    color: "#FFFFFF",
  },
  barcode: { flexDirection: "row", alignItems: "center", gap: 2, height: 20 },
  barcodeBar: { height: "100%", backgroundColor: "rgba(255,255,255,0.55)", borderRadius: 1 },
});
