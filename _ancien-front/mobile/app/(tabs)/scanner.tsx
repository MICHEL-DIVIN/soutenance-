import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions, BarcodeScanningResult } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";
import { useSession } from "@/lib/session";
import { buildSessionQrPayload, ScanOutcome, ScanRefusal, useAttendance } from "@/lib/attendance";
import { upcomingOccurrences, useNow } from "@/lib/history";
import { isoDate } from "@/lib/academic";
import { slotLabel } from "@/data/timetable";
import { IoniconName, subjectByCode } from "@/data/subjects";
import { colors, tints } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Scanner plein écran, façon appli de scan dédiée : caméra bord à bord,
// zone hors cadre assombrie, cadre à coins arrondis avec ligne de scan
// animée, commandes flottantes (fermer, lampe), séance à valider dans une
// carte en bas. La barre d'onglets est masquée sur cet écran (cf. TabBar).
const REASON: Record<ScanRefusal, { title: string; text: string; icon: IoniconName }> = {
  format: { title: "QR non reconnu", text: "Ce QR code n'est pas un QR de présence eduKa.", icon: "qr-code-outline" },
  inconnue: { title: "Séance introuvable", text: "Cette séance n'existe pas ou plus.", icon: "help-circle-outline" },
  "autre-classe": { title: "Autre classe", text: "Ce QR correspond à une séance d'une autre classe.", icon: "people-outline" },
  "pas-aujourdhui": { title: "Pas aujourd'hui", text: "Cette séance n'a pas lieu aujourd'hui.", icon: "calendar-outline" },
  terminee: { title: "Séance terminée", text: "Il est trop tard pour valider cette séance.", icon: "time-outline" },
  "deja-validee": { title: "Déjà validée", text: "Votre présence est déjà enregistrée pour cette séance.", icon: "checkmark-done-outline" },
};

export default function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { student } = useSession();
  const { validate, records } = useAttendance(student?.matricule ?? null);
  const now = useNow();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [torch, setTorch] = useState(false);
  const [result, setResult] = useState<ScanOutcome | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const locked = useRef(false);
  // Dernier QR lu : tant qu'il reste devant l'objectif après fermeture du
  // résultat, on ne le relit pas (sinon "Déjà validée" s'affiche aussitôt).
  const lastScan = useRef<{ data: string; at: number } | null>(null);
  const RESCAN_COOLDOWN_MS = 4000;

  // Caméra coupée quand on quitte l'onglet (batterie, voyant caméra), et
  // résultat effacé : la feuille ne doit pas rester par-dessus l'accueil.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setTorch(false);
        setResult(null);
        setDemoOpen(false);
        locked.current = false;
      };
    }, [])
  );

  const handleScan = useCallback(
    (event: BarcodeScanningResult) => {
      if (locked.current || !student) return;
      const last = lastScan.current;
      if (last && last.data === event.data && Date.now() - last.at < RESCAN_COOLDOWN_MS) return;
      locked.current = true;
      lastScan.current = { data: event.data, at: Date.now() };
      setTorch(false);
      setResult(validate(event.data, student.className));
    },
    [student, validate]
  );

  const reset = () => {
    // Le délai repart de la fermeture : le même QR encore visible est ignoré.
    if (lastScan.current) lastScan.current = { ...lastScan.current, at: Date.now() };
    setResult(null);
    locked.current = false;
  };

  // Après une présence enregistrée, "Fermer" quitte le scanner : il n'y a
  // plus rien à scanner pour cette séance.
  const closeAfterSuccess = () => {
    setResult(null);
    locked.current = false;
    close();
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/accueil"));

  const todayIso = isoDate(now);
  const todayLeft = upcomingOccurrences(student, now, 6).filter((o) => isoDate(o.date) === todayIso);
  const ongoing = todayLeft.find((o) => o.start <= now);
  const target = ongoing ?? todayLeft[0] ?? null;
  const targetScanned = target ? records.some((r) => r.sessionId === target.session.id && r.date === todayIso) : false;

  const frame = Math.min(width * 0.68, 280);
  const frameTop = Math.max(insets.top + 120, height * 0.22);
  const granted = !!permission?.granted;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {granted && focused && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          active={focused && !result}
          enableTorch={torch}
          onBarcodeScanned={result ? undefined : handleScan}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        />
      )}

      {granted ? (
        <>
          {/* Voile sombre autour du cadre */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <View style={[styles.shade, { height: frameTop }]} />
            <View style={{ flexDirection: "row", height: frame }}>
              <View style={[styles.shade, { flex: 1 }]} />
              <View style={{ width: frame }} />
              <View style={[styles.shade, { flex: 1 }]} />
            </View>
            <View style={[styles.shade, { flex: 1 }]} />
          </View>

          <View pointerEvents="none" style={[styles.frame, { top: frameTop, width: frame, height: frame, left: (width - frame) / 2 }]}>
            <View style={[styles.corner, styles.cTL]} />
            <View style={[styles.corner, styles.cTR]} />
            <View style={[styles.corner, styles.cBR]} />
            <View style={[styles.corner, styles.cBL]} />
            {!result && <ScanLine size={frame} />}
          </View>

          <Text style={[styles.hint, { top: frameTop + frame + 22 }]}>Placez le QR code de la salle dans le cadre</Text>
        </>
      ) : (
        <PermissionState
          loading={!permission}
          canAsk={permission?.canAskAgain !== false}
          onRequest={requestPermission}
          top={insets.top}
        />
      )}

      {/* Barre du haut */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <GlassButton icon="close" label="Fermer" onPress={close} />
        <View style={styles.topTitleWrap}>
          <Text style={styles.topTitle}>Scanner QR</Text>
          <Text style={styles.topSub}>Présence en salle</Text>
        </View>
        {granted ? (
          <GlassButton
            icon={torch ? "flashlight" : "flashlight-outline"}
            label={torch ? "Éteindre la lampe" : "Allumer la lampe"}
            active={torch}
            onPress={() => setTorch((t) => !t)}
          />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {/* Carte séance + actions */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.sessionCard}>
          {target ? (
            <>
              <View style={[styles.sessionIcon, { backgroundColor: tints[target.subject.tint].bg }]}>
                <Ionicons name={target.subject.icon} size={24} color={tints[target.subject.tint].fg} />
              </View>
              <View style={styles.sessionBody}>
                <View style={styles.sessionKickerRow}>
                  {ongoing && <View style={styles.liveDot} />}
                  <Text style={styles.sessionKicker}>
                    {ongoing ? "En cours" : "Prochaine"} · {slotLabel(target.session.slot)}
                  </Text>
                </View>
                <Text style={styles.sessionTitle} numberOfLines={1}>
                  {target.session.title}
                </Text>
                <Text style={styles.sessionMeta} numberOfLines={1}>
                  {target.session.room} - {target.session.teacher}
                </Text>
              </View>
              <View style={[styles.statusChip, targetScanned ? styles.statusDone : styles.statusTodo]}>
                <Ionicons
                  name={targetScanned ? "checkmark-circle" : "ellipse-outline"}
                  size={14}
                  color={targetScanned ? colors.successInk : colors.primary}
                />
                <Text style={[styles.statusText, { color: targetScanned ? colors.successInk : colors.primary }]}>
                  {targetScanned ? "Validée" : "À valider"}
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={[styles.sessionIcon, { backgroundColor: colors.surfaceMuted }]}>
                <Ionicons name="moon-outline" size={24} color={colors.inkMuted} />
              </View>
              <View style={styles.sessionBody}>
                <Text style={styles.sessionTitle}>Plus de séance aujourd&apos;hui</Text>
                <Text style={styles.sessionMeta}>Aucune présence à valider pour le moment.</Text>
              </View>
            </>
          )}
        </View>

        <View style={styles.actions}>
          <ActionButton
            icon="qr-code-outline"
            label="QR de démo"
            disabled={!target || targetScanned}
            onPress={() => setDemoOpen(true)}
          />
          <ActionButton icon="list-outline" label="Mes présences" onPress={() => router.push("/(tabs)/presences")} />
        </View>
      </View>

      <ResultSheet result={result} onRetry={reset} onClose={result?.ok ? closeAfterSuccess : reset} />

      <Modal visible={demoOpen} transparent animationType="fade" onRequestClose={() => setDemoOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setDemoOpen(false)}>
          <Pressable style={styles.demoSheet} onPress={() => {}}>
            <Text style={styles.demoTitle}>QR de démonstration</Text>
            <Text style={styles.demoText}>
              En salle, ce code est affiché par l&apos;enseignant. Scannez-le depuis un autre appareil pour tester.
            </Text>
            {target && (
              <View style={styles.demoQr}>
                <QRCode value={buildSessionQrPayload(target.session.id)} size={190} color={colors.ink} />
              </View>
            )}
            {target && <Text style={styles.demoSession}>{target.session.title}</Text>}
            <Pressable style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]} onPress={() => setDemoOpen(false)}>
              <Text style={styles.primaryBtnText}>Fermer</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function ScanLine({ size }: { size: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(progress, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [18, size - 22] });
  return (
    <Animated.View style={[styles.scanLineWrap, { transform: [{ translateY }] }]}>
      <LinearGradient
        colors={["rgba(96,165,250,0)", "rgba(96,165,250,0.95)", "rgba(96,165,250,0)"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.scanLine}
      />
    </Animated.View>
  );
}

function GlassButton({
  icon,
  label,
  onPress,
  active,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.glassBtn, active && styles.glassBtnActive, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={active ? colors.ink : colors.white} />
    </Pressable>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.actionBtn, disabled && { opacity: 0.4 }, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={colors.white} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function PermissionState({
  loading,
  canAsk,
  onRequest,
  top,
}: {
  loading: boolean;
  canAsk: boolean;
  onRequest: () => void;
  top: number;
}) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.permission, { paddingTop: top + 110 }]}>
      {!loading && (
        <>
          <View style={styles.permHalo}>
            <View style={styles.permHaloInner}>
              <Ionicons name="scan-outline" size={56} color={colors.white} />
            </View>
          </View>
          <Text style={styles.permTitle}>Autorisez la caméra</Text>
          <Text style={styles.permText}>
            eduKa utilise la caméra uniquement pour lire le QR code affiché en salle et valider votre présence.
          </Text>
          <Pressable
            onPress={onRequest}
            disabled={!canAsk}
            style={({ pressed }) => [styles.primaryBtn, styles.permBtn, !canAsk && { opacity: 0.5 }, pressed && styles.pressed]}
          >
            <Ionicons name="camera" size={19} color={colors.white} />
            <Text style={styles.primaryBtnText}>Autoriser la caméra</Text>
          </Pressable>
          {!canAsk && <Text style={styles.permNote}>Accès refusé : activez la caméra dans les réglages du téléphone.</Text>}
        </>
      )}
    </View>
  );
}

function ResultSheet({ result, onRetry, onClose }: { result: ScanOutcome | null; onRetry: () => void; onClose: () => void }) {
  if (!result) return null;
  const ok = result.ok;
  const reason = !result.ok ? REASON[result.reason] : null;
  const tint = result.ok ? tints[subjectByCode(result.session.subject).tint] : null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdropEnd}>
        <View style={styles.resultSheet}>
          <View style={styles.grabber} />
          <View style={[styles.resultRing, { backgroundColor: ok ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)" }]}>
            <View style={[styles.resultCircle, { backgroundColor: ok ? colors.success : colors.danger }]}>
              <Ionicons name={ok ? "checkmark" : reason!.icon} size={40} color={colors.white} />
            </View>
          </View>
          <Text style={styles.resultTitle}>{ok ? "Présence enregistrée" : reason!.title}</Text>
          <Text style={styles.resultText}>
            {ok ? "Votre scan a bien été pris en compte sur cet appareil." : reason!.text}
          </Text>

          {result.ok && (
            <View style={styles.resultCard}>
              <ResultRow icon="book-outline" label="Séance" value={result.session.title} tint={tint!.fg} />
              <ResultRow icon="time-outline" label="Créneau" value={slotLabel(result.session.slot)} tint={tint!.fg} />
              <ResultRow icon="location-outline" label="Salle" value={`${result.session.room} - ${result.session.teacher}`} tint={tint!.fg} />
              <View style={styles.resultChips}>
                <View style={[styles.chip, { backgroundColor: colors.successSoft }]}>
                  <Text style={[styles.chipText, { color: colors.successInk }]}>Présent</Text>
                </View>
                <View style={[styles.chip, { backgroundColor: colors.warningSoft }]}>
                  <Ionicons name="sync" size={12} color={colors.warningInk} />
                  <Text style={[styles.chipText, { color: colors.warningInk }]}>En attente de sync</Text>
                </View>
              </View>
            </View>
          )}

          <View style={styles.resultActions}>
            {ok ? (
              <>
                <Pressable style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]} onPress={onClose}>
                  <Text style={styles.secondaryBtnText}>Fermer</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.primaryBtn, { flex: 1 }, pressed && styles.pressed]}
                  onPress={() => {
                    onClose();
                    router.push("/(tabs)/presences");
                  }}
                >
                  <Text style={styles.primaryBtnText}>Mes présences</Text>
                </Pressable>
              </>
            ) : (
              <Pressable style={({ pressed }) => [styles.primaryBtn, { flex: 1 }, pressed && styles.pressed]} onPress={onRetry}>
                <Ionicons name="scan-outline" size={18} color={colors.white} />
                <Text style={styles.primaryBtnText}>Scanner à nouveau</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ResultRow({ icon, label, value, tint }: { icon: IoniconName; label: string; value: string; tint: string }) {
  return (
    <View style={styles.resultRow}>
      <Ionicons name={icon} size={17} color={tint} />
      <Text style={styles.resultRowLabel}>{label}</Text>
      <Text style={styles.resultRowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const CORNER = 38;
const GLASS = "rgba(15,23,42,0.45)";

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#05070D" },
  shade: { backgroundColor: "rgba(5,7,13,0.62)" },
  frame: { position: "absolute", borderRadius: 26 },
  corner: { position: "absolute", width: CORNER, height: CORNER, borderColor: colors.white },
  cTL: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 26 },
  cTR: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 26 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 26 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 26 },
  scanLineWrap: { position: "absolute", left: 16, right: 16, top: 0 },
  scanLine: { height: 3, borderRadius: 2 },
  hint: {
    position: "absolute",
    alignSelf: "center",
    fontFamily: fontFamily.bodyMedium,
    fontSize: 14,
    color: "rgba(255,255,255,0.9)",
    backgroundColor: GLASS,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    overflow: "hidden",
  },

  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  topTitleWrap: { flex: 1, alignItems: "center" },
  topTitle: { fontFamily: fontFamily.bodyBold, fontSize: 17, color: colors.white },
  topSub: { fontFamily: fontFamily.body, fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 1 },
  glassBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: GLASS,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  glassBtnActive: { backgroundColor: colors.white },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },

  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, gap: 12 },
  sessionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
  },
  sessionIcon: { width: 50, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sessionBody: { flex: 1, minWidth: 0 },
  sessionKickerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  sessionKicker: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.primary },
  sessionTitle: { fontFamily: fontFamily.bodyBold, fontSize: 15.5, color: colors.ink, marginTop: 2 },
  sessionMeta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 1 },
  statusChip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  statusTodo: { backgroundColor: colors.primarySoft },
  statusDone: { backgroundColor: colors.successSoft },
  statusText: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5 },
  actions: { flexDirection: "row", gap: 10 },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: GLASS,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  actionText: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.white },

  permission: { alignItems: "center", paddingHorizontal: 32, backgroundColor: "#0B1220" },
  permHalo: {
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(37,99,235,0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 28,
  },
  permHaloInner: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  permTitle: { fontFamily: fontFamily.bodyBold, fontSize: 24, color: colors.white, textAlign: "center" },
  permText: {
    fontFamily: fontFamily.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: "rgba(255,255,255,0.72)",
    textAlign: "center",
    marginTop: 10,
  },
  permBtn: { marginTop: 26, alignSelf: "stretch" },
  permNote: { fontFamily: fontFamily.body, fontSize: 12.5, color: "#FCA5A5", textAlign: "center", marginTop: 12 },

  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.white },
  secondaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  secondaryBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(5,7,13,0.7)", justifyContent: "center", padding: 24 },
  modalBackdropEnd: { flex: 1, backgroundColor: "rgba(5,7,13,0.55)", justifyContent: "flex-end" },
  demoSheet: { backgroundColor: colors.white, borderRadius: 24, padding: 22, alignItems: "center" },
  demoTitle: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink },
  demoText: { fontFamily: fontFamily.body, fontSize: 13.5, lineHeight: 20, color: colors.inkSecondary, textAlign: "center", marginTop: 6 },
  demoQr: { padding: 16, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, marginTop: 18 },
  demoSession: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.ink, marginTop: 12, marginBottom: 18 },

  resultSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 34,
    alignItems: "center",
  },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 18 },
  resultRing: { width: 108, height: 108, borderRadius: 54, alignItems: "center", justifyContent: "center" },
  resultCircle: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center" },
  resultTitle: { fontFamily: fontFamily.bodyBold, fontSize: 22, color: colors.ink, marginTop: 16 },
  resultText: { fontFamily: fontFamily.body, fontSize: 14, lineHeight: 20, color: colors.inkSecondary, textAlign: "center", marginTop: 6 },
  resultCard: { alignSelf: "stretch", backgroundColor: colors.surfaceMuted, borderRadius: 18, padding: 14, marginTop: 18, gap: 10 },
  resultRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultRowLabel: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, width: 62 },
  resultRowValue: { flex: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.ink, textAlign: "right" },
  resultChips: { flexDirection: "row", gap: 8, marginTop: 2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12 },
  resultActions: { flexDirection: "row", gap: 10, alignSelf: "stretch", marginTop: 20 },
});
