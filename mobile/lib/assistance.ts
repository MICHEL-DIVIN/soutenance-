import type { Role } from "./types";

/** Textes des pages d'assistance (Aide & support, Confidentialité, À propos), selon le rôle du compte connecté. */
export type PageAssistance = "aide" | "confidentialite" | "apropos";

export const TITRES_ASSISTANCE: Record<PageAssistance, string> = {
  aide: "Aide & support",
  confidentialite: "Confidentialité",
  apropos: "À propos",
};

const TEXTES_ENSEIGNANT: Record<PageAssistance, string> = {
  aide: "Pour toute question sur votre emploi du temps, vos affectations ou l'utilisation de l'application, contactez la division des affaires pédagogiques. eduKa Enseignant sert à animer vos séances (appel par QR code, saisie manuelle de secours), à signer les fiches de cours et à suivre l'assiduité et la progression de vos UE : l'organisation de l'enseignement (créneaux, salles, remplacements) reste décidée par la division des affaires pédagogiques.",
  confidentialite:
    "eduKa Enseignant se connecte à la plateforme CIRAS de votre établissement : vos séances, les présences saisies et vos signatures sont enregistrées sur le serveur de l'établissement, pas sur ce téléphone. Vous n'accédez qu'aux séances dont vous êtes titulaire ou remplaçant désigné. Seule votre photo de profil reste locale à cet appareil.",
  apropos:
    "eduKa Enseignant.\n\nApplication qui donne à chaque enseignant un accès direct à ses séances, au pointage par QR code dynamique, à la signature des fiches de cours et au suivi de l'assiduité et de la progression de ses UE.",
};

const TEXTES_ETUDIANT: Record<PageAssistance, string> = {
  aide: "Pour toute question sur votre emploi du temps, vos absences ou l'utilisation de l'application, contactez le secrétariat de la Scolarité de votre établissement. eduKa Étudiant est un outil de consultation : les décisions (validation d'une absence, changement d'emploi du temps) restent prises par l'administration.",
  confidentialite:
    "eduKa Étudiant se connecte à la plateforme CIRAS de votre établissement : votre emploi du temps, vos présences et vos justificatifs sont enregistrés sur le serveur de l'établissement, pas seulement sur ce téléphone. Seule votre photo de profil reste locale à cet appareil.",
  apropos:
    "eduKa Étudiant.\n\nApplication qui donne à chaque étudiant un accès direct à son emploi du temps, à son assiduité par matière, à ses justifications d'absence et à la validation de sa présence par QR code.",
};

export function texteAssistance(page: PageAssistance, role: Role | undefined): string {
  return (role === "enseignant" ? TEXTES_ENSEIGNANT : TEXTES_ETUDIANT)[page];
}
