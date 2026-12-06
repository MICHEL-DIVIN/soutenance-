/**
 * Détection du type réel d'un fichier par ses octets magiques - ne fait jamais confiance au seul
 * `Content-Type` déclaré par le client (voir le plan de sécurité : « liste blanche MIME renforcée par une
 * vraie lecture des octets »).
 */
const SIGNATURES: [string, number[]][] = [
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]], // %PDF
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
];

export function detecterTypeReel(buffer: Buffer): string | null {
  for (const [type, signature] of SIGNATURES) {
    if (signature.every((octet, i) => buffer[i] === octet)) return type;
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export const EXTENSIONS_PAR_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const TAILLE_MAX_JUSTIFICATIF = 5 * 1024 * 1024; // 5 Mo par pièce, identique à l'original
/** Nombre de pièces (photos ou PDF) d'un même justificatif. */
export const NB_MAX_PIECES = 5;
