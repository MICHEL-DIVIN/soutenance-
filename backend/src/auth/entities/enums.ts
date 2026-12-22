export const CLIENT_SESSION = ["web", "mobile"] as const;
export type ClientSession = (typeof CLIENT_SESSION)[number];

/** `activation` : code remis par la scolarité à l'étudiant dont le dossier n'a pas de date de naissance. */
export const OBJET_CODE = ["reinitialisation", "telephone", "activation"] as const;
export type ObjetCode = (typeof OBJET_CODE)[number];
