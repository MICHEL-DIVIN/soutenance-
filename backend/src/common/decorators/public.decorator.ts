import { SetMetadata } from "@nestjs/common";

/**
 * Marque une route comme accessible sans authentification (équivalent du `public: true` porté par chaque
 * entrée de `ROUTES[]` dans `lib/server/facade.ts`). Utilisé par `SessionAuthGuard` (ajouté en Phase 1) pour
 * savoir quelles routes laisser passer sans résoudre de session - ex. connexion, activation, mot de passe oublié.
 */
export const IS_PUBLIC_KEY = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
