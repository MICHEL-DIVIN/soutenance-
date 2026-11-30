import { createHash } from "node:crypto";

/** Description courte d'un navigateur d'après son en-tête User-Agent : « Chrome sur Windows ». Volontairement
 * grossière : une mise à jour du navigateur ne doit pas passer pour un nouvel appareil. */
export function decrireNavigateur(userAgent: string | undefined): string {
  const ua = userAgent ?? "";
  const navigateur = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : null;
  const systeme = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iOS/.test(ua)
      ? "iPhone ou iPad"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  if (navigateur && systeme) return `${navigateur} sur ${systeme}`;
  return navigateur ?? systeme ?? "Appareil inconnu";
}

/** Appareil d'une connexion : l'application mobile fournit son identifiant d'installation et sa description ;
 * sinon (site web), on s'en tient au navigateur et au système. Seule l'empreinte de la clé est conservée. */
export function appareilDeConnexion(entree: { identifiantAppareil?: string; appareilDecrit?: string; userAgent?: string }): { empreinte: string; description: string } {
  const cle = entree.identifiantAppareil ? `app:${entree.identifiantAppareil}` : `web:${decrireNavigateur(entree.userAgent)}`;
  const description = entree.appareilDecrit?.trim() || decrireNavigateur(entree.userAgent);
  return { empreinte: createHash("sha256").update(cle).digest("hex"), description };
}
