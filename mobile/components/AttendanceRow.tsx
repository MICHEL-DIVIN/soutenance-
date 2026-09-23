import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatCourt, libelleRelatif, nomJour } from "@/lib/dates";
import type { PresenceEtudiantVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardPressed, cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/** Statut affiché : une justification reste "Absent" tant qu'elle n'est pas validée par la Scolarité (CU14). */
export function libelleStatut(e: PresenceEtudiantVue): string {
  if (e.statut === "present") return "Présent";
  if (e.statut === "absent_justifie") return "Justifié";
  if (e.statut === "absent" && e.statutValidationJustificatif === "en_attente") return "Justif. envoyée";
  return "Absent";
}

/** Dernières séances : regroupées par jour, une carte aérée par séance.
 * Sobre et monochrome : horaire à gauche, filet fin, matière et salle,
 * statut en toutes lettres à droite. Seules les absences non justifiées
 * ressortent, en bleu (la couleur de l'app). Toute la carte est cliquable. */
export function AttendanceList({
  entries,
  aujourdhui,
  onPressEntry,
  justifyAbsences = false,
}: {
  entries: PresenceEtudiantVue[];
  aujourdhui: string;
  onPressEntry: (entry: PresenceEtudiantVue) => void;
  /** Écran Présences : les absences non justifiées invitent à justifier. */
  justifyAbsences?: boolean;
}) {
  const groups: { key: string; title: string; date: string; items: PresenceEtudiantVue[] }[] = [];
  entries.forEach((e) => {
    const key = e.seance.date;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(e);
    else {
      const rel = libelleRelatif(e.seance.date, aujourdhui);
      const named = rel === "Aujourd'hui" || rel === "Hier";
      groups.push({
        key,
        title: named ? rel : `${nomJour(e.seance.date)} ${formatCourt(e.seance.date)}`,
        date: named ? `${nomJour(e.seance.date).toLowerCase()} ${formatCourt(e.seance.date)}` : "",
        items: [e],
      });
    }
  });

  return (
    <View style={styles.groups}>
      {groups.map((g) => (
        <View key={g.key}>
          <View style={styles.dayRow}>
            <Text style={styles.dayTitle}>{g.title}</Text>
            {g.date ? <Text style={styles.dayDate}>{g.date}</Text> : null}
            <View style={styles.dayRule} />
            <Text style={styles.dayCount}>
              {g.items.length} séance{g.items.length > 1 ? "s" : ""}
            </Text>
          </View>

          {g.items.map((e) => {
            const pending = e.statut === "absent" && e.statutValidationJustificatif === "en_attente";
            const label = libelleStatut(e);
            const flagged = e.statut === "absent" && !pending;
            return (
              <Pressable
                key={e.id}
                onPress={() => onPressEntry(e)}
                accessibilityRole="button"
                accessibilityLabel={`${e.seance.ue.nom}, ${g.title} ${e.seance.heureDebut}, ${label}`}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              >
                <View style={styles.timeCol}>
                  <Text style={styles.timeStart} numberOfLines={1}>
                    {e.seance.heureDebut}
                  </Text>
                  <Text style={styles.timeEnd} numberOfLines={1}>
                    {e.seance.heureFin}
                  </Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.itemBody}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {e.seance.ue.nom}
                  </Text>
                  <View style={styles.bottomRow}>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {e.seance.salle.nom} · {e.seance.enseignant.nom}
                    </Text>
                    <View style={styles.statusCol}>
                      {flagged && <View style={styles.flagDot} />}
                      <Text style={[styles.statusText, flagged && styles.statusFlagged]} numberOfLines={1}>
                        {label}
                      </Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 18 },
  dayRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 10 },
  dayTitle: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  dayDate: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  dayRule: { flex: 1, height: 1, backgroundColor: colors.border, alignSelf: "center", marginHorizontal: 4 },
  dayCount: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  // Relief façon BILINKS (cardRaised) : contour clair + ombre bleutée
  // diffuse ; à l'appui, contour bleu et léger rétrécissement.
  item: {
    ...cardRaised,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  itemPressed: cardPressed,
  timeCol: { width: 54 },
  timeStart: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink, fontVariant: ["tabular-nums"] },
  timeEnd: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 3, fontVariant: ["tabular-nums"] },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", backgroundColor: colors.border },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2 },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 5 },
  metaText: { flexShrink: 1, fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  statusCol: { flexDirection: "row", alignItems: "center", gap: 6 },
  flagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  statusText: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkMuted },
  statusFlagged: { fontFamily: fontFamily.bodySemiBold, color: colors.primary },
});
