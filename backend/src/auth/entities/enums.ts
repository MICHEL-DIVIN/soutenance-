export const CLIENT_SESSION = ["web", "mobile"] as const;
export type ClientSession = (typeof CLIENT_SESSION)[number];

export const OBJET_CODE = ["reinitialisation", "telephone"] as const;
export type ObjetCode = (typeof OBJET_CODE)[number];
