import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/theme/colors";
import { radius, SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type OptionFiltre = { value: string; label: string; detail?: string };
export type ChampFiltre = {
  cle: string;
  /** Titre de la feuille de choix (« Unité d'enseignement », « Classe »…). */
  titre: string;
  valeur: string;
  /** Valeur « sans filtre » : tant que le champ la porte, sa pastille reste neutre. */
  parDefaut: string;
  /** Texte court de la pastille au repos (« UE », « Classe ») : trois pastilles doivent tenir sans défiler. Absent : on affiche la valeur. */
  libelleDefaut?: string;
  options: OptionFiltre[];
  onChange: (valeur: string) => void;
};

/**
 * Filtres d'un écran, posés SOUS les cartes de synthèse : une seule rangée de pastilles, chacune affichant la valeur
 * en cours (« Toutes les UE », « GL-320 », « L3 Génie Logiciel »). Toucher une pastille ouvre une feuille de choix
 * qui monte du bas de l'écran — elle tient autant d'options qu'il y en a, sans rangée à faire défiler — et un filtre
 * actif se reconnaît à sa pastille teintée ; « Effacer » les remet tous à zéro.
 */
export function BarreFiltres({ champs }: { champs: ChampFiltre[] }) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const champ = champs.find((c) => c.cle === ouvert) ?? null;
  const actifs = champs.filter((c) => c.valeur !== c.parDefaut);
  if (champs.length === 0) return null;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rangee}>
        {champs.map((c) => {
          const actif = c.valeur !== c.parDefaut;
          const libelle = !actif && c.libelleDefaut ? c.libelleDefaut : (c.options.find((o) => o.value === c.valeur)?.label ?? c.titre);
          return (
            <Pressable
              key={c.cle}
              onPress={() => setOuvert(c.cle)}
              accessibilityRole="button"
              accessibilityLabel={`${c.titre} : ${libelle}`}
              style={({ pressed }) => [styles.pastille, actif && styles.pastilleActive, pressed && { opacity: 0.85 }]}
            >
              <Text style={[styles.pastilleTexte, actif && styles.pastilleTexteActif]} numberOfLines={1}>
                {libelle}
              </Text>
              <Ionicons name="chevron-down" size={14} color={actif ? colors.primary : colors.inkMuted} />
            </Pressable>
          );
        })}
        {actifs.length > 0 && (
          <Pressable onPress={() => actifs.forEach((c) => c.onChange(c.parDefaut))} accessibilityRole="button" accessibilityLabel="Effacer les filtres" style={styles.effacer}>
            <Ionicons name="close" size={14} color={colors.inkSecondary} />
            <Text style={styles.effacerTexte}>Effacer</Text>
          </Pressable>
        )}
      </ScrollView>

      <Modal visible={champ !== null} transparent animationType="slide" onRequestClose={() => setOuvert(null)}>
        <Pressable style={styles.fond} onPress={() => setOuvert(null)}>
          {/* Le second Pressable absorbe l'appui : toucher la feuille elle-même ne la ferme pas. */}
          <Pressable style={styles.feuille} onPress={() => undefined}>
            <View style={styles.poignee} />
            <Text style={styles.titre}>{champ?.titre}</Text>
            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {champ?.options.map((o) => {
                const choisi = o.value === champ.valeur;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      champ.onChange(o.value);
                      setOuvert(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: choisi }}
                    style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surfaceMuted }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optionLabel, choisi && { color: colors.primary }]}>{o.label}</Text>
                      {o.detail ? <Text style={styles.optionDetail}>{o.detail}</Text> : null}
                    </View>
                    {choisi && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -SCREEN_PADDING, flexGrow: 0 },
  rangee: { gap: 8, paddingHorizontal: SCREEN_PADDING, paddingVertical: 2 },
  pastille: { flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pastilleActive: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoftStrong },
  pastilleTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 13.5, color: colors.inkSecondary, maxWidth: 170 },
  pastilleTexteActif: { fontFamily: fontFamily.bodySemiBold, color: colors.primary },
  effacer: { flexDirection: "row", alignItems: "center", gap: 4, height: 38, paddingHorizontal: 10 },
  effacerTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkSecondary },
  fond: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  feuille: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30 },
  poignee: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 14 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, marginBottom: 6 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: radius.md },
  optionLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink },
  optionDetail: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 1 },
});
