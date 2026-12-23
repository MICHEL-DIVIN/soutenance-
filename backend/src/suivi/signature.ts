import { createHash } from "node:crypto";

/**
 * Signature manuscrite (CU3) : tracé vectoriel capturé au doigt/stylet, jamais une image bitmap. Espace de
 * coordonnées fixe 1000×400. Porte `lib/server/signature-serveur.ts` + `lib/signature.ts` - chaque trait est
 * une suite plate de points « x1, y1, x2, y2, … » (levée de crayon à levée de crayon), **pas** un tableau de
 * paires `[x,y]` : c'est le format que produisent et attendent web (`lib/signature.ts`) et mobile
 * (`mobile/lib/signature.ts`), copies identiques l'une de l'autre - ce fichier doit rester le troisième
 * exemplaire de la même règle, jamais inventer sa propre représentation.
 */
export type SignatureManuscrite = { traits: number[][] };

const LARGEUR_SIGNATURE = 1000;
const HAUTEUR_SIGNATURE = 400;
const TRAITS_MAX = 40;
const POINTS_MAX = 4000;
/** Un point ou un trait de quelques pixels n'est pas une signature : longueur cumulée et étendue minimales. */
const LONGUEUR_MIN = 200;
const ETENDUE_MIN = 90;

/** `null` si la signature est acceptable, sinon un message d'erreur explicite - mêmes règles que côté saisie
 * (web/mobile). Ne fait jamais confiance à la forme du JSON reçu : un client qui envoie n'importe quoi obtient
 * un message de validation, jamais une exception non gérée. */
export function erreurSignature(brut: unknown): string | null {
  const traits = (brut as { traits?: unknown } | null)?.traits;
  if (!Array.isArray(traits) || traits.length === 0) return "La signature est vide.";
  if (traits.length > TRAITS_MAX) return `La signature ne peut pas dépasser ${TRAITS_MAX} traits.`;

  let points = 0;
  let longueur = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const trait of traits) {
    if (!Array.isArray(trait) || trait.length === 0 || trait.length % 2 !== 0) return "La signature est mal formée.";
    for (let i = 0; i < trait.length; i += 2) {
      const x = trait[i];
      const y = trait[i + 1];
      if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return "La signature est mal formée.";
      if (x < 0 || x > LARGEUR_SIGNATURE || y < 0 || y > HAUTEUR_SIGNATURE) return "La signature contient un point hors du cadre.";
      points++;
      if (i > 0) longueur += Math.hypot(x - (trait[i - 2] as number), y - (trait[i - 1] as number));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  if (points > POINTS_MAX) return `La signature ne peut pas dépasser ${POINTS_MAX} points.`;
  if (longueur < LONGUEUR_MIN) return "Le tracé est trop court pour constituer une signature.";
  if (Math.max(maxX - minX, maxY - minY) < ETENDUE_MIN) return "Le tracé est trop petit pour constituer une signature.";
  return null;
}

/** Arrondit toutes les coordonnées à l'entier avant persistance - seuls des nombres dignes de confiance sont conservés. */
export function signatureNettoyee(brut: SignatureManuscrite): SignatureManuscrite {
  return { traits: brut.traits.map((t) => t.map((v) => Math.round(v))) };
}

/**
 * Lie la signature au contenu EXACT de la fiche au moment de la signature : toute modification ultérieure du
 * contenu (dont les lignes « • titre » des contenus notionnels), du rédacteur ou du signataire change ce hash,
 * rendant une falsification détectable sans PKI. `signataireId` = l'enseignant qui a fait la séance et signe.
 */
export function empreinteSignature(
  fiche: { id: string; seanceId: string; redacteurId: string; signataireId: string; contenuTraite: string; remarques: string },
  signature: SignatureManuscrite,
  dateSignature: string,
): string {
  const contenu = JSON.stringify([fiche.id, fiche.seanceId, fiche.redacteurId, fiche.signataireId, fiche.contenuTraite, fiche.remarques, dateSignature, signature.traits]);
  return createHash("sha256").update(contenu).digest("hex");
}

/** Référence lisible : les 12 premiers caractères hexadécimaux, groupés par 4 (ex. `3FA9-12C0-B7D4`). */
export function referenceSignature(empreinte: string | null | undefined): string | null {
  return empreinte ? (empreinte.slice(0, 12).toUpperCase().match(/.{4}/g) ?? []).join("-") : null;
}
