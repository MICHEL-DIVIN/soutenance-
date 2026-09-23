import { Redirect } from "expo-router";
import { Pressable, Text } from "react-native";
import { FormulaireMotDePasse } from "@/components/FormulaireMotDePasse";
import { Ecran, Titre } from "@/components/Ui";
import { fermerSession, useSession } from "@/lib/session";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

export default function ChangerMotDePasseScreen() {
  const { profil, hydrate } = useSession();
  if (hydrate && !profil) return <Redirect href="/connexion" />;
  return (
    <Ecran bas={40}>
      <Titre sous={profil ? `${profil.prenom} ${profil.nom} · ${profil.identifiant}` : undefined}>Nouveau mot de passe</Titre>
      <FormulaireMotDePasse impose={profil?.motDePasseAChanger} />
      <Pressable onPress={fermerSession} style={{ alignSelf: "center", padding: 16 }}>
        <Text style={{ fontFamily: fontFamily.bodySemiBold, color: colors.inkSecondary }}>Se déconnecter</Text>
      </Pressable>
    </Ecran>
  );
}
