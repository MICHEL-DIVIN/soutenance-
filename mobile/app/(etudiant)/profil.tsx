import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, useApi } from "@/lib/api";
import { useAvatar } from "@/lib/avatar";
import { cycleDuNiveau, libelleSemestreLmd, semestreCourantDuCycle } from "@/lib/lmd";
import { fermerSession, useSession } from "@/lib/session";
import { retirerPush } from "@/lib/push";
import type { Notification, PresenceEtudiantVue, Referentiel } from "@/lib/types";
import type { IoniconName } from "@/lib/icons";
import { StudentIDCard } from "@/components/StudentIDCard";
import { InfoModal } from "@/components/InfoModal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { GroupCard, GroupTitle, InfoRow, MenuRow, Stat } from "@/components/ProfilParts";
import { LibelleVersion } from "@/components/LibelleVersion";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const HELP_TEXT =
  "Pour toute question sur votre emploi du temps, vos absences ou l'utilisation de l'application, contactez le secrétariat de la Scolarité de votre établissement. eduKa Étudiant est un outil de consultation : les décisions (validation d'une absence, changement d'emploi du temps) restent prises par l'administration.";
const PRIVACY_TEXT =
  "eduKa Étudiant se connecte à la plateforme CIRAS de votre établissement : votre emploi du temps, vos présences et vos justificatifs sont enregistrés sur le serveur de l'établissement, pas seulement sur ce téléphone. Seule votre photo de profil reste locale à cet appareil.";
const ABOUT_TEXT =
  "eduKa Étudiant.\n\nApplication qui donne à chaque étudiant un accès direct à son emploi du temps, à son assiduité par matière, à ses justifications d'absence et à la validation de sa présence par QR code.";

type ModalKey = "aide" | "confidentialite" | "apropos" | "photo" | null;

/** Écran Profil d'origine : carte étudiant, stats, informations, raccourcis, assistance — sur les vraies données. */
export default function ProfilEtudiant() {
  const { profil } = useSession();
  const { uri: photoUri, save: saveAvatar } = useAvatar(profil?.matricule ?? null);
  const [modal, setModal] = useState<ModalKey>(null);

  const { donnees: presences } = useApi<PresenceEtudiantVue[]>("presences/moi");
  const { donnees: notifications } = useApi<Notification[]>("notifications");
  const nonLues = (notifications ?? []).filter((n) => !n.lue).length;
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");

  if (!profil) return null;

  const classeInfo = referentiel?.classes.find((c) => c.id === profil.classeId);
  const classe = classeInfo?.nom;
  // CIRAS : le calendrier de semestre diffère entre licences et masters — jamais `semestreCourantId` seul,
  // qui peut pointer vers l'autre cycle que celui de l'étudiant. Voir lib/lmd.ts.
  const semestreActuel = classeInfo && referentiel ? semestreCourantDuCycle(referentiel, cycleDuNiveau(classeInfo.niveau)) : undefined;
  const semestreLibelle = classeInfo && semestreActuel ? (libelleSemestreLmd(classeInfo.niveau, semestreActuel.ordre) ?? semestreActuel.libelle) : "";
  const anneeAcademique = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId)?.libelle ?? "—";
  const presencesPeriode = semestreActuel ? (presences ?? []).filter((p) => p.seance.date >= semestreActuel.dateDebut && p.seance.date <= semestreActuel.dateFin) : presences ?? [];
  const presents = presencesPeriode.filter((p) => p.statut === "present").length;
  const taux = presencesPeriode.length ? Math.round((presents / presencesPeriode.length) * 100) : null;
  const enAttente = (presences ?? []).filter((p) => p.statutValidationJustificatif === "en_attente").length;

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
          classe={classe}
          photoUri={photoUri}
          academicYear={anneeAcademique}
          onEditPhoto={() => setModal("photo")}
        />

        <View style={styles.stats}>
          <Stat value={taux === null ? "—" : `${taux}%`} label={`Assiduité ${semestreLibelle}`} icon="stats-chart" tone={colors.primary} />
          <Stat value={String(presencesPeriode.length)} label="Séances suivies" icon="school-outline" tone={colors.success} />
          <Stat value={String(enAttente)} label="En attente" icon="hourglass-outline" tone={colors.warning} />
        </View>

        <GroupTitle>Informations</GroupTitle>
        <GroupCard>
          <InfoRow icon="school-outline" label="Classe" value={classe ?? "—"} />
          <InfoRow icon="id-card-outline" label="Matricule" value={profil.matricule ?? profil.identifiant} />
          <InfoRow icon="call-outline" label="Téléphone" value={profil.contact ?? "Non renseigné"} last />
        </GroupCard>

        <GroupTitle>Mon espace</GroupTitle>
        <GroupCard>
          <MenuRow icon="checkbox-outline" label="Mes présences" badge={enAttente > 0 ? String(enAttente) : undefined} onPress={() => router.push("/(etudiant)/presences")} />
          <MenuRow icon="book-outline" label="Cahier de texte" onPress={() => router.push("/cahier-de-texte")} />
          {profil.estDelegue && <MenuRow icon="create-outline" label="Fiches de cours" onPress={() => router.push("/fiches-de-cours")} />}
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
        <LibelleVersion libelle="eduKa Étudiant" style={styles.version} />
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
