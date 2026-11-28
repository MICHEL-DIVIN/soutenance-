import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { InfoModal } from "@/components/InfoModal";
import { GroupCard, GroupTitle, InfoRow, MenuRow, Stat } from "@/components/ProfilParts";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StudentIDCard } from "@/components/StudentIDCard";
import { api, useApi } from "@/lib/api";
import { useAvatar } from "@/lib/avatar";
import { dateISO } from "@/lib/dates";
import { debutPeriodeTousCycles } from "@/lib/lmd";
import { fermerSession, useSession } from "@/lib/session";
import { retirerPush } from "@/lib/push";
import type { FicheVue, MesUE, Notification, Referentiel, SeanceVue } from "@/lib/types";
import { LibelleVersion } from "@/components/LibelleVersion";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const HELP_TEXT =
  "Pour toute question sur votre emploi du temps, vos affectations ou l'utilisation de l'application, contactez la Direction des études. eduKa Enseignant sert à animer vos séances (appel par QR code, saisie manuelle de secours), à signer les fiches de cours et à suivre l'assiduité et la progression de vos UE : l'organisation de l'enseignement (créneaux, salles, remplacements) reste décidée par la Direction.";
const PRIVACY_TEXT =
  "eduKa Enseignant se connecte à la plateforme CIRAS de votre établissement : vos séances, les présences saisies et vos signatures sont enregistrées sur le serveur de l'établissement, pas sur ce téléphone. Vous n'accédez qu'aux séances dont vous êtes titulaire ou remplaçant désigné. Seule votre photo de profil reste locale à cet appareil.";
const ABOUT_TEXT =
  "eduKa Enseignant.\n\nApplication qui donne à chaque enseignant un accès direct à ses séances, au pointage par QR code dynamique, à la signature des fiches de cours et au suivi de l'assiduité et de la progression de ses UE.";

type ModalKey = "aide" | "confidentialite" | "apropos" | "photo" | null;

/** Profil enseignant : carte d'identité, chiffres du semestre, raccourcis vers ses espaces (CU7, CU8, CU20, CU27) et son compte (CU25, CU34). */
export default function ProfilEnseignant() {
  const { profil } = useSession();
  const { uri: photoUri, save: saveAvatar } = useAvatar(profil?.matricule ?? null);
  const [modal, setModal] = useState<ModalKey>(null);

  const { donnees: ues } = useApi<MesUE>("enseignant/ues");
  const { donnees: fiches } = useApi<FicheVue[]>("fiches?statut=toutes");
  const { donnees: notifications } = useApi<Notification[]>("notifications");
  const nonLues = (notifications ?? []).filter((n) => !n.lue).length;
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");
  // Un enseignant peut assurer des UE de licence ET de master, deux calendriers distincts — voir lib/lmd.ts.
  const debutPeriode = referentiel ? debutPeriodeTousCycles(referentiel) : undefined;
  const { donnees: effectuees } = useApi<SeanceVue[]>(debutPeriode ? `seances?du=${debutPeriode}&au=${dateISO()}&statut=effectuee` : null);

  if (!profil) return null;

  const anneeAcademique = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId)?.libelle ?? "—";
  const aSigner = (fiches ?? []).filter((f) => f.statutSignature === "en_attente").length;
  const animees = (effectuees ?? []).filter((s) => s.enseignant.id === profil.id).length;

  const choisir = async (source: "camera" | "gallery") => {
    const permission = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const options = { allowsEditing: true, aspect: [1, 1] as [number, number], quality: 0.8 };
    const resultat = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync({ ...options, mediaTypes: ["images"] });
    if (!resultat.canceled && resultat.assets[0]?.uri) saveAvatar(resultat.assets[0].uri);
    setModal(null);
  };

  const deconnecter = async () => {
    await retirerPush();
    await api("auth/deconnexion", { methode: "POST" }).catch(() => null);
    fermerSession();
    router.replace("/connexion");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Profil" />

        <StudentIDCard
          nom={profil.nom}
          prenom={profil.prenom}
          matricule={profil.matricule ?? profil.identifiant}
          classe={ues ? `${ues.length} UE assurée${ues.length > 1 ? "s" : ""}` : null}
          photoUri={photoUri}
          academicYear={anneeAcademique}
          libelleCarte="CARTE ENSEIGNANT"
          icone="easel"
          onEditPhoto={() => setModal("photo")}
        />

        <View style={styles.stats}>
          <Stat value={String(ues?.length ?? "—")} label="UE assurées" icon="book-outline" tone={colors.primary} />
          <Stat value={effectuees ? String(animees) : "—"} label="Séances animées" icon="school-outline" tone={colors.success} />
          <Stat value={fiches ? String(aSigner) : "—"} label="Fiches à signer" icon="create-outline" tone={colors.warning} />
        </View>

        <GroupTitle>Informations</GroupTitle>
        <GroupCard>
          <InfoRow icon="id-card-outline" label="Matricule" value={profil.matricule ?? profil.identifiant} />
          <InfoRow icon="library-outline" label="UE assurées" value={ues && ues.length > 0 ? ues.map((m) => m.ue.code).join(", ") : "—"} />
          <InfoRow icon="call-outline" label="Téléphone" value={profil.contact ?? "Non renseigné"} last />
        </GroupCard>

        <GroupTitle>Mon espace</GroupTitle>
        <GroupCard>
          <MenuRow icon="albums-outline" label="Mes séances" onPress={() => router.push("/(enseignant)/seances")} />
          <MenuRow icon="create-outline" label="Fiches de cours" badge={aSigner > 0 ? String(aSigner) : undefined} onPress={() => router.push("/(enseignant)/fiches")} />
          <MenuRow icon="trending-up-outline" label="Progression des programmes" onPress={() => router.push("/progression")} />
          <MenuRow icon="clipboard-outline" label="Assiduité de mes cours" onPress={() => router.push("/assiduite")} />
          <MenuRow
            icon="notifications-outline"
            label="Notifications"
            badge={nonLues > 0 ? String(nonLues) : undefined}
            onPress={() => router.push("/notifications")}
            last
          />
        </GroupCard>

        <GroupTitle>Compte</GroupTitle>
        <GroupCard>
          <MenuRow icon="shield-checkmark-outline" label="Mot de passe et téléphone" onPress={() => router.push("/compte")} last />
        </GroupCard>

        <GroupTitle>Assistance</GroupTitle>
        <GroupCard>
          <MenuRow icon="help-circle-outline" label="Aide & support" onPress={() => setModal("aide")} />
          <MenuRow icon="shield-checkmark-outline" label="Confidentialité" onPress={() => setModal("confidentialite")} />
          <MenuRow icon="information-circle-outline" label="À propos" onPress={() => setModal("apropos")} last />
        </GroupCard>

        <Pressable onPress={deconnecter} style={({ pressed }) => [styles.logout, pressed && { opacity: 0.7 }]}>
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </Pressable>
        <LibelleVersion libelle="eduKa Enseignant" style={styles.version} />
      </ScrollView>

      <InfoModal visible={modal === "photo"} title="Photo de profil" onClose={() => setModal(null)}>
        <View style={styles.pickList}>
          <MenuRow icon="camera-outline" label="Prendre une photo" onPress={() => choisir("camera")} />
          <MenuRow icon="images-outline" label="Choisir dans la galerie" onPress={() => choisir("gallery")} last />
        </View>
      </InfoModal>
      <InfoModal visible={modal === "aide"} title="Aide & support" onClose={() => setModal(null)}>
        {HELP_TEXT}
      </InfoModal>
      <InfoModal visible={modal === "confidentialite"} title="Confidentialité" onClose={() => setModal(null)}>
        {PRIVACY_TEXT}
      </InfoModal>
      <InfoModal visible={modal === "apropos"} title="À propos" onClose={() => setModal(null)}>
        {ABOUT_TEXT}
      </InfoModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 96 },
  stats: { flexDirection: "row", gap: 10, marginTop: 20 },
  logout: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 26, paddingVertical: 12 },
  logoutText: { fontFamily: fontFamily.bodySemiBold, fontSize: 14.5, color: colors.danger },
  version: { textAlign: "center", marginTop: 6, fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted },
  pickList: { marginTop: 4 },
});
