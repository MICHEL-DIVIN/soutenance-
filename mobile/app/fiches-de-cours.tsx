import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Carte, Chargement, Ecran, PastilleSignature } from "@/components/Ui";
import { useApi } from "@/lib/api";
import { formatJour } from "@/lib/dates";
import { useSession } from "@/lib/session";
import type { SeanceVue } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";
import { ErreurChargement } from "@/components/EtatErreur";

type Onglet = "a_rediger" | "conteste" | "en_attente" | "signe";

/** CU5 - Séances effectuées de la classe, à documenter par le délégué. */
export default function FichesDeCoursScreen() {
  const { profil } = useSession();
  const { donnees, erreur, nature, recharger } = useApi<SeanceVue[]>(profil?.estDelegue ? "delegue/seances" : null);
  const [onglet, setOnglet] = useState<Onglet>("a_rediger");
  if (profil && !profil.estDelegue) return <Redirect href="/" />;

  const categorie = (s: SeanceVue): Onglet => (s.fiche ? s.fiche.statut : "a_rediger");
  const compte = (o: Onglet) => (donnees ?? []).filter((s) => categorie(s) === o).length;
  const liste = (donnees ?? []).filter((s) => categorie(s) === onglet);

  return (
    <Ecran onRefresh={recharger} bas={40}>
      <ScreenHeader back title="Fiches de cours" subtitle="Délégué : ce qui a été traité à chaque séance" />
      <View style={{ marginBottom: 14 }}>
        <Chips pilule
          options={[
            { value: "a_rediger", label: `À rédiger (${compte("a_rediger")})` },
            { value: "conteste", label: `À corriger (${compte("conteste")})` },
            { value: "en_attente", label: `En attente (${compte("en_attente")})` },
            { value: "signe", label: `Signées (${compte("signe")})` },
          ]}
          selected={onglet}
          onSelect={setOnglet}
        />
      </View>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={!!donnees} onReessayer={recharger} />
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EmptyState icon="create-outline" title="Rien dans cette catégorie" />}
      <View style={{ gap: 10 }}>
        {liste.map((s) => (
          <Carte key={s.id} onPress={onglet === "signe" ? undefined : () => router.push(`/fiche/${s.id}`)}>
            <View style={styles.ligne}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ue} numberOfLines={1}>
                  {s.ue.nom}
                </Text>
                <Text style={styles.meta}>
                  {formatJour(s.date)} · {s.heureDebut} · {s.enseignant.nom}
                </Text>
              </View>
              {s.fiche ? <PastilleSignature statut={s.fiche.statut} /> : <Text style={styles.action}>Rédiger</Text>}
            </View>
          </Carte>
        ))}
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", alignItems: "center", gap: 10 },
  ue: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 2 },
  action: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.primary },
});
