import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions, BarcodeScanningResult } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { api, ErreurApi, messageErreur, useApi } from "@/lib/api";
import { dateISO } from "@/lib/dates";
import { ajouterScanEnAttente, genererIdLocal, useFilePointage } from "@/lib/filePointage";
import type { IoniconName } from "@/lib/icons";
import { localisationAutorisee, marquerPositionRequise, obtenirPosition, obtenirPositionOpportuniste, PositionIndisponible, positionDejaRequise, positionPreCapturee } from "@/lib/position";
import { enLigne, useEnLigne } from "@/lib/reseau";
import { identifiantAppareil } from "@/lib/session";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

type Resultat = { ok: true; seance: SeanceVue; heure: string; deja: boolean } | { ok: false; code: string; message: string } | { ok: "attente" };

/** Met le scan en file locale (CU10 hors ligne) plutôt que d'échouer : la position est capturée au mieux
 * (fraîche si possible, sinon la dernière connue), le tout étant de toute façon revalidé au retour du réseau. */
async function mettreEnFileHorsLigne(contenu: string): Promise<void> {
  let position: Awaited<ReturnType<typeof obtenirPosition>> | null;
  try {
    position = await obtenirPosition();
  } catch {
    position = positionPreCapturee();
  }
  await ajouterScanEnAttente({
    idLocal: genererIdLocal(),
    contenu,
    lat: position?.latitude,
    lng: position?.longitude,
    precision: position?.precision ?? undefined,
    identifiantAppareil: await identifiantAppareil(),
    horodatageScan: new Date().toISOString(),
  });
}

// Codes renvoyés par l'API (CU10 et ses scénarios alternatifs).
const REFUS: Record<string, { titre: string; icone: IoniconName }> = {
  QR_INVALIDE: { titre: "QR non reconnu", icone: "qr-code-outline" },
  QR_EXPIRE: { titre: "QR expiré", icone: "time-outline" },
  SEANCE_NON_EN_COURS: { titre: "Séance non ouverte", icone: "lock-closed-outline" },
  AUTRE_CLASSE: { titre: "Autre classe", icone: "people-outline" },
  HORS_PERIMETRE: { titre: "Hors de l'établissement", icone: "location-outline" },
  POSITION_REQUISE: { titre: "Localisation nécessaire", icone: "navigate-outline" },
  POSITION_INDISPONIBLE: { titre: "Localisation nécessaire", icone: "navigate-outline" },
  APPAREIL_NON_RECONNU: { titre: "Appareil non reconnu", icone: "phone-portrait-outline" },
  RESEAU: { titre: "Connexion impossible", icone: "cloud-offline-outline" },
};

/** CU10 - Se signaler présent en scannant le QR dynamique affiché sur la tablette de la salle. */
export default function ScannerScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [torch, setTorch] = useState(false);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const verrou = useRef(false);
  const aujourdhui = dateISO();
  const { donnees: seances } = useApi<SeanceVue[]>(`seances?du=${aujourdhui}&au=${aujourdhui}`, 15_000);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void obtenirPositionOpportuniste(); // pré-capture : réutilisée par le scan (aucune attente) et par le hors-ligne ; silencieuse, jamais bloquante
      return () => {
        setFocused(false);
        setTorch(false);
        setResultat(null);
        verrou.current = false;
      };
    }, [])
  );

  const scanner = useCallback(async (event: BarcodeScanningResult) => {
    if (verrou.current) return;
    verrou.current = true;
    setTorch(false);
    setEnvoi(true);
    try {
      if (!enLigne()) {
        await mettreEnFileHorsLigne(event.data);
        setResultat({ ok: "attente" });
        return;
      }
      const envoyer = async (position?: Awaited<ReturnType<typeof obtenirPosition>>) =>
        api<{ deja: boolean; seance: SeanceVue; heureValidation: string }>("pointage/scan", {
          methode: "POST",
          corps: {
            contenu: event.data,
            identifiantAppareil: await identifiantAppareil(),
            ...(position && { lat: position.latitude, lng: position.longitude, precision: position.precision ?? undefined }),
          },
        });
      let r;
      try {
        // Localisation déjà autorisée (ou déjà réclamée) : la position part avec le premier envoi, sans attendre
        // que le serveur la réclame - un aller-retour réseau de moins. Elle est presque toujours déjà captée depuis
        // l'ouverture du scanner, donc disponible sans attente.
        const avecPosition = positionDejaRequise() || (await localisationAutorisee());
        r = await envoyer(avecPosition ? await obtenirPosition() : undefined);
      } catch (e) {
        if (e instanceof ErreurApi && e.code === "POSITION_REQUISE") {
          // Le campus est configuré côté serveur : on obtient la position (autorisation au besoin) et on renvoie le même QR.
          marquerPositionRequise();
          r = await envoyer(await obtenirPosition());
        } else if (e instanceof ErreurApi && e.code === "RESEAU") {
          // Le réseau est tombé entre la vérification proactive et l'envoi : on bascule sur la file hors
          // ligne plutôt que d'échouer sèchement (CU10 hors ligne).
          await mettreEnFileHorsLigne(event.data);
          setResultat({ ok: "attente" });
          return;
        } else {
          throw e;
        }
      }
      setResultat({ ok: true, seance: r.seance, heure: r.heureValidation, deja: r.deja });
    } catch (e) {
      const code = e instanceof PositionIndisponible ? "POSITION_INDISPONIBLE" : e instanceof ErreurApi ? e.code ?? "" : "";
      setResultat({ ok: false, code, message: messageErreur(e) });
    } finally {
      setEnvoi(false);
    }
  }, []);

  const recommencer = () => {
    setResultat(null);
    verrou.current = false;
  };
  const fermer = () => (router.canGoBack() ? router.back() : router.replace("/(etudiant)/accueil"));

  const horsLigne = !useEnLigne();
  const fileAttente = useFilePointage();

  const enCours = seances?.find((s) => s.statut === "en_cours");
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
          active={focused && !resultat}
          enableTorch={torch}
          onBarcodeScanned={resultat || envoi ? undefined : scanner}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        />
      )}

      {granted ? (
        <>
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
            {!resultat && <LigneScan taille={frame} />}
          </View>
          <Text style={[styles.hint, { top: frameTop + frame + 22 }]}>
            {envoi ? "Vérification en cours…" : horsLigne ? "Hors ligne : le scan sera enregistré puis envoyé au retour du réseau" : "Placez le QR de la tablette dans le cadre"}
          </Text>
        </>
      ) : (
        <EtatPermission chargement={!permission} peutDemander={permission?.canAskAgain !== false} onDemander={requestPermission} haut={insets.top} />
      )}

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <BoutonVerre icone="close" libelle="Fermer" onPress={fermer} />
        <View style={styles.topTitleWrap}>
          <Text style={styles.topTitle}>Scanner QR</Text>
          <Text style={styles.topSub}>Présence en salle</Text>
        </View>
        {granted ? (
          <BoutonVerre icone={torch ? "flashlight" : "flashlight-outline"} libelle="Lampe" actif={torch} onPress={() => setTorch((t) => !t)} />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        {fileAttente.length > 0 && (
          <View style={styles.filePill}>
            <Ionicons name="cloud-upload-outline" size={15} color={colors.white} />
            <Text style={styles.filePillTexte}>
              {fileAttente.length} scan{fileAttente.length > 1 ? "s" : ""} en attente d&apos;envoi
            </Text>
          </View>
        )}
        <View style={styles.sessionCard}>
          <View style={[styles.sessionIcon, { backgroundColor: enCours ? colors.primarySoft : colors.surfaceMuted }]}>
            <Ionicons name={enCours ? "radio-outline" : "moon-outline"} size={24} color={enCours ? colors.primary : colors.inkMuted} />
          </View>
          <View style={styles.sessionBody}>
            {enCours ? (
              <>
                <View style={styles.kickerRow}>
                  <View style={styles.liveDot} />
                  <Text style={styles.kicker}>
                    En cours · {enCours.heureDebut}–{enCours.heureFin}
                  </Text>
                </View>
                <Text style={styles.sessionTitle} numberOfLines={1}>
                  {enCours.ue.nom}
                </Text>
                <Text style={styles.sessionMeta} numberOfLines={1}>
                  {enCours.salle?.nom ?? "Salle à définir"} - {enCours.enseignant.nom}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.sessionTitle}>Aucune séance ouverte</Text>
                <Text style={styles.sessionMeta}>L&apos;enseignant doit démarrer la séance pour afficher le QR.</Text>
              </>
            )}
          </View>
        </View>
        <Pressable onPress={() => router.push("/(etudiant)/presences")} style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}>
          <Ionicons name="list-outline" size={18} color={colors.white} />
          <Text style={styles.actionText}>Mes présences</Text>
        </Pressable>
      </View>

      <FeuilleResultat resultat={resultat} onRecommencer={recommencer} onFermer={resultat?.ok ? fermer : recommencer} onFermerEcran={fermer} />
    </View>
  );
}

function LigneScan({ taille }: { taille: number }) {
  const progression = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(progression, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(progression, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    boucle.start();
    return () => boucle.stop();
  }, [progression]);
  const translateY = progression.interpolate({ inputRange: [0, 1], outputRange: [18, taille - 22] });
  return (
    <Animated.View style={[styles.scanLineWrap, { transform: [{ translateY }] }]}>
      <LinearGradient colors={["rgba(96,165,250,0)", "rgba(96,165,250,0.95)", "rgba(96,165,250,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.scanLine} />
    </Animated.View>
  );
}

function BoutonVerre({ icone, libelle, onPress, actif }: { icone: IoniconName; libelle: string; onPress: () => void; actif?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={libelle} style={({ pressed }) => [styles.glassBtn, actif && styles.glassBtnActive, pressed && styles.pressed]}>
      <Ionicons name={icone} size={22} color={actif ? colors.ink : colors.white} />
    </Pressable>
  );
}

function EtatPermission({ chargement, peutDemander, onDemander, haut }: { chargement: boolean; peutDemander: boolean; onDemander: () => void; haut: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.permission, { paddingTop: haut + 110 }]}>
      {!chargement && (
        <>
          <View style={styles.permHalo}>
            <View style={styles.permHaloInner}>
              <Ionicons name="scan-outline" size={56} color={colors.white} />
            </View>
          </View>
          <Text style={styles.permTitle}>Autorisez la caméra</Text>
          <Text style={styles.permText}>La caméra sert uniquement à lire le QR affiché en salle pour enregistrer votre présence.</Text>
          <Pressable onPress={onDemander} disabled={!peutDemander} style={({ pressed }) => [styles.primaryBtn, styles.permBtn, !peutDemander && { opacity: 0.5 }, pressed && styles.pressed]}>
            <Ionicons name="camera" size={19} color={colors.white} />
            <Text style={styles.primaryBtnText}>Autoriser la caméra</Text>
          </Pressable>
          {!peutDemander && <Text style={styles.permNote}>Accès refusé : activez la caméra dans les réglages du téléphone.</Text>}
        </>
      )}
    </View>
  );
}

function FeuilleResultat({
  resultat,
  onRecommencer,
  onFermer,
  onFermerEcran,
}: {
  resultat: Resultat | null;
  onRecommencer: () => void;
  onFermer: () => void;
  onFermerEcran: () => void;
}) {
  if (!resultat) return null;
  const succes = resultat.ok === true;
  const attente = resultat.ok === "attente";
  const refus = resultat.ok === false ? REFUS[resultat.code] ?? { titre: "Scan refusé", icone: "alert-circle-outline" as IoniconName } : null;
  const icone: IoniconName = succes ? "checkmark" : attente ? "cloud-upload-outline" : refus!.icone;
  const teinte = succes ? colors.success : attente ? colors.primary : colors.danger;
  const fondTeinte = succes ? "rgba(16,185,129,0.12)" : attente ? "rgba(37,99,235,0.12)" : "rgba(239,68,68,0.12)";
  const titre = succes ? (resultat.deja ? "Déjà enregistrée" : "Présence enregistrée") : attente ? "En attente de réseau" : refus!.titre;
  const texte = succes
    ? `Validée à ${resultat.heure} par scan (mode automatique).`
    : attente
      ? "Scan enregistré localement : il sera envoyé automatiquement dès le retour du réseau."
      : resultat.message;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onFermer}>
      <Pressable style={styles.modalBackdropEnd} onPress={onFermer}>
        <Pressable style={styles.resultSheet} onPress={() => {}}>
          <View style={styles.grabber} />
          <View style={[styles.resultRing, { backgroundColor: fondTeinte }]}>
            <View style={[styles.resultCircle, { backgroundColor: teinte }]}>
              <Ionicons name={icone} size={40} color={colors.white} />
            </View>
          </View>
          <Text style={styles.resultTitle}>{titre}</Text>
          <Text style={styles.resultText}>{texte}</Text>
          {succes && (
            <View style={styles.resultCard}>
              <LigneResultat icone="book-outline" libelle="Cours" valeur={resultat.seance.ue.nom} />
              <LigneResultat icone="time-outline" libelle="Créneau" valeur={`${resultat.seance.heureDebut}–${resultat.seance.heureFin}`} />
              <LigneResultat icone="location-outline" libelle="Salle" valeur={`${resultat.seance.salle?.nom ?? "Salle à définir"} - ${resultat.seance.enseignant.nom}`} />
            </View>
          )}
          <View style={styles.resultActions}>
            {succes || attente ? (
              <Pressable style={({ pressed }) => [styles.primaryBtn, { flex: 1 }, pressed && styles.pressed]} onPress={onFermer}>
                <Text style={styles.primaryBtnText}>Terminé</Text>
              </Pressable>
            ) : (
              <>
                <Pressable style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]} onPress={onFermerEcran}>
                  <Text style={styles.secondaryBtnText}>Fermer</Text>
                </Pressable>
                <Pressable style={({ pressed }) => [styles.primaryBtn, { flex: 1 }, pressed && styles.pressed]} onPress={onRecommencer}>
                  <Ionicons name="scan-outline" size={18} color={colors.white} />
                  <Text style={styles.primaryBtnText}>Scanner à nouveau</Text>
                </Pressable>
              </>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function LigneResultat({ icone, libelle, valeur }: { icone: IoniconName; libelle: string; valeur: string }) {
  return (
    <View style={styles.resultRow}>
      <Ionicons name={icone} size={17} color={colors.primary} />
      <Text style={styles.resultRowLabel}>{libelle}</Text>
      <Text style={styles.resultRowValue} numberOfLines={1}>
        {valeur}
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
  topBar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 20 },
  topTitleWrap: { flex: 1, alignItems: "center" },
  topTitle: { fontFamily: fontFamily.bodyBold, fontSize: 17, color: colors.white },
  topSub: { fontFamily: fontFamily.body, fontSize: 12, color: "rgba(255,255,255,0.7)", marginTop: 1 },
  glassBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: GLASS, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  glassBtnActive: { backgroundColor: colors.white },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, gap: 12 },
  filePill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  filePillTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.white },
  sessionCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.white, borderRadius: 20, padding: 14 },
  sessionIcon: { width: 50, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sessionBody: { flex: 1, minWidth: 0 },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  kicker: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.primary },
  sessionTitle: { fontFamily: fontFamily.bodyBold, fontSize: 15.5, color: colors.ink, marginTop: 2 },
  sessionMeta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 1 },
  actionBtn: { height: 48, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: GLASS, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  actionText: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.white },
  permission: { alignItems: "center", paddingHorizontal: 32, backgroundColor: "#0B1220" },
  permHalo: { width: 170, height: 170, borderRadius: 85, backgroundColor: "rgba(37,99,235,0.16)", alignItems: "center", justifyContent: "center", marginBottom: 28 },
  permHaloInner: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  permTitle: { fontFamily: fontFamily.bodyBold, fontSize: 24, color: colors.white, textAlign: "center" },
  permText: { fontFamily: fontFamily.body, fontSize: 14.5, lineHeight: 21, color: "rgba(255,255,255,0.72)", textAlign: "center", marginTop: 10 },
  permBtn: { marginTop: 26, alignSelf: "stretch" },
  permNote: { fontFamily: fontFamily.body, fontSize: 12.5, color: "#FCA5A5", textAlign: "center", marginTop: 12 },
  primaryBtn: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 },
  primaryBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.white },
  secondaryBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink },
  modalBackdropEnd: { flex: 1, backgroundColor: "rgba(5,7,13,0.55)", justifyContent: "flex-end" },
  resultSheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 34, alignItems: "center" },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 18 },
  resultRing: { width: 108, height: 108, borderRadius: 54, alignItems: "center", justifyContent: "center" },
  resultCircle: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center" },
  resultTitle: { fontFamily: fontFamily.bodyBold, fontSize: 22, color: colors.ink, marginTop: 16 },
  resultText: { fontFamily: fontFamily.body, fontSize: 14, lineHeight: 20, color: colors.inkSecondary, textAlign: "center", marginTop: 6 },
  resultCard: { alignSelf: "stretch", backgroundColor: colors.surfaceMuted, borderRadius: 18, padding: 14, marginTop: 18, gap: 10 },
  resultRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  resultRowLabel: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, width: 62 },
  resultRowValue: { flex: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.ink, textAlign: "right" },
  resultActions: { flexDirection: "row", gap: 10, alignSelf: "stretch", marginTop: 20 },
});
