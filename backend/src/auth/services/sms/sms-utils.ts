import { normaliserTelephone } from "../../securite.js";

/** Porte `versE164` de `lib/server/passerelle-sms.ts` : normalise, préfixe `+` si absent, `null` si invalide. */
export function versE164(contact: string): string | null {
  // Un numéro national congolais (« 061234567 ») reçoit l'indicatif +242 au lieu d'un « + » qui le rendrait faux.
  const nettoye = normaliserTelephone(contact).replace(/^00/, "+");
  const e164 = nettoye.startsWith("+") ? nettoye : `+${nettoye}`;
  return /^\+\d{9,15}$/.test(e164) ? e164 : null;
}

/**
 * Liste d'autorisation facultative (`CIRAS_SMS_DESTINATAIRES_AUTORISES`) : tant qu'elle est renseignée, aucun
 * SMS ne part vers un numéro qui n'y figure pas (démonstration - les numéros de parents du seed sont fictifs
 * mais pourraient correspondre à de vraies personnes).
 */
export function numeroAutorise(numero: string, listeAutorisee: string | undefined): boolean {
  const liste = listeAutorisee
    ?.split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (!liste || liste.length === 0) return true;
  return liste.some((prefixe) => numero.startsWith(prefixe));
}
