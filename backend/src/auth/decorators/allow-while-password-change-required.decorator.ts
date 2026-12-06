import { SetMetadata } from "@nestjs/common";

/**
 * Porte `PERMISES_AVANT_CHANGEMENT` de `lib/server/facade.ts` : tant que `motDePasseAChanger` est vrai, TOUTES
 * les routes sont refusées (code `MOT_DE_PASSE_A_CHANGER`) sauf celles marquées explicitement ici - une liste
 * blanche à défaut-refus, plus sûre que l'ancienne liste blanche implicite. N'utiliser que sur
 * `GET auth/moi`, `POST auth/mot-de-passe`, `POST auth/deconnexion`.
 */
export const ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED_KEY = "allowWhilePasswordChangeRequired";
export const AllowWhilePasswordChangeRequired = () => SetMetadata(ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED_KEY, true);
