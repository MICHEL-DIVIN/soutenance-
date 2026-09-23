import Constants from "expo-constants";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionModule as ExpoSpeechRecognitionModuleType,
  ExpoSpeechRecognitionResultEvent,
  useSpeechRecognitionEvent as useSpeechRecognitionEventType,
} from "expo-speech-recognition";

// Recherche vocale — même mécanique que hooks/useVoiceSearch.ts de
// BILINKS-MOBILE. `expo-speech-recognition` exige un module natif absent
// d'Expo Go : on ne l'importe pas du tout dans Expo Go (l'import planterait
// l'app au chargement), et le micro y affiche une explication honnête.
const isExpoGo = Constants.appOwnership === "expo";

let SpeechModule: typeof ExpoSpeechRecognitionModuleType | null = null;
let useSpeechEvent: typeof useSpeechRecognitionEventType | null = null;

if (!isExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-speech-recognition");
    SpeechModule = mod.ExpoSpeechRecognitionModule;
    useSpeechEvent = mod.useSpeechRecognitionEvent;
  } catch {
    SpeechModule = null;
    useSpeechEvent = null;
  }
}

const available = !!SpeechModule && !!useSpeechEvent;

// Module natif partagé : on ne réagit qu'aux événements de la session
// démarrée par cette instance du hook.
let activeInstance: object | null = null;

function useOptionalEvent(
  name: Parameters<typeof useSpeechRecognitionEventType>[0],
  listener: Parameters<typeof useSpeechRecognitionEventType>[1]
) {
  // `available` est figé pour toute la durée du process : même nombre de hooks à chaque rendu.
  if (available) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useSpeechEvent!(name, listener);
  } else {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {}, []);
  }
}

export function useVoiceSearch(onResult: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const instance = useRef({}).current;
  const isMine = () => activeInstance === instance;

  useOptionalEvent("start", () => {
    if (isMine()) setListening(true);
  });
  useOptionalEvent("end", () => {
    if (isMine()) {
      setListening(false);
      activeInstance = null;
    }
  });
  useOptionalEvent("result", (event: ExpoSpeechRecognitionResultEvent) => {
    if (!isMine()) return;
    const transcript = event.results[0]?.transcript;
    if (transcript && event.isFinal) onResult(transcript);
  });
  useOptionalEvent("error", (event: ExpoSpeechRecognitionErrorEvent) => {
    if (!isMine()) return;
    setListening(false);
    activeInstance = null;
    if (event.error === "not-allowed") {
      Alert.alert("Micro non autorisé", "Autorisez l'accès au microphone dans les réglages du téléphone.");
    } else if (event.error !== "no-speech") {
      Alert.alert("Recherche vocale indisponible", "Réessayez plus tard.");
    }
  });

  const start = useCallback(async () => {
    if (!available) {
      Alert.alert(
        "Recherche vocale indisponible",
        "Cette fonctionnalité nécessite l'application installée (elle ne fonctionne pas dans Expo Go)."
      );
      return;
    }
    const perm = await SpeechModule!.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Micro non autorisé", "Autorisez l'accès au microphone dans les réglages du téléphone.");
      return;
    }
    activeInstance = instance;
    SpeechModule!.start({ lang: "fr-FR", interimResults: false, continuous: false });
  }, [instance]);

  const stop = useCallback(() => {
    SpeechModule?.stop();
  }, []);

  useEffect(() => {
    return () => {
      if (isMine()) {
        SpeechModule?.stop();
        activeInstance = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { listening, start, stop };
}
