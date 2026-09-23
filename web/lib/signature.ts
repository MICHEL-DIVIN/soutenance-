// Signature manuscrite (CU7) : le tracé du doigt ou du stylet, conservé sous forme de traits vectoriels dans un repère
// fixe de 1000 × 400 unités. Module sans dépendance, partagé par le serveur (validation) et le web ; l'application mobile,
// projet Expo séparé, en garde une copie identique (mobile/lib/signature.ts).

export const LARGEUR_SIGNATURE = 1000;
export const HAUTEUR_SIGNATURE = 400;

/** Chaque trait est une suite de points « x1, y1, x2, y2, … » levée de crayon à levée de crayon. */
export type SignatureManuscrite = { traits: number[][] };

const TRAITS_MAX = 40;
const POINTS_MAX = 4000;
/** Un point ou un trait de quelques pixels n'est pas une signature : longueur cumulée et étendue minimales. */
const LONGUEUR_MIN = 200;
const ETENDUE_MIN = 90;

/** Message d'erreur si le tracé n'est pas une signature recevable, sinon null (mêmes règles côté serveur et côté saisie). */
export function erreurSignature(brut: unknown): string | null {
  const traits = (brut as { traits?: unknown } | null)?.traits;
  if (!Array.isArray(traits) || traits.length === 0) return "Signez dans le cadre avant de valider.";
  if (traits.length > TRAITS_MAX) return "Signature trop complexe : effacez et recommencez.";
  let points = 0;
  let longueur = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const trait of traits) {
    if (!Array.isArray(trait) || trait.length === 0 || trait.length % 2 !== 0) return "Tracé de signature invalide.";
    for (let i = 0; i < trait.length; i += 2) {
      const x = trait[i];
      const y = trait[i + 1];
      if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return "Tracé de signature invalide.";
      if (x < 0 || x > LARGEUR_SIGNATURE || y < 0 || y > HAUTEUR_SIGNATURE) return "Tracé de signature hors du cadre.";
      points++;
      if (i > 0) longueur += Math.hypot(x - (trait[i - 2] as number), y - (trait[i - 1] as number));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (points > POINTS_MAX) return "Signature trop complexe : effacez et recommencez.";
  if (longueur < LONGUEUR_MIN || Math.max(maxX - minX, maxY - minY) < ETENDUE_MIN) return "Signature trop courte : signez comme sur papier.";
  return null;
}

/** Chemin SVG lissé (courbes passant par les milieux des segments) : même rendu à l'écran de saisie et à l'affichage. */
export function cheminSvg(traits: number[][]): string {
  return traits
    .map((t) => {
      const n = t.length / 2;
      if (n === 0) return "";
      if (n === 1) return `M${t[0]} ${t[1]}l0.01 0`;
      let d = `M${t[0]} ${t[1]}`;
      for (let i = 1; i < n - 1; i++) {
        d += `Q${t[2 * i]} ${t[2 * i + 1]} ${(t[2 * i] + t[2 * i + 2]) / 2} ${(t[2 * i + 1] + t[2 * i + 3]) / 2}`;
      }
      return `${d}L${t[2 * n - 2]} ${t[2 * n - 1]}`;
    })
    .join("");
}
