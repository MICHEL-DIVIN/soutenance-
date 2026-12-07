import { useEffect, useState } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { definirPortee, viderCache } from "./cache";
import type { ProfilSession } from "./types";

const CLE_SESSION = "ciras:session";
const CLE_APPAREIL = "ciras:identifiant-appareil";

type EtatSession = { token: string | null; profil: ProfilSession | null; hydrate: boolean };

let etat: EtatSession = { token: null, profil: null, hydrate: false };
let abonnes: ((e: EtatSession) => void)[] = [];

function emettre() {
  abonnes.forEach((a) => a(etat));
}

AsyncStorage.getItem(CLE_SESSION)
  .then((brut) => {
    const stocke = brut ? (JSON.parse(brut) as { token: string; profil: ProfilSession }) : null;
    etat = { token: stocke?.token ?? null, profil: stocke?.profil ?? null, hydrate: true };
    // Session restaurée au démarrage : les données sauvegardées de ce compte reviennent avant le premier appel réseau.
    definirPortee(etat.profil?.id ?? null);
    emettre();
  })
  .catch(() => {
    etat = { ...etat, hydrate: true };
    emettre();
  });

export function tokenCourant() {
  return etat.token;
}

export function ouvrirSession(token: string, profil: ProfilSession) {
  // Rattache le cache au compte (sans effet si c'est le même ; vide la mémoire si on change de compte).
  definirPortee(profil.id);
  etat = { token, profil, hydrate: true };
  emettre();
  AsyncStorage.setItem(CLE_SESSION, JSON.stringify({ token, profil })).catch(() => {});
}

export function mettreAJourProfil(profil: ProfilSession) {
  if (!etat.token) return;
  ouvrirSession(etat.token, profil);
}

export function fermerSession() {
  // Les données du compte quittent la mémoire ET le téléphone : rien ne doit rester pour le suivant.
  viderCache();
  etat = { token: null, profil: null, hydrate: true };
  emettre();
  AsyncStorage.removeItem(CLE_SESSION).catch(() => {});
}

export function useSession() {
  const [courant, setCourant] = useState(etat);
  useEffect(() => {
    abonnes.push(setCourant);
    setCourant(etat);
    return () => {
      abonnes = abonnes.filter((a) => a !== setCourant);
    };
  }, []);
  return courant;
}

/**
 * Identifiant unique de cette installation, associé au compte à l'activation (CU24)
 * et contrôlé à chaque scan (CU17) : il ne change pas tant que l'app n'est pas réinstallée.
 */
/**
 * Description lisible de ce téléphone (marque, modèle, système), envoyée à l'activation (CU24) : elle figure
 * dans le SMS de confirmation et sur la page Comptes de la Scolarité. Rien de secret : ce sont les informations
 * que n'importe quelle application lit, et l'identifiant d'installation reste à part.
 */
export function descriptionAppareil(): string {
  const c = Platform.constants as unknown as Record<string, string | number | undefined>;
  if (Platform.OS === "android") {
    const nom = [c.Brand ?? c.Manufacturer, c.Model].filter(Boolean).join(" ") || "Téléphone Android";
    return `${nom} · Android ${c.Release ?? Platform.Version}`;
  }
  if (Platform.OS === "ios") return `${Constants.deviceName ?? "iPhone"} · iOS ${Platform.Version}`;
  return `Navigateur (${Platform.OS})`;
}

export async function identifiantAppareil(): Promise<string> {
  const existant = await AsyncStorage.getItem(CLE_APPAREIL);
  if (existant) return existant;
  const nouveau = "app-xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
  await AsyncStorage.setItem(CLE_APPAREIL, nouveau);
  return nouveau;
}
