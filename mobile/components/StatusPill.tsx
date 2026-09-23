import { StyleSheet, Text, View } from "react-native";
import type { StatutPresence } from "@/lib/types";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export const STATUS_LABEL: Record<StatutPresence, string> = { present: "Présent", absent: "Absent", absent_justifie: "Justifié" };

export const STATUS_TONE: Record<StatutPresence, { bg: string; fg: string; dot: string }> = {
  present: { bg: colors.successSoft, fg: colors.successInk, dot: colors.success },
  absent: { bg: "#FFE4E6", fg: "#9F1239", dot: "#E11D48" },
  absent_justifie: { bg: colors.violetSoft, fg: "#5B21B6", dot: colors.violet },
};

export function statusText(status: StatutPresence) {
  return STATUS_LABEL[status];
}

export function StatusPill({ status, label }: { status: StatutPresence; label?: string }) {
  const tone = STATUS_TONE[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Text style={[styles.text, { color: tone.fg }]} numberOfLines={1}>
        {label ?? statusText(status)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.full, paddingHorizontal: 12, paddingVertical: 5 },
  text: { fontFamily: fontFamily.bodyMedium, fontSize: 13.5 },
});
