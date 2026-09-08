import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { AuthHero } from "@/components/AuthHero";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

export default function ConnexionScreen() {
  const { login } = useSession();
  const [matricule, setMatricule] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!matricule.trim() || pin.trim().length < 4) {
      setError("Renseignez votre matricule et votre code à 4 chiffres.");
      return;
    }
    const student = login(matricule, pin);
    if (!student) {
      setError("Matricule ou code incorrect.");
      return;
    }
    setError(null);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <AuthHero
            title="Bon retour !"
            subtitle="Connectez-vous avec votre matricule pour consulter votre emploi du temps et justifier vos absences."
          />

          <Input
            label="Matricule"
            value={matricule}
            onChangeText={(v) => {
              setMatricule(v);
              if (error) setError(null);
            }}
            placeholder="ex. L3-2023-089"
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <Input
            label="Code à 4 chiffres"
            value={pin}
            onChangeText={(v) => {
              setPin(v.replace(/[^0-9]/g, "").slice(0, 4));
              if (error) setError(null);
            }}
            placeholder="••••"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
          />

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <Button label="Se connecter" onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  container: { flexGrow: 1, justifyContent: "center", padding: 24 },
  errorBox: { marginBottom: 8 },
  errorText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.xs, color: colors.danger },
});
