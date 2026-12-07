import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { FormulaireMotDePasse } from "@/components/FormulaireMotDePasse";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, BandeauSms, Carte, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { mettreAJourProfil, useSession } from "@/lib/session";
import type { EtatSms, ProfilSession } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";
import { erreurTelephone } from "@/lib/telephone";

/** CU25 - Changer son mot de passe ; CU34 - Mettre à jour son numéro de téléphone. */
export default function CompteScreen() {
  const { profil } = useSession();
  const [etape, setEtape] = useState<"saisie" | "code">("saisie");
  const [contact, setContact] = useState("");
  // Vérifié avant l'envoi : numéro congolais à 9 chiffres (le serveur applique la même règle).
  const [erreurNumero, setErreurNumero] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [sms, setSms] = useState<EtatSms | undefined>();
  const [message, setMessage] = useState<{ texte: string; ton: "danger" | "success" } | null>(null);
  const [enCours, setEnCours] = useState(false);

  const executer = async (action: () => Promise<void>) => {
    setMessage(null);
    setEnCours(true);
    try {
      await action();
    } catch (e) {
      setMessage({ texte: messageErreur(e), ton: "danger" });
    } finally {
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Ecran bas={40}>
        <ScreenHeader back title="Mon compte" subtitle="Nom et matricule sont tenus par l'établissement." />

        <Text style={styles.section}>Numéro de téléphone</Text>
        <Carte>
          {message && <Bandeau texte={message.texte} ton={message.ton} />}
          <Text style={styles.actuel}>Actuel : {profil?.contact}</Text>
          {etape === "saisie" ? (
            <>
              <Input
                label="Nouveau numéro"
                icon="call-outline"
                keyboardType="phone-pad"
                placeholder="06 123 45 67"
                value={contact}
                onChangeText={(v) => {
                  setContact(v);
                  setErreurNumero(null);
                }}
                onBlur={() => contact.trim() && setErreurNumero(erreurTelephone(contact))}
                error={erreurNumero ?? undefined}
              />
              <Button
                label="Recevoir un code"
                variant="outline"
                loading={enCours}
                disabled={!contact}
                onPress={() =>
                  executer(async () => {
                    const invalide = erreurTelephone(contact);
                    if (invalide) return setErreurNumero(invalide);
                    const r = await api<{ sms?: EtatSms }>("auth/telephone", { methode: "POST", corps: { nouveauContact: contact } });
                    setSms(r.sms);
                    setEtape("code");
                  })
                }
              />
            </>
          ) : (
            <>
              <BandeauSms sms={sms} />
              <Input label="Code reçu sur le nouveau numéro" icon="keypad-outline" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
              <Button
                label="Confirmer"
                loading={enCours}
                disabled={code.length !== 6}
                onPress={() =>
                  executer(async () => {
                    const r = await api<{ profil: ProfilSession }>("auth/telephone/confirmation", { methode: "POST", corps: { code } });
                    mettreAJourProfil(r.profil);
                    setEtape("saisie");
                    setContact("");
                    setCode("");
                    setMessage({ texte: "Numéro mis à jour.", ton: "success" });
                  })
                }
              />
            </>
          )}
        </Carte>

        <Text style={styles.section}>Mot de passe</Text>
        <Carte>
          <FormulaireMotDePasse />
        </Carte>
      </Ecran>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: fontFamily.bodyBold, fontSize: 17, color: colors.ink, marginTop: 8, marginBottom: 10 },
  actuel: { fontFamily: fontFamily.body, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 14 },
});
