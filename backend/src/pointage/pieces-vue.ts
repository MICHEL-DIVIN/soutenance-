import type { PieceJustificatifEntity } from "./entities/piece-justificatif.entity.js";

/**
 * Ce que les clients voient des pièces d'un justificatif : `fichiers` (une entrée par pièce, dans l'ordre de
 * dépôt) et `fichierJustificatif`, l'ancien champ à pièce unique — conservé pour les applications déjà installées,
 * qui ne connaissent pas `fichiers`. Toujours des chemins de l'API, jamais une adresse de stockage.
 */
export function vuePieces(presenceId: string, pieces: PieceJustificatifEntity[] | undefined) {
  const triees = [...(pieces ?? [])].sort((a, b) => a.ordre - b.ordre);
  return {
    fichierJustificatif: triees.length ? `fichiers/justificatifs/${presenceId}` : null,
    fichiers: triees.map((p) => ({ id: p.id, url: `fichiers/justificatifs/${presenceId}/${p.id}` })),
  };
}
