import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { InfoModal } from "@/components/InfoModal";
import { anchorOf, SheetRow, type Anchor } from "@/components/PopupSheet";
import { exporterEtat, messageErreur, type FormatExport } from "@/lib/api";
import { colors } from "@/theme/colors";

/**
 * CU29 - Exporter l'état consulté : bouton rond d'en-tête, puis choix du format (PDF pour l'impression, CSV pour un retraitement).
 * `onErreur` reçoit le message quand il n'y a rien à exporter (périmètre vide) ou que le serveur refuse ; l'écran l'affiche dans son bandeau.
 */
export function BoutonExport({ parametres, onErreur, desactive = false }: { parametres: Record<string, string | null | undefined>; onErreur: (message: string | null) => void; desactive?: boolean }) {
  const [enCours, setEnCours] = useState(false);
  const [choix, setChoix] = useState(false);
  const [ancre, setAncre] = useState<Anchor | undefined>();

  const exporter = async (format: FormatExport) => {
    setChoix(false);
    onErreur(null);
    setEnCours(true);
    try {
      await exporterEtat(parametres, format);
    } catch (e) {
      onErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={(e) => {
          setAncre(anchorOf(e));
          setChoix(true);
        }}
        disabled={enCours || desactive}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Exporter"
        style={({ pressed }) => [styles.bouton, (desactive || pressed) && { opacity: 0.6 }]}
      >
        {enCours ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="share-outline" size={20} color={colors.white} />}
      </Pressable>
      <InfoModal visible={choix} title="Exporter cet état" anchor={ancre} onClose={() => setChoix(false)}>
        <SheetRow icon="document-text-outline" label="PDF" hint="Pour l'impression" onPress={() => exporter("pdf")} />
        <SheetRow icon="grid-outline" label="CSV" hint="Pour un tableur" onPress={() => exporter("csv")} />
      </InfoModal>
    </>
  );
}

const styles = StyleSheet.create({
  bouton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});
