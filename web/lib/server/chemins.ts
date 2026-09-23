import path from "node:path";

// CIRAS_DONNEES permet de pointer l'API vers un autre dossier (essais, seconde instance) sans toucher à la base de démonstration.
export const DOSSIER_DONNEES = process.env.CIRAS_DONNEES ? path.resolve(process.env.CIRAS_DONNEES) : path.join(process.cwd(), "data");
export const DOSSIER_JUSTIFICATIFS = path.join(DOSSIER_DONNEES, "justificatifs");
export const FICHIER_BASE = path.join(DOSSIER_DONNEES, "ciras-db.json");
