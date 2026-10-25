/** Empaquette le vrai content-type À L'INTÉRIEUR du contenu chiffré (préfixe `longueur(1) || type || octets`) :
 * le bucket ne voit jamais rien de significatif, ni le contenu ni le type réel du fichier — contrairement au
 * `Content-Type` HTTP de l'upload, que Supabase Storage renvoie tel quel à la lecture. */
export function empaqueterAvecType(contentType: string, contenu: Buffer): Buffer {
  const typeOctets = Buffer.from(contentType, "utf8");
  if (typeOctets.length > 255) throw new Error("Content-type trop long à empaqueter (max 255 octets).");
  return Buffer.concat([Buffer.from([typeOctets.length]), typeOctets, contenu]);
}

export function depaqueterAvecType(charge: Buffer): { contenu: Buffer; contentType: string } {
  const longueur = charge[0];
  return { contentType: charge.subarray(1, 1 + longueur).toString("utf8"), contenu: charge.subarray(1 + longueur) };
}
