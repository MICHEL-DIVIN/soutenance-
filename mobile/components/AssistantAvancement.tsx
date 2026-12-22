import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api, messageErreur } from "@/lib/api";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

type Reponse = { paragraphes: string[]; suggestions: string[] };
type Message = { id: number; auteur: "vous" | "assistant"; paragraphes: string[]; suggestions?: string[]; heure: string };

const heureCourante = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/**
 * CU25 - Interroger l'assistant sur l'avancement d'un cours (même service que le site web). Le bouton s'ouvre
 * sur une conversation plein écran : la question part au serveur, qui répond avec les chiffres réels de
 * l'avancement. Aucun service extérieur n'est appelé.
 */
export function AssistantAvancement() {
  const insets = useSafeAreaInsets();
  const [ouvert, setOuvert] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [attente, setAttente] = useState(false);
  const compteur = useRef(0);
  const fil = useRef<ScrollViewInstance>(null);

  const ajouter = (m: Omit<Message, "id" | "heure">) => setMessages((liste) => [...liste, { ...m, id: ++compteur.current, heure: heureCourante() }]);

  const interroger = async (question: string, afficherQuestion = true) => {
    const texte = question.trim();
    if (!texte || attente) return;
    if (afficherQuestion) ajouter({ auteur: "vous", paragraphes: [texte] });
    setSaisie("");
    setAttente(true);
    try {
      const r = await api<Reponse>("assistant/avancement", { methode: "POST", corps: { question: texte } });
      ajouter({ auteur: "assistant", paragraphes: r.paragraphes, suggestions: r.suggestions });
    } catch (e) {
      ajouter({ auteur: "assistant", paragraphes: [messageErreur(e)] });
    } finally {
      setAttente(false);
    }
  };

  // À la première ouverture, l'assistant se présente avec des exemples tirés des cours réels.
  const ouvrir = () => {
    setOuvert(true);
    if (messages.length === 0) void interroger("?", false);
  };

  useEffect(() => {
    if (ouvert) setTimeout(() => fil.current?.scrollToEnd({ animated: true }), 50);
  }, [messages, attente, ouvert]);

  const derniere = [...messages].reverse().find((m) => m.auteur === "assistant");

  return (
    <>
      <Pressable onPress={ouvrir} accessibilityRole="button" accessibilityLabel="Ouvrir l'assistant d'avancement" style={({ pressed }) => [styles.bouton, pressed && { opacity: 0.6 }]}>
        <Ionicons name="sparkles" size={19} color={colors.white} />
      </Pressable>
      <Modal visible={ouvert} animationType="slide" onRequestClose={() => setOuvert(false)}>
        <KeyboardAvoidingView style={[styles.ecran, { paddingTop: insets.top + 8 }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.entete}>
            <View style={styles.pastille}>
              <Ionicons name="sparkles" size={18} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.titre}>Assistant d&apos;avancement</Text>
              <Text style={styles.sousTitre}>Répond à partir des fiches de cours signées</Text>
            </View>
            <Pressable onPress={() => setOuvert(false)} accessibilityRole="button" accessibilityLabel="Fermer l'assistant" hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.inkSecondary} />
            </Pressable>
          </View>

          <ScrollView ref={fil} style={{ flex: 1 }} contentContainerStyle={styles.fil} keyboardShouldPersistTaps="handled">
            {messages.map((m) =>
              m.auteur === "vous" ? (
                <View key={m.id} style={styles.blocVous}>
                  <Text style={[styles.heure, { textAlign: "right" }]}>Vous · {m.heure}</Text>
                  <View style={styles.bulleVous}>
                    <Text style={styles.texteVous}>{m.paragraphes[0]}</Text>
                  </View>
                </View>
              ) : (
                <View key={m.id} style={styles.blocAssistant}>
                  <Text style={styles.heure}>Assistant · {m.heure}</Text>
                  <View style={styles.bulleAssistant}>
                    {m.paragraphes.map((p, i) => (
                      <Text key={i} style={[styles.texteAssistant, i === 0 && { fontFamily: fontFamily.bodySemiBold }]}>
                        {p}
                      </Text>
                    ))}
                  </View>
                  {m === derniere && !!m.suggestions?.length && (
                    <View style={styles.suggestions}>
                      {m.suggestions.map((s) => (
                        <Pressable key={s} disabled={attente} onPress={() => void interroger(s)} style={({ pressed }) => [styles.suggestion, (pressed || attente) && { opacity: 0.6 }]}>
                          <Text style={styles.texteSuggestion}>{s}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              ),
            )}
            {attente && (
              <View style={styles.attente}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.heure}>L&apos;assistant consulte les fiches…</Text>
              </View>
            )}
          </ScrollView>

          <View style={[styles.saisie, { paddingBottom: insets.bottom + 10 }]}>
            <TextInput
              value={saisie}
              onChangeText={setSaisie}
              maxLength={300}
              placeholder="Posez votre question sur un cours…"
              placeholderTextColor={colors.inkMuted}
              style={styles.champ}
              returnKeyType="send"
              onSubmitEditing={() => void interroger(saisie)}
            />
            <Pressable
              onPress={() => void interroger(saisie)}
              disabled={attente || !saisie.trim()}
              accessibilityRole="button"
              accessibilityLabel="Envoyer la question"
              style={[styles.envoyer, (attente || !saisie.trim()) && { opacity: 0.4 }]}
            >
              <Ionicons name="send" size={17} color={colors.white} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bouton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  ecran: { flex: 1, backgroundColor: colors.paper },
  entete: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  pastille: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 17, color: colors.ink },
  sousTitre: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginTop: 1 },
  fil: { padding: 18, gap: 16 },
  heure: { fontFamily: fontFamily.body, fontSize: 11, color: colors.inkMuted, marginBottom: 4 },
  blocVous: { alignSelf: "flex-end", maxWidth: "85%" },
  bulleVous: { backgroundColor: colors.primary, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  texteVous: { fontFamily: fontFamily.bodyMedium, fontSize: 14.5, color: colors.white, lineHeight: 20 },
  blocAssistant: { alignSelf: "flex-start", maxWidth: "92%" },
  bulleAssistant: { backgroundColor: colors.surfaceMuted, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 12, gap: 6 },
  texteAssistant: { fontFamily: fontFamily.body, fontSize: 14.5, color: colors.ink, lineHeight: 21 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  suggestion: { borderWidth: 1, borderColor: colors.primarySoftStrong, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  texteSuggestion: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.primaryDark },
  attente: { flexDirection: "row", alignItems: "center", gap: 8 },
  saisie: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  champ: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, paddingHorizontal: 16, fontFamily: fontFamily.body, fontSize: 14.5, color: colors.ink },
  envoyer: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});
