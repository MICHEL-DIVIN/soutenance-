import type { ReponseSms } from "@/lib/api-types";
import { Alerte } from "@/components/ui/Kit";

/**
 * Dit à l'utilisateur ce qu'est devenu le SMS qu'il vient de provoquer. Le contenu du message (code de vérification,
 * mot de passe temporaire) n'est jamais affiché : il n'existe que sur le téléphone du destinataire.
 */
export function StatutSms({ sms }: { sms: ReponseSms["sms"] | undefined | null }) {
  if (!sms) return null;
  if (sms.statut === "sans_telephone") {
    return <Alerte ton="warning">Aucun numéro de téléphone : remettez le matricule à l&apos;étudiant en main propre. Le numéro pourra être complété dans son dossier.</Alerte>;
  }
  if (sms.statut === "envoye") return <Alerte ton="success">SMS envoyé au {sms.destinataire}.</Alerte>;
  if (sms.statut === "en_attente") {
    return <Alerte ton="info">SMS en cours d&apos;envoi au {sms.destinataire}. En cas de coupure du fournisseur, l&apos;envoi est retenté automatiquement.</Alerte>;
  }
  if (sms.statut === "non_configure") {
    return <Alerte ton="warning">Aucune passerelle SMS n&apos;est configurée sur ce serveur : le SMS n&apos;est pas parti (voir .env.example).</Alerte>;
  }
  return <Alerte>Le SMS n&apos;a pas pu être envoyé{sms.erreur ? ` : ${sms.erreur}` : ""}.</Alerte>;
}
