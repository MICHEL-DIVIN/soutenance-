import { createHash } from "node:crypto";
import type { FicheDeCours } from "@/lib/domain";
import { HAUTEUR_SIGNATURE, LARGEUR_SIGNATURE, type SignatureManuscrite } from "@/lib/signature";

/**
 * Empreinte qui lie la signature au contenu signé, comme une signature au bas d'une page : toute modification ultérieure de
 * la fiche (contenu, chapitres, date) ou du tracé donnerait une autre empreinte. Conservée en entier, affichée en abrégé.
 */
export function empreinteSignature(fiche: Pick<FicheDeCours, "id" | "seanceId" | "signataireId" | "contenuTraite" | "remarques" | "chapitreIds" | "dateSignature">, signature: SignatureManuscrite): string {
  const contenu = JSON.stringify([fiche.id, fiche.seanceId, fiche.signataireId, fiche.contenuTraite, fiche.remarques, [...fiche.chapitreIds].sort(), fiche.dateSignature, signature.traits]);
  return createHash("sha256").update(contenu).digest("hex");
}

/** Référence lisible à porter sous la signature : « 3FA9-12C0-B7D4 ». */
export function referenceSignature(empreinte: string | null | undefined): string | null {
  return empreinte ? (empreinte.slice(0, 12).toUpperCase().match(/.{4}/g) ?? []).join("-") : null;
}

/** Tracé reconstruit à partir des seuls nombres reçus (arrondis) : rien d'autre du corps de la requête n'est conservé. */
export function signatureNettoyee(brut: SignatureManuscrite): SignatureManuscrite {
  return { traits: brut.traits.map((t) => t.map((v) => Math.round(v))) };
}

/**
 * Signature de démonstration pour les fiches déjà signées des données d'essai : une initiale bouclée, un paraphe ondulé et un
 * soulignement, différents d'un enseignant à l'autre (graine = identifiant de l'enseignant).
 */
export function signatureDemo(graine: string): SignatureManuscrite {
  let s = 2166136261;
  for (const c of graine) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
  const hasard = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const borne = (v: number, max: number) => Math.max(4, Math.min(max - 4, Math.round(v)));
  const cx = 110 + hasard() * 40;
  const rayonX = 50 + hasard() * 30;
  const rayonY = 95 + hasard() * 40;
  const boucle: number[] = [];
  for (let a = 0; a <= Math.PI * (2.2 + hasard() * 0.4); a += 0.18) {
    boucle.push(borne(cx + Math.cos(a + 1.1) * rayonX * (1 + a * 0.05), LARGEUR_SIGNATURE), borne(200 + Math.sin(a + 1.1) * rayonY, HAUTEUR_SIGNATURE));
  }
  const ondes = 3 + Math.floor(hasard() * 3);
  const phase = hasard() * 6;
  const paraphe: number[] = [];
  for (let t = 0; t <= 1; t += 0.02) {
    paraphe.push(borne(cx + 40 + t * (620 + hasard() * 60), LARGEUR_SIGNATURE), borne(210 + Math.sin(t * Math.PI * 2 * ondes + phase) * 70 * (1 - t * 0.55) + (hasard() - 0.5) * 6, HAUTEUR_SIGNATURE));
  }
  const souligne: number[] = [];
  const y0 = 300 + hasard() * 30;
  for (let t = 0; t <= 1; t += 0.05) souligne.push(borne(140 + t * 720, LARGEUR_SIGNATURE), borne(y0 - t * 25 + Math.sin(t * 5) * 6, HAUTEUR_SIGNATURE));
  return { traits: [boucle, paraphe, souligne] };
}
