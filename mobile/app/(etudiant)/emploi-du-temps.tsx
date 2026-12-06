import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { EduArrow } from "@/components/EduIcons";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StatusPill } from "@/components/StatusPill";
import { Bandeau, Chargement, PastilleSeance } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { ajouterJours, dateISO, formatCourt, libelleMois, lundiDe, parseDate } from "@/lib/dates";
import { cycleDuNiveau, libelleSemestreLmd, semestreCourantDuCycle } from "@/lib/lmd";
import { iconeUE, teinteUE } from "@/lib/subjectVisuals";
import { useSession } from "@/lib/session";
import type { PresenceEtudiantVue, Referentiel, SeanceVue } from "@/lib/types";
import { colors, tints } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard, shadowSoft } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const JOURS_COURTS = ["Lun", "Mar", "Mer", "Jeu", "Ven"];

/** Lundi de la semaine à afficher : le week-end, on montre la semaine suivante. */
function semaineInitiale(aujourdhui: string) {
  const jour = parseDate(aujourdhui).getDay(); // 0 = dimanche, 6 = samedi
  const lundi = lundiDe(aujourdhui);
  return jour === 0 || jour === 6 ? ajouterJours(lundi, 7) : lundi;
}

function indexJourInitial(aujourdhui: string) {
  const jour = parseDate(aujourdhui).getDay();
  const index = (jour + 6) % 7; // lundi = 0 … dimanche = 6
  return index <= 4 ? index : 0;
}

/** CU2 - Consulter son emploi du temps : mise en page timeline d'origine, sur les vraies séances. */
export default function EmploiDuTempsEtudiant() {
  const { profil } = useSession();
  const aujourdhui = dateISO();
  const [semaineDebut, setSemaineDebut] = useState(() => semaineInitiale(aujourdhui));
  const [jourIndex, setJourIndex] = useState(() => indexJourInitial(aujourdhui));

  const jours = [0, 1, 2, 3, 4].map((i) => ajouterJours(semaineDebut, i));
  const dateSelectionnee = jours[jourIndex];
  const { donnees: seances, erreur } = useApi<SeanceVue[]>(`seances?du=${jours[0]}&au=${jours[4]}`, 20_000);
  const { donnees: presences } = useApi<PresenceEtudiantVue[]>("presences/moi");
  const { donnees: referentiel } = useApi<Referentiel>("referentiel");

  if (!profil) return null;

  const classeInfo = referentiel?.classes.find((c) => c.id === profil.classeId);
  const classe = classeInfo?.nom ?? "";
  // CIRAS : le calendrier de semestre diffère entre licences et masters - jamais `semestreCourantId` seul,
  // qui peut pointer vers l'autre cycle que celui de l'étudiant. Le numéro LMD (S5, S7...) dépend du niveau
  // de sa classe, pas juste de l'ordre du semestre dans l'année - voir lib/lmd.ts.
  const semestreDuCycle = classeInfo && referentiel ? semestreCourantDuCycle(referentiel, cycleDuNiveau(classeInfo.niveau)) : null;
  const semestre = classeInfo && semestreDuCycle ? (libelleSemestreLmd(classeInfo.niveau, semestreDuCycle.ordre) ?? semestreDuCycle.libelle) : undefined;
  const semaineCourante = semaineDebut === lundiDe(dateISO());
  // Les compteurs ne comptent que les séances qui auront lieu ; la liste du jour, elle, signale aussi les annulées et les reportées (CU2, étape 4).
  const parJour = (iso: string) => (seances ?? []).filter((s) => s.date === iso && s.statut !== "annulee").sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const seancesDuJour = (seances ?? []).filter((s) => s.date === dateSelectionnee).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const totalSemaine = jours.reduce((n, j) => n + parJour(j).length, 0);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Emploi du temps" subtitle={`${classe} · ${semestre ?? "…"} · ${totalSemaine} séance${totalSemaine > 1 ? "s" : ""} / semaine`} />

        {erreur && <Bandeau texte={erreur} />}

        <View style={[styles.weekCard, shadowCard]}>
          <View style={styles.weekNav}>
            <Pressable onPress={() => setSemaineDebut(ajouterJours(semaineDebut, -7))} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine précédente">
              <EduArrow direction="left" size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => {
                setSemaineDebut(semaineInitiale(aujourdhui));
                setJourIndex(indexJourInitial(aujourdhui));
              }}
            >
              <Text style={styles.weekLabel}>
                {formatCourt(jours[0])} – {formatCourt(jours[4])}
              </Text>
              <Text style={styles.weekSub}>{semaineCourante ? "Cette semaine" : libelleMois(jours[0])}</Text>
            </Pressable>
            <Pressable onPress={() => setSemaineDebut(ajouterJours(semaineDebut, 7))} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine suivante">
              <EduArrow size={18} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.days}>
            {jours.map((d, i) => {
              const active = i === jourIndex;
              const estAujourdhui = d === aujourdhui;
              const count = parJour(d).length;
              return (
                <Pressable
                  key={d}
                  onPress={() => setJourIndex(i)}
                  style={({ pressed }) => [styles.day, active && styles.dayActive, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.dayName, active && styles.dayTextActive]}>{JOURS_COURTS[i]}</Text>
                  <Text style={[styles.dayNum, active && styles.dayTextActive]}>{parseDate(d).getDate()}</Text>
                  <View style={styles.dotRow}>
                    {Array.from({ length: Math.min(count, 3) }).map((_, k) => (
                      <View key={k} style={[styles.dayDot, active ? { backgroundColor: colors.white } : estAujourdhui && { backgroundColor: colors.primary }]} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!seances && !erreur ? (
          <Chargement />
        ) : seancesDuJour.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState icon="cafe-outline" title="Journée libre" text="Aucune séance prévue ce jour-là." />
          </View>
        ) : (
          <View style={styles.timeline}>
            {seancesDuJour.map((seance, i) => {
              const last = i === seancesDuJour.length - 1;
              const tint = tints[teinteUE(seance.ue.code)];
              const presenceLiee = (presences ?? []).find((p) => p.seance.id === seance.id);
              const ongoing = seance.statut === "en_cours";
              const annulee = seance.statut === "annulee";
              const scanned = presenceLiee?.statut === "present";
              return (
                <View key={seance.id} style={styles.row}>
                  <TimeCol label={seance.heureDebut} last={last} active={ongoing} />
                  <View style={[styles.card, shadowCard, ongoing && styles.cardOngoing, annulee && styles.cardAnnulee]}>
                    <View style={styles.cardTop}>
                      <View style={[styles.subjectIcon, { backgroundColor: tint.bg }]}>
                        <Ionicons name={iconeUE(seance.ue.code)} size={20} color={tint.fg} />
                      </View>
                      <View style={{ flex: 1 }} />
                      {ongoing && !scanned ? (
                        <View style={styles.livePill}>
                          <View style={styles.liveDot} />
                          <Text style={styles.liveText}>En cours</Text>
                        </View>
                      ) : annulee ? (
                        <PastilleSeance statut="annulee" />
                      ) : presenceLiee ? (
                        <StatusPill status={presenceLiee.statut} />
                      ) : null}
                    </View>
                    <Text style={[styles.cardTitle, annulee && styles.titreBarre]}>{seance.ue.nom}</Text>
                    {(annulee || seance.statut === "reportee" || seance.remplacant) && (
                      <Text style={styles.warn}>
                        {annulee
                          ? "Séance annulée : aucun pointage"
                          : seance.statut === "reportee"
                            ? seance.reporteeVers
                              ? `Reportée au ${formatCourt(seance.reporteeVers.date)} à ${seance.reporteeVers.heureDebut}`
                              : "Séance reportée"
                            : `Remplacement : ${seance.remplacant!.nom}`}
                      </Text>
                    )}
                    <View style={styles.metaRow}>
                      <Meta icon="time-outline" text={`${seance.heureDebut} - ${seance.heureFin}`} />
                      <Meta icon="location-outline" text={seance.salle.nom} />
                    </View>
                    <Meta icon="person-outline" text={seance.remplacant?.nom ?? seance.enseignant.nom} />
                    {ongoing && !scanned && (
                      <Pressable onPress={() => router.push("/(etudiant)/scanner")} style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.9 }]}>
                        <Ionicons name="qr-code-outline" size={17} color={colors.white} />
                        <Text style={styles.scanText}>Scanner mon code</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {dateSelectionnee < aujourdhui && seancesDuJour.length > 0 && <Text style={styles.hint}>Statuts de présence enregistrés pour ce jour.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function TimeCol({ label, last, active }: { label: string; last: boolean; active?: boolean }) {
  return (
    <View style={styles.timeCol}>
      <Text style={[styles.time, active && { color: colors.primary, fontFamily: fontFamily.bodyBold }]}>{label}</Text>
      <View style={[styles.node, active && styles.nodeActive]} />
      {!last && <View style={styles.connector} />}
    </View>
  );
}

function Meta({ icon, text }: { icon: "time-outline" | "location-outline" | "person-outline"; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={14} color={colors.inkMuted} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 96 },
  weekCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14 },
  weekNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  navBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" },
  weekLabel: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, textAlign: "center" },
  weekSub: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, textAlign: "center", marginTop: 1 },
  days: { flexDirection: "row", gap: 8 },
  day: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  dayActive: { backgroundColor: colors.primary, ...shadowSoft },
  dayName: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary },
  dayNum: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink, marginTop: 2 },
  dayTextActive: { color: colors.white },
  dotRow: { flexDirection: "row", gap: 3, height: 6, marginTop: 4 },
  dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.inkMuted },
  empty: { marginTop: 20 },
  timeline: { marginTop: 20 },
  row: { flexDirection: "row" },
  timeCol: { width: 58, alignItems: "center" },
  time: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary, marginBottom: 6 },
  node: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.border, borderWidth: 2, borderColor: colors.paper },
  nodeActive: { backgroundColor: colors.primary, borderColor: colors.primarySoftStrong },
  connector: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, marginBottom: 16, gap: 6 },
  cardOngoing: { borderWidth: 2, borderColor: colors.primary },
  cardAnnulee: { opacity: 0.65 },
  titreBarre: { textDecorationLine: "line-through" },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  subjectIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  livePill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primarySoft, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  liveText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.primary },
  cardTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, color: colors.ink },
  warn: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.warningInk },
  metaRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  meta: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  scanBtn: { marginTop: 6, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 11 },
  scanText: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.white },
  hint: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, textAlign: "center", marginTop: 4 },
});
