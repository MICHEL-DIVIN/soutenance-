/**
 * Fuseau horaire de l'établissement — à importer EN PREMIER par chaque point d'entrée (serveur, seeds).
 *
 * Toutes les heures du métier (créneaux, séances, QR, clôture automatique) sont des heures murales locales
 * combinées en `Date` locale (`combinerDateHeure`). Sans fuseau fixé, elles prenaient celui de la machine :
 * UTC sur Render, d'où une séance de 08:00 vue comme 09:00 à Brazzaville (démarrage, QR et clôture décalés
 * d'une heure). `TZ` déjà défini par l'hébergeur garde la priorité ; sinon `CIRAS_FUSEAU`, sinon Brazzaville.
 */
process.env.TZ = process.env.TZ || process.env.CIRAS_FUSEAU || "Africa/Brazzaville";

export const FUSEAU = process.env.TZ;
