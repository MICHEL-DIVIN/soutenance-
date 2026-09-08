import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions, BarcodeScanningResult } from "expo-camera";
import QRCode from "react-native-qrcode-svg";
import { Camera, CheckCircle2, ChevronDown, ChevronUp, XCircle } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { buildSessionQrPayload, useAttendance, ScanOutcome } from "@/lib/attendance";
import { classBase } from "@/data/students";
import { dayLabels, slotLabels, timetableSessions } from "@/data/timetable";
import { Button } from "@/components/Button";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const REASON_MESSAGE: Record<Exclude<ScanOutcome, { ok: true }>["reason"], string> = {
  format: "Ce QR n'est pas un QR de présence eduKa.",
  inconnue: "Cette séance n'existe pas ou plus.",
  "autre-classe": "Ce QR correspond à une séance d'une autre classe.",
  "deja-validee": "Présence déjà validée pour cette séance.",
};

export default function ScannerScreen() {
  const { student } = useSession();
  const { validate } = useAttendance(student?.matricule ?? null);
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<ScanOutcome | null>(null);
  const [locked, setLocked] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const mySessions = useMemo(() => {
    if (!student) return [];
    const base = classBase(student.className);
    return timetableSessions
      .filter((s) => s.classe.split("+").map((c) => c.trim()).includes(base))
      .sort((a, b) => a.day - b.day || a.slot - b.slot);
  }, [student]);
  const demoSession = mySessions[0] ?? null;

  const handleScan = useCallback(
    (event: BarcodeScanningResult) => {
      if (locked || !student) return;
      setLocked(true);
      const outcome = validate(event.data, student.className);
      setResult(outcome);
    },
    [locked, student, validate]
  );

  const reset = () => {
    setResult(null);
    setLocked(false);
  };

  if (!student) return null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <Text style={styles.header}>Scanner de présence</Text>
        <Text style={styles.subheader}>
          Scannez le QR affiché en salle pour valider votre présence.
        </Text>

        <View style={styles.cameraFrame}>
          {!permission ? (
            <View style={styles.permissionState} />
          ) : !permission.granted ? (
            <View style={styles.permissionState}>
              <Camera size={28} color={colors.inkMuted} />
              <Text style={styles.permissionText}>
                L&apos;accès à la caméra est nécessaire pour scanner un QR.
              </Text>
              <Button label="Autoriser la caméra" onPress={requestPermission} style={styles.inlineButton} />
            </View>
          ) : result ? (
            <View
              style={[
                styles.resultState,
                { backgroundColor: result.ok ? colors.successSoft : colors.dangerSoft },
              ]}
            >
              {result.ok ? (
                <>
                  <CheckCircle2 size={40} color={colors.success} />
                  <Text style={[styles.resultTitle, { color: colors.success }]}>
                    Présence validée
                  </Text>
                  <Text style={styles.resultDetail}>
                    {result.session.title} · {slotLabels[result.session.slot]}
                  </Text>
                  <Text style={styles.resultDetail}>
                    {result.session.teacher} · {result.session.room}
                  </Text>
                </>
              ) : (
                <>
                  <XCircle size={40} color={colors.danger} />
                  <Text style={[styles.resultTitle, { color: colors.danger }]}>
                    Présence non validée
                  </Text>
                  <Text style={styles.resultDetail}>{REASON_MESSAGE[result.reason]}</Text>
                </>
              )}
              <Button label="Scanner un autre QR" onPress={reset} style={styles.inlineButton} />
            </View>
          ) : (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                onBarcodeScanned={handleScan}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              />
              <View style={styles.scanBox} pointerEvents="none" />
            </>
          )}
        </View>

        {demoSession && (
          <View style={[styles.demoCard, shadowCard]}>
            <Pressable
              style={({ pressed }) => [styles.demoToggle, pressed && styles.pressed]}
              onPress={() => setShowDemo((v) => !v)}
            >
              <Text style={styles.demoToggleText}>
                Exemple de QR à scanner ({dayLabels[demoSession.day]}, {demoSession.title})
              </Text>
              {showDemo ? (
                <ChevronUp size={16} color={colors.inkMuted} />
              ) : (
                <ChevronDown size={16} color={colors.inkMuted} />
              )}
            </Pressable>
            {showDemo && (
              <View style={styles.demoQrWrap}>
                <QRCode value={buildSessionQrPayload(demoSession.id)} size={140} />
                <Text style={styles.demoHint}>
                  En salle, ce QR serait affiché par l&apos;enseignant — pointez la caméra vers
                  cet écran pour tester le flux.
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { flex: 1, padding: 20 },
  header: { fontFamily: fontFamily.displaySemiBold, fontSize: fontSize.xl, color: colors.ink },
  subheader: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: 2,
    marginBottom: 20,
  },
  cameraFrame: {
    aspectRatio: 3 / 4,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: colors.ink,
    justifyContent: "center",
    alignItems: "center",
  },
  scanBox: {
    position: "absolute",
    width: "62%",
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: colors.accent,
    borderRadius: 20,
  },
  permissionState: { alignItems: "center", gap: 12, padding: 24 },
  permissionText: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.surface,
    textAlign: "center",
  },
  resultState: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 24,
  },
  resultTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.lg, marginTop: 4 },
  resultDetail: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.ink,
    textAlign: "center",
  },
  inlineButton: { marginTop: 16, width: 220 },
  demoCard: {
    marginTop: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  demoToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  pressed: { backgroundColor: colors.paper },
  demoToggleText: {
    flex: 1,
    fontFamily: fontFamily.bodyMedium,
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    marginRight: 8,
  },
  demoQrWrap: {
    alignItems: "center",
    paddingBottom: 20,
    paddingHorizontal: 20,
    gap: 10,
  },
  demoHint: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.xs,
    color: colors.inkMuted,
    textAlign: "center",
  },
});
