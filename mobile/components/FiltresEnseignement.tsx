import { StyleSheet, View } from "react-native";
import { BarreFiltres, type ChampFiltre } from "@/components/BarreFiltres";
import type { FiltresEnseignement as Etat } from "@/lib/filtresEnseignement";

/**
 * Les filtres de l'enseignant sous leur forme unique : une barre de pastilles « UE » et « Classe », à poser sous les
 * cartes de synthèse de l'écran. Ils restent affichés même avec un seul choix - on y lit alors le contexte (quelle UE,
 * quelle classe) au lieu de se demander si un filtre existe. `avant` ajoute d'autres champs propres à l'écran (la
 * période de l'assiduité) en tête de la même barre. `remplir` : UE et classe se partagent toute la largeur, à tailles égales.
 */
export function FiltresEnseignement({ filtres: f, avant = [], remplir = false }: { filtres: Etat; avant?: ChampFiltre[]; remplir?: boolean }) {
  if (!f.ues || f.ues.length === 0) return null;
  // Une UE obligatoire n'a pas de « toutes » : le point de départ est la première.
  const ueParDefaut = f.ueObligatoire ? (f.optionsUE[0]?.ue.id ?? "") : "";
  return (
    <View style={remplir ? styles.blocRempli : styles.bloc}>
      <BarreFiltres
        remplir={remplir}
        champs={[
          ...avant,
          {
            cle: "ue",
            titre: "Unité d'enseignement",
            valeur: f.ueId,
            parDefaut: ueParDefaut,
            libelleDefaut: f.ueObligatoire ? undefined : "ECUE",
            options: [...(f.ueObligatoire ? [] : [{ value: "", label: "Tous les ECUE" }]), ...f.optionsUE.map((m) => ({ value: m.ue.id, label: m.ue.code, detail: m.ue.nom }))],
            onChange: f.setUE,
          },
          {
            cle: "classe",
            titre: "Classe",
            valeur: f.classeId,
            parDefaut: "",
            libelleDefaut: "Classe",
            options: [{ value: "", label: "Toutes les classes" }, ...f.optionsClasses.map((c) => ({ value: c.id, label: c.nom }))],
            onChange: f.setClasse,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { marginVertical: 14 },
  blocRempli: { marginBottom: 20 },
});
