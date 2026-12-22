/**
 * Écrans d'erreur : une erreur n'est plus un simple message, mais une « nature » qui décide de l'illustration, du
 * titre, de l'explication, des conseils et des actions proposées. Le même catalogue existe côté mobile
 * (`mobile/lib/erreurs.ts`) : garder les deux textes alignés.
 */

export type NatureErreur =
  | "reseau"
  | "indisponible"
  | "serveur"
  | "session"
  | "interdit"
  | "introuvable"
  | "requete"
  | "inattendue";

export type ContenuErreur = {
  /** Petit libellé au-dessus du titre : « Erreur 404 », « Hors ligne »… */
  etiquette: string;
  titre: string;
  texte: string;
  /** « Que pouvez-vous faire ? » : deux ou trois gestes simples, jamais de jargon technique. */
  conseils: string[];
  /** Ton de l'illustration et de l'étiquette. */
  ton: "danger" | "warning" | "accent";
};

export const CONTENUS: Record<NatureErreur, ContenuErreur> = {
  reseau: {
    etiquette: "Hors ligne",
    titre: "Pas de connexion internet",
    texte: "eduKa n'arrive pas à joindre le serveur. Votre appareil semble hors ligne, ou le réseau est trop faible pour le moment.",
    conseils: [
      "Vérifiez que le Wi-Fi ou les données mobiles sont activés.",
      "Rapprochez-vous d'un point d'accès si le signal est faible.",
      "Réessayez : la page se rechargera dès que la connexion reviendra.",
    ],
    ton: "warning",
  },
  indisponible: {
    etiquette: "Erreur 503",
    titre: "Service momentanément indisponible",
    texte: "Le serveur d'eduKa redémarre ou est en maintenance. Cela ne dure généralement qu'une minute.",
    conseils: [
      "Patientez quelques instants, puis réessayez.",
      "Vos données sont en sécurité : rien n'a été perdu.",
    ],
    ton: "warning",
  },
  serveur: {
    etiquette: "Erreur 500",
    titre: "Le serveur a rencontré un problème",
    texte: "Votre demande n'a pas pu aboutir à cause d'une erreur de notre côté. L'incident a été enregistré.",
    conseils: [
      "Réessayez dans quelques instants.",
      "Si le problème persiste, contactez la Scolarité en indiquant la référence ci-dessous.",
    ],
    ton: "danger",
  },
  session: {
    etiquette: "Session expirée",
    titre: "Votre session a expiré",
    texte: "Pour protéger votre compte, vous avez été déconnecté. Reconnectez-vous pour reprendre là où vous en étiez.",
    conseils: [
      "Reconnectez-vous avec votre identifiant et votre mot de passe.",
      "Une session dure 7 jours ; changer de mot de passe ferme toutes les sessions.",
    ],
    ton: "accent",
  },
  interdit: {
    etiquette: "Erreur 403",
    titre: "Accès non autorisé",
    texte: "Votre profil ne permet pas d'ouvrir cette page ou de faire cette action.",
    conseils: [
      "Revenez à votre espace et utilisez le menu.",
      "Si vous pensez que c'est une erreur, adressez-vous à la division des affaires pédagogiques ou à la division de la scolarité et des examens.",
    ],
    ton: "danger",
  },
  introuvable: {
    etiquette: "Erreur 404",
    titre: "Page introuvable",
    texte: "Ce que vous cherchez n'existe pas ou n'existe plus : l'élément a peut-être été supprimé, ou le lien est incorrect.",
    conseils: [
      "Vérifiez l'adresse si vous l'avez saisie à la main.",
      "Revenez à l'accueil de votre espace et utilisez le menu.",
    ],
    ton: "accent",
  },
  requete: {
    etiquette: "Action impossible",
    titre: "Cette action n'a pas pu aboutir",
    texte: "Le serveur a refusé la demande.",
    conseils: ["Corrigez les informations indiquées, puis réessayez."],
    ton: "warning",
  },
  inattendue: {
    etiquette: "Erreur inattendue",
    titre: "Quelque chose s'est mal passé",
    texte: "Cette page n'a pas pu s'afficher correctement. L'incident est conservé pour l'équipe technique.",
    conseils: [
      "Réessayez : la plupart de ces erreurs sont passagères.",
      "Si le problème persiste, contactez la Scolarité en indiquant la référence ci-dessous.",
    ],
    ton: "danger",
  },
};

/** Statut HTTP et code renvoyés par l'API → nature de l'erreur. `statut` 0 = aucune réponse (réseau). */
export function natureDepuisStatut(statut: number | undefined, code?: string): NatureErreur {
  if (statut === undefined) return "inattendue";
  if (statut === 0 || code === "RESEAU") return "reseau";
  if (statut === 401) return "session";
  if (statut === 403) return "interdit";
  if (statut === 404) return "introuvable";
  if ([502, 503, 504].includes(statut)) return "indisponible";
  if (statut >= 500) return "serveur";
  if (statut >= 400) return "requete";
  return "inattendue";
}

/** Référence courte à donner au support : horodatage lisible, sans aucune donnée personnelle. */
export function referenceErreur(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `EDK-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}
