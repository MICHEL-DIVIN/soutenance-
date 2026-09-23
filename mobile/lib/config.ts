import Constants from "expo-constants";

/**
 * Adresse du backend CIRAS (ciras-api, NestJS — plus l'ancienne route Next.js `/api`).
 * Priorité à EXPO_PUBLIC_API_URL ; à défaut, en développement, on réutilise l'IP du poste qui sert le bundle
 * Expo (même machine que `npm run start:dev` dans backend/, port 3001).
 */
function adresseApi(): string {
  const explicite = process.env.EXPO_PUBLIC_API_URL;
  if (explicite) return explicite.replace(/\/$/, "");
  const hote = Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${hote ?? "localhost"}:3001`;
}

export const API_URL = adresseApi();
