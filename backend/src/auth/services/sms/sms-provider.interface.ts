export type ResultatTransmission = { ok: true; idExterne: string | null } | { ok: false; erreur: string; definitif: boolean };

/** Port implémenté par chaque fournisseur SMS réel - voir `GesflowProvider`, `TwilioProvider`, `AfricasTalkingProvider`.
 * `reference` = identifiant de l'envoi, stable d'une tentative à l'autre : un fournisseur qui le sait (Gesflow) s'en
 * sert de clé d'idempotence pour qu'une reprise ne crée pas de doublon ; les autres l'ignorent. */
export interface SmsProvider {
  envoyer(destinataire: string, message: string, reference?: string): Promise<ResultatTransmission>;
}

export const SMS_PROVIDER = Symbol("SMS_PROVIDER");
