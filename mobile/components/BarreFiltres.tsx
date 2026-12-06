import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { anchorOf, PopupSheet, SheetOption, type Anchor } from "@/components/PopupSheet";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type OptionFiltre = { value: string; label: string; detail?: string };
export type ChampFiltre = {
  cle: string;
  /** Titre du champ (« Unité d'enseignement », « Classe »…), repris dans le libellé d'accessibilité et en tête de la fenêtre. */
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
 * en cours (« Toutes les UE », « GL-320 », « L3 Génie Logiciel »). Toucher une pastille ouvre une fenêtre flottante
 * (`PopupSheet`, pas de feuille du bas) qui sort de la pastille et liste les choix ; choisir une option ou toucher à côté la ferme.
 * Un filtre actif se reconnaît à sa pastille teintée ; « Effacer » les remet tous à zéro.
 *
 * `remplir` : au lieu d'une rangée qui défile, les champs se partagent toute la largeur à parts égales (deux champs =
 * deux moitiés identiques, quelle que soit la longueur de leur valeur) ; « Effacer » passe sous la rangée. À réserver
 * aux écrans qui n'ont que deux ou trois champs.
 */
export function BarreFiltres({ champs, remplir = false }: { champs: ChampFiltre[]; remplir?: boolean }) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [ancre, setAncre] = useState<Anchor | undefined>();
  // La fenêtre se ferme en fondu : on garde le dernier champ affiché pendant l'animation de sortie.
  const dernier = useRef<ChampFiltre | null>(null);
  const champ = champs.find((c) => c.cle === ouvert) ?? null;
  if (champ) dernier.current = champ;
  const affiche = champ ?? dernier.current;
  const actifs = champs.filter((c) => c.valeur !== c.parDefaut);
  if (champs.length === 0) return null;

  return (
    <>
      {remplir ? (
        <View>
          <View style={styles.rempli}>
            {champs.map((c) => {
              const actif = c.valeur !== c.parDefaut;
              const libelle = !actif && c.libelleDefaut ? c.libelleDefaut : (c.options.find((o) => o.value === c.valeur)?.label ?? c.titre);
              return (
                <Pressable
                  key={c.cle}
                  onPress={(e) => {
                    setAncre(anchorOf(e));
                    setOuvert(c.cle);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.titre} : ${libelle}`}
                  style={({ pressed }) => [styles.champ, actif && styles.champActif, pressed && { opacity: 0.85 }]}
                >
                  <Text style={[styles.champTexte, actif && styles.pastilleTexteActif]} numberOfLines={1}>
                    {libelle}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={actif ? colors.primary : colors.inkMuted} />
                </Pressable>
              );
            })}
          </View>
          {actifs.length > 0 && (
            <Pressable onPress={() => actifs.forEach((c) => c.onChange(c.parDefaut))} accessibilityRole="button" accessibilityLabel="Effacer les filtres" style={styles.effacerBas}>
              <Ionicons name="close-circle" size={16} color={colors.inkSecondary} />
              <Text style={styles.effacerTexte}>Effacer les filtres</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rangee}>
          {champs.map((c) => {
            const actif = c.valeur !== c.parDefaut;
            const libelle = !actif && c.libelleDefaut ? c.libelleDefaut : (c.options.find((o) => o.value === c.valeur)?.label ?? c.titre);
            return (
              <Pressable
                key={c.cle}
                onPress={(e) => {
                  setAncre(anchorOf(e));
                  setOuvert(c.cle);
                }}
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
      )}

      <PopupSheet visible={champ !== null} onClose={() => setOuvert(null)} anchor={ancre} title={affiche?.titre}>
        {affiche?.options.map((o) => (
          <SheetOption
            key={o.value}
            label={o.label}
            detail={o.detail}
            selected={o.value === affiche.valeur}
            onPress={() => {
              affiche.onChange(o.value);
              setOuvert(null);
            }}
          />
        ))}
      </PopupSheet>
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
  rempli: { flexDirection: "row", gap: 10 },
  // Même gabarit que le sélecteur d'UE du cahier de texte : champ arrondi de 48, partagé à parts égales.
  champ: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, height: 48, paddingHorizontal: 16, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.borderLight },
  champActif: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  champTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.inkSecondary },
  effacerBas: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, marginTop: 10, paddingVertical: 4 },
  effacer: { flexDirection: "row", alignItems: "center", gap: 4, height: 38, paddingHorizontal: 10 },
  effacerTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkSecondary },
});
