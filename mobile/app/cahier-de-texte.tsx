import { useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Apparition } from "@/components/Animations";
import { CahierLivre } from "@/components/CahierLivre";
import { CahierListe } from "@/components/CahierListe";
import { EmptyState } from "@/components/EmptyState";
import { anchorOf, PopupSheet, SheetOption, type Anchor } from "@/components/PopupSheet";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Segments } from "@/components/Segments";
import { SqueletteLignes } from "@/components/Squelette";
import { useApi } from "@/lib/api";
import { useRafraichissementManuel } from "@/lib/rafraichissement";
import { ajouterJours, dateISO } from "@/lib/dates";
import type { CahierEntree } from "@/lib/types";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

type Vue = "liste" | "livre";

/** CU30 - Cahier de texte de la classe : seules les fiches signées par l'enseignant sont diffusées. */
export default function CahierDeTexteScreen() {
  // Étape 2 du CU30 : on choisit une UE ou une période. La période est bornée côté serveur, l'UE filtre les entrées reçues.
  const [periode, setPeriode] = useState<"tout" | "30j" | "7j">("tout");
  const [ueCode, setUeCode] = useState("");
  const [vue, setVue] = useState<Vue>("liste");
  const jours = periode === "30j" ? 30 : periode === "7j" ? 7 : 0;
  const { donnees, erreur, nature, recharger } = useApi<CahierEntree[]>(jours ? `cahier-de-texte?du=${ajouterJours(dateISO(), -jours)}` : "cahier-de-texte");

  const manuel = useRafraichissementManuel(recharger);

  const ues = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of donnees ?? []) m.set(e.seance.ue.code, e.seance.ue.nom);
    return [...m.entries()].map(([code, nom]) => ({ code, nom }));
  }, [donnees]);
  const entrees = (donnees ?? []).filter((e) => !ueCode || e.seance.ue.code === ueCode);

  // En changeant de page dans la liste, on remonte au début de la liste plutôt que de rester au pied de la page précédente.
  const defilement = useRef<ScrollViewInstance>(null);
  const debutListe = useRef(0);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        ref={defilement}
        contentContainerStyle={styles.contenu}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={manuel.refreshing} onRefresh={manuel.onRefresh} tintColor={colors.primary} />}
      >
        <ScreenHeader back title="Cahier de texte" subtitle="Ce qui a réellement été traité en cours" />
        <View style={{ gap: 10, marginBottom: 16 }}>
          <Segments
            options={[
              { value: "tout", label: "Toute l'année" },
              { value: "30j", label: "30 jours" },
              { value: "7j", label: "7 jours" },
            ]}
            selected={periode}
            onSelect={setPeriode}
          />
          <View style={styles.outils}>
            <SelectUE valeur={ueCode} ues={ues} onChange={setUeCode} />
            <BasculeVue vue={vue} onChange={setVue} />
          </View>
        </View>

        <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
        {!donnees && !erreur && <SqueletteLignes lignes={3} />}
        {donnees && entrees.length === 0 && (
          <EmptyState icon="book-outline" title="Aucune séance documentée" text={periode !== "tout" || ueCode ? "Essayez une période plus large ou une autre UE." : undefined} />
        )}

        {entrees.length > 0 && (
          // Ce conteneur est un enfant direct du défilement : son `y` est la position du début de la liste dans la page.
          <View onLayout={(e) => (debutListe.current = e.nativeEvent.layout.y)}>
            {/* La clé remet la liste et le livre à la première page dès que la vue, la période ou l'UE change. */}
            <Apparition key={`${vue}|${periode}|${ueCode}`} decalage={10} duree={380}>
              {vue === "liste" ? (
                <CahierListe entrees={entrees} surChangementPage={() => defilement.current?.scrollTo({ y: Math.max(0, debutListe.current - 12), animated: true })} />
              ) : (
                <CahierLivre entrees={entrees} />
              )}
            </Apparition>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Sélecteur d'UE : un champ qui ouvre la liste des matières dans une fenêtre flottante. */
function SelectUE({ valeur, ues, onChange }: { valeur: string; ues: { code: string; nom: string }[]; onChange: (code: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [ancre, setAncre] = useState<Anchor | undefined>();
  const actif = ues.find((u) => u.code === valeur);
  return (
    <>
      <Pressable
        onPress={(e) => {
          setAncre(anchorOf(e));
          setOuvert(true);
        }}
        disabled={ues.length === 0}
        accessibilityRole="button"
        accessibilityLabel={`Unité d'enseignement : ${actif ? actif.code : "toutes"}`}
        style={({ pressed }) => [styles.select, !!valeur && styles.selectActif, ues.length === 0 && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
      >
        <Ionicons name="library-outline" size={18} color={valeur ? colors.primary : colors.inkSecondary} />
        <Text style={[styles.selectTexte, !!valeur && styles.selectTexteActif]} numberOfLines={1}>
          {actif ? `${actif.code} · ${actif.nom}` : "Toutes les UE"}
        </Text>
        <Ionicons name="chevron-down" size={16} color={valeur ? colors.primary : colors.inkMuted} />
      </Pressable>

      <PopupSheet visible={ouvert} onClose={() => setOuvert(false)} anchor={ancre} title="Unité d'enseignement" maxWidth={360}>
        <SheetOption
          label="Toutes les UE"
          selected={valeur === ""}
          onPress={() => {
            onChange("");
            setOuvert(false);
          }}
        />
        {ues.map((u) => (
          <SheetOption
            key={u.code}
            label={u.code}
            detail={u.nom}
            selected={u.code === valeur}
            onPress={() => {
              onChange(u.code);
              setOuvert(false);
            }}
          />
        ))}
      </PopupSheet>
    </>
  );
}

/** Deux boutons côte à côte, dans une pilule : la vue active est en vert plein. */
function BasculeVue({ vue, onChange }: { vue: Vue; onChange: (v: Vue) => void }) {
  return (
    <View style={styles.bascule} accessibilityRole="tablist">
      {(
        [
          { v: "liste", icone: "list", libelle: "Vue en liste" },
          { v: "livre", icone: "journal", libelle: "Vue en livre" },
        ] as { v: Vue; icone: "list" | "journal"; libelle: string }[]
      ).map((o) => {
        const actif = vue === o.v;
        return (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="tab" accessibilityLabel={o.libelle} accessibilityState={{ selected: actif }} style={[styles.basculeBouton, actif && styles.basculeActif]}>
            <Ionicons name={actif ? o.icone : (`${o.icone}-outline` as "list-outline" | "journal-outline")} size={20} color={actif ? colors.white : colors.inkSecondary} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  contenu: { paddingHorizontal: SCREEN_PADDING, paddingTop: 8, paddingBottom: 40 },
  outils: { flexDirection: "row", alignItems: "center", gap: 10 },
  select: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, height: 50, paddingHorizontal: 16, borderRadius: 25, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.borderLight },
  selectActif: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  selectTexte: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.inkSecondary },
  selectTexteActif: { fontFamily: fontFamily.bodySemiBold, color: colors.primaryDark },
  bascule: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 28, padding: 4, gap: 2 },
  basculeBouton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  basculeActif: { backgroundColor: colors.primary },
});
