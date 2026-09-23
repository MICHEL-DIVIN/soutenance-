import { useState } from "react";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Bandeau } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { fermerSession } from "@/lib/session";

/** CU25 — Changer son mot de passe ; toutes les sessions sont fermées ensuite. */
export function FormulaireMotDePasse({ impose = false }: { impose?: boolean }) {
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const changer = async () => {
    setErreur(null);
    if (nouveau !== confirmation) {
      setErreur("La confirmation ne correspond pas au nouveau mot de passe.");
      return;
    }
    setEnCours(true);
    try {
      await api("auth/mot-de-passe", { methode: "POST", corps: { actuel, nouveau } });
      fermerSession();
      router.replace("/connexion");
    } catch (e) {
      setErreur(messageErreur(e));
      setEnCours(false);
    }
  };

  return (
    <>
      {impose && <Bandeau ton="warning" texte="Vous utilisez un mot de passe temporaire : remplacez-le pour accéder à votre espace." />}
      {erreur && <Bandeau texte={erreur} />}
      <Input label={impose ? "Mot de passe temporaire" : "Mot de passe actuel"} icon="lock-open-outline" secureTextEntry value={actuel} onChangeText={setActuel} />
      <Input label="Nouveau mot de passe (8 caractères, lettres et chiffres)" icon="lock-closed-outline" secureTextEntry value={nouveau} onChangeText={setNouveau} />
      <Input label="Confirmation" icon="lock-closed-outline" secureTextEntry value={confirmation} onChangeText={setConfirmation} />
      <Button label="Changer le mot de passe" icon="shield-checkmark-outline" loading={enCours} disabled={!actuel || !nouveau} onPress={changer} />
    </>
  );
}
