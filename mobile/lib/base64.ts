/** Encodage/décodage base64url en JS pur — aucune dépendance à `Buffer` (absent par défaut sur Hermes),
 * partagé entre `qrHorsLigne.ts` (génération du QR hors ligne) et `chiffrementLocal.ts` (chiffrement du
 * stockage local). Validé par un aller-retour contre `Buffer.from(...).toString("base64url")` côté Node lors
 * de l'implémentation. */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INVERSE = new Map(ALPHABET.split("").map((c, i) => [c, i]));

export function octetsVersBase64Url(octets: Uint8Array): string {
  let resultat = "";
  for (let i = 0; i < octets.length; i += 3) {
    const b0 = octets[i];
    const b1 = octets[i + 1];
    const b2 = octets[i + 2];
    resultat += ALPHABET[b0 >> 2];
    resultat += ALPHABET[((b0 & 0x03) << 4) | (b1 === undefined ? 0 : b1 >> 4)];
    if (b1 !== undefined) resultat += ALPHABET[((b1 & 0x0f) << 2) | (b2 === undefined ? 0 : b2 >> 6)];
    if (b2 !== undefined) resultat += ALPHABET[b2 & 0x3f];
  }
  return resultat;
}

export function base64UrlVersOctets(texte: string): Uint8Array {
  const sortie: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const car of texte) {
    const valeur = INVERSE.get(car);
    if (valeur === undefined) throw new Error(`base64url invalide : caractère "${car}" inattendu.`);
    buffer = (buffer << 6) | valeur;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      sortie.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(sortie);
}
