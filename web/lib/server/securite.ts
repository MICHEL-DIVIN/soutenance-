import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";

export function hacherMotDePasse(motDePasse: string): string {
  const sel = randomBytes(16).toString("hex");
  const hash = scryptSync(motDePasse, sel, 32).toString("hex");
  return `${sel}:${hash}`;
}

export function verifierMotDePasse(motDePasse: string, stocke: string | null): boolean {
  if (!stocke) return false;
  const [sel, hash] = stocke.split(":");
  if (!sel || !hash) return false;
  const attendu = Buffer.from(hash, "hex");
  const calcule = scryptSync(motDePasse, sel, attendu.length);
  return timingSafeEqual(attendu, calcule);
}

export function nouveauJeton(): string {
  return randomBytes(32).toString("base64url");
}

export function nouvelId(prefixe: string): string {
  return `${prefixe}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function codeUsageUnique(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function codeQR(): string {
  return randomBytes(12).toString("base64url");
}

/** Politique minimale de robustesse (CU25, CU26, CU24). */
export function erreurRobustesse(motDePasse: string): string | null {
  if (motDePasse.length < 8) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (!/[A-Za-z]/.test(motDePasse) || !/\d/.test(motDePasse)) {
    return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
  }
  return null;
}

// Forme canonique « +242XXXXXXXXX » : la règle congolaise vit dans `lib/telephone.ts`, partagée avec les formulaires.
export { normaliserTelephone } from "../telephone";
