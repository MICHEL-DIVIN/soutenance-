/**
 * Écrans d'erreur : une erreur n'est plus un simple message, mais une « nature » qui décide de l'illustration, du
 * titre, de l'explication, des conseils et des actions proposées. Le même catalogue existe côté web
 * (`web/lib/erreurs.ts`) : garder les deux textes alignés.
 */
import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type NatureErreur = "reseau" | "indisponible" | "serveur" | "session" | "interdit" | "introuvable" | "requete" | "inattendue";

export type ContenuErreur = {
  etiquette: string;
  titre: string;
  texte: string;
  conseils: string[];
  ton: "danger" | "warning" | "primary";
  icone: ComponentProps<typeof Ionicons>["name"];
};

export const CONTENUS: Record<NatureErreur, ContenuErreur> = {
  reseau: {
    etiquette: "Hors ligne",
    titre: "Pas de connexion internet",
    texte: "eduKa n'arrive pas à joindre le serveur. Votre téléphone semble hors ligne, ou le réseau est trop faible pour le moment.",
    conseils: [
      "Vérifiez que le Wi-Fi ou les données mobiles sont activés.",
      "Le scan du QR continue sans réseau : vos présences seront envoyées au retour de la connexion.",
      "Tirez l'écran vers le bas ou touchez « Réessayer ».",
    ],
    ton: "warning",
    icone: "cloud-offline-outline",
  },
  indisponible: {
    etiquette: "Erreur 503",
    titre: "Service momentanément indisponible",
    texte: "Le serveur d'eduKa redémarre ou est en maintenance. Cela ne dure généralement qu'une minute.",
    conseils: ["Patientez quelques instants, puis réessayez.", "Vos données sont en sécurité : rien n'a été perdu."],
    ton: "warning",
    icone: "construct-outline",
  },
  serveur: {
    etiquette: "Erreur 500",
    titre: "Le serveur a rencontré un problème",
    texte: "Votre demande n'a pas pu aboutir à cause d'une erreur de notre côté. L'incident a été enregistré.",
    conseils: ["Réessayez dans quelques instants.", "Si le problème persiste, partagez le rapport avec la Scolarité."],
    ton: "danger",
    icone: "server-outline",
  },
  session: {
    etiquette: "Session expirée",
    titre: "Votre session a expiré",
    texte: "Pour protéger votre compte, vous avez été déconnecté. Reconnectez-vous pour reprendre là où vous en étiez.",
    conseils: ["Reconnectez-vous avec votre identifiant et votre mot de passe."],
    ton: "primary",
    icone: "lock-closed-outline",
  },
  interdit: {
    etiquette: "Erreur 403",
    titre: "Accès non autorisé",
    texte: "Votre profil ne permet pas d'ouvrir cet écran ou de faire cette action.",
    conseils: ["Revenez à l'accueil.", "Si vous pensez que c'est une erreur, adressez-vous à la Scolarité."],
    ton: "danger",
    icone: "shield-outline",
  },
  introuvable: {
    etiquette: "Erreur 404",
    titre: "Élément introuvable",
    texte: "Ce que vous cherchez n'existe pas ou n'existe plus : il a peut-être été supprimé ou déplacé.",
    conseils: ["Revenez à l'écran précédent et actualisez la liste."],
    ton: "primary",
    icone: "search-outline",
  },
  requete: {
    etiquette: "Action impossible",
    titre: "Cette action n'a pas pu aboutir",
    texte: "Le serveur a refusé la demande.",
    conseils: ["Corrigez les informations indiquées, puis réessayez."],
    ton: "warning",
    icone: "document-text-outline",
  },
  inattendue: {
    etiquette: "Erreur inattendue",
    titre: "Quelque chose s'est mal passé",
    texte: "Cet écran n'a pas pu s'afficher correctement. L'incident a été signalé à l'équipe technique.",
    conseils: ["Réessayez : la plupart de ces erreurs sont passagères.", "Si le problème persiste, partagez le rapport avec la Scolarité."],
    ton: "danger",
    icone: "bug-outline",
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
