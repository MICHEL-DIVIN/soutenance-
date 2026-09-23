export type ResultatTransmission = { ok: true; idExterne: string | null } | { ok: false; erreur: string; definitif: boolean };

/** Port implémenté par chaque fournisseur SMS réel — voir `TwilioProvider`/`AfricasTalkingProvider`. */
export interface SmsProvider {
  envoyer(destinataire: string, message: string): Promise<ResultatTransmission>;
}

export const SMS_PROVIDER = Symbol("SMS_PROVIDER");
