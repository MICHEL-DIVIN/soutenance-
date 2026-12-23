"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Joyride, type EventData, type Step } from "react-joyride";
import type { ProfilSession, Role } from "@/lib/domain";
import { navigationPour } from "@/lib/nav-config";

/**
 * Visite guidée (react-joyride) : à la première connexion dans un espace, une suite de bulles montre chaque page du
 * menu et les boutons de l'en-tête, en français simple. Le bouton « ? » de l'en-tête la relance à tout moment.
 *
 * Les étapes sont calculées AU LANCEMENT à partir de ce qui est réellement affiché : un élément absent ou hors de
 * l'écran (menu latéral replié sur téléphone, recherche masquée sur petit écran, bouton d'export absent de la page)
 * est simplement sauté, plutôt que de bloquer la visite sur une cible introuvable.
 */

const VERT = "#0b7a47";

/** Ce que chaque page permet, dit simplement (repris des descriptions des pages elles-mêmes). */
const AIDE_PAGE: Record<string, string> = {
  "/etudiant/emploi-du-temps": "Vos cours de la semaine : horaires, salles et enseignants. Un cours annulé ou remplacé y apparaît aussitôt.",
  "/etudiant/presences": "Votre historique de présence, séance par séance. Touchez une absence non justifiée pour envoyer un justificatif.",
  "/etudiant/cahier-de-texte": "Ce qui a vraiment été fait en cours, séance par séance, tel que validé par vos enseignants.",
  "/etudiant/fiches-de-cours": "En tant que délégué, vous décrivez ici ce qui a été traité à chaque séance. L'enseignant relit puis signe votre fiche.",
  "/enseignant/seances": "Vos classes : choisissez-en une pour lancer l'appel du jour (QR code de présence) et suivre son assiduité et sa progression.",
  "/enseignant/emploi-du-temps": "Vos créneaux de la semaine, classe par classe.",
  "/enseignant/fiches": "Les fiches de cours rédigées par les délégués. Vous les signez, ou les contestez si le contenu est inexact.",
  "/enseignant/progression": "Pour chaque ECUE que vous assurez : les contenus notionnels prévus comparés à ceux réellement traités.",
  "/enseignant/assiduite": "La présence de vos étudiants sur les séances que vous avez assurées. Vous pouvez l'exporter.",
  "/scolarite/tableau-de-bord": "Les chiffres de l'assiduité : taux de présence, absences, classes et cours à surveiller.",
  "/scolarite/etudiants": "Inscrire les étudiants (un par un ou en important la liste) et ouvrir le dossier de chacun : photo, parents, présences.",
  "/scolarite/justificatifs": "Les justificatifs d'absence envoyés par les étudiants. Vous les acceptez ou les refusez.",
  "/scolarite/bureaux": "Les délégués de chaque classe. C'est le délégué qui rédige les fiches de cours.",
  "/scolarite/comptes": "Les comptes des étudiants : suspendre, réactiver, remettre un code d'activation, ou associer un nouveau téléphone quand un étudiant en change.",
  "/scolarite/classes-salles": "Les classes et les salles de l'établissement : vous les créez, la division des affaires pédagogiques les utilise pour l'emploi du temps.",
  "/administration/comptes": "Tous les comptes de l'école : créer ceux du personnel, attribuer un rôle, suspendre un accès, fermer des sessions ou réinitialiser un mot de passe.",
  "/administration/journal": "Qui a fait quoi, et quand : chaque action sensible y est inscrite. Personne ne peut la modifier ni l'effacer.",
  "/administration/parametres": "Les réglages de la plateforme : position du campus pour le pointage, nom d'expéditeur des SMS.",
  "/administration/surveillance": "L'état du serveur, de la base de données, de la file des SMS et des traitements automatiques.",
  "/administration/sauvegarde": "Télécharger une sauvegarde complète des données ou l’une des sauvegardes automatiques de la nuit, et archiver une année académique terminée.",
  "/direction/tableau-de-bord": "Les chiffres de l'assiduité pour piloter l'école, en consultation seule.",
  "/direction/avancement": "Où en est chaque programme : les contenus notionnels prévus comparés aux fiches de cours signées.",
  "/direction/structure": "L'organisation LMD de l'école : cycles, filières, parcours et niveaux couverts ; les classes et les salles, créées par la scolarité, y sont consultables.",
  "/direction/ues": "Les UE d'un parcours et d'un semestre, les ECUE qu'elles regroupent, leurs contenus notionnels et l'enseignant titulaire de chaque ECUE.",
  "/direction/calendrier-academique": "L'année, les dates de ses semestres et leur publication, puis les grandes dates : congés, examens, soutenances…",
  "/direction/emploi-du-temps": "Construire l'emploi du temps de chaque classe au brouillon, puis le publier en une fois.",
  "/direction/seances": "Agir sur une séance précise : l'annuler, changer de salle ou désigner un remplaçant.",
  "/direction/enseignants": "Les enseignants : ECUE assurés, charge horaire et disponibilités. Leurs comptes sont créés par l'administrateur.",
};

const BIENVENUE: Record<Role, string> = {
  etudiant: "Ici, vous retrouvez votre emploi du temps, vos présences et ce qui a été fait en cours.",
  enseignant: "Ici, vous démarrez vos séances, faites l'appel par QR code et signez les fiches de cours.",
  scolarite: "Ici, vous suivez l'assiduité, traitez les justificatifs et tenez le dossier des étudiants.",
  direction: "Ici, vous organisez l'emploi du temps et suivez l'avancement des programmes.",
  administrateur: "Ici, vous gérez les comptes, les droits et la marche de la plateforme : vous ne touchez à aucune donnée pédagogique.",
};

/** Un élément n'est montré que s'il est vraiment à l'écran (le menu latéral replié sur téléphone est hors champ). */
function visible(selecteur: string): boolean {
  if (typeof document === "undefined") return false;
  const el = document.querySelector<HTMLElement>(selecteur);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
}

function construireEtapes(role: Role, profil: ProfilSession): Step[] {
  const etapes: Step[] = [
    {
      target: "body",
      placement: "center",
      title: `Bienvenue sur eduKa, ${profil.prenom} !`,
      content: `${BIENVENUE[role]} Cette courte visite vous montre où trouver chaque chose.`,
    },
  ];

  const pages = navigationPour(role, profil).flatMap((g) => g.items);
  const menuVisible = pages.some((p) => visible(`[data-visite="nav:${p.href}"]`));
  if (menuVisible) {
    for (const p of pages) {
      const cible = `[data-visite="nav:${p.href}"]`;
      if (!visible(cible)) continue;
      etapes.push({ target: cible, placement: "right", title: p.label, content: AIDE_PAGE[p.href] ?? "" });
    }
  } else if (visible('[data-visite="menu"]')) {
    // Téléphone : le menu est replié, on montre le bouton qui l'ouvre et ce qu'il contient.
    etapes.push({
      target: '[data-visite="menu"]',
      title: "Le menu",
      content: `Touchez ce bouton pour ouvrir le menu : ${pages.map((p) => p.label).join(", ")}.`,
    });
  }

  const facultatives: { cible: string; titre: string; texte: string; placement?: Step["placement"] }[] = [
    { cible: "bandeau", titre: "Votre page d'accueil", texte: "Le résumé du jour et les raccourcis vers ce qui demande votre attention." },
    { cible: "exporter", titre: "Exporter", texte: "Téléchargez un état en CSV ou en PDF. Vous choisissez exactement quoi : un cours, une classe, un enseignant, une période." },
    { cible: "recherche", titre: "Rechercher", texte: role === "scolarite" ? "Tapez le nom d'un élève, d'une classe ou d'un ECUE pour y aller directement." : "Tapez le nom d'une classe ou d'un ECUE pour y aller directement." },
    { cible: "espaces", titre: "Changer d'espace", texte: "Votre compte a plusieurs rôles : ce bouton vous fait passer d'un espace à l'autre." },
    { cible: "notifications", titre: "Notifications", texte: "Les nouvelles qui vous concernent. Le chiffre rouge indique celles que vous n'avez pas encore vues." },
    { cible: "profil", titre: "Votre compte", texte: "Votre nom et votre rôle. Ouvrez ce menu pour gérer votre compte ou vous déconnecter." },
    { cible: "aide", titre: "Revoir la visite", texte: "Un doute ? Ce bouton relance cette visite à tout moment." },
  ];
  for (const f of facultatives) {
    const cible = `[data-visite="${f.cible}"]`;
    if (visible(cible)) etapes.push({ target: cible, title: f.titre, content: f.texte, placement: f.placement ?? "bottom" });
  }

  etapes.push({ target: "body", placement: "center", title: "C'est parti !", content: "Vous savez où tout se trouve. Bonne utilisation d'eduKa." });
  return etapes;
}

/** Une visite par compte et par espace : un enseignant qui cumule la Scolarité découvre aussi ce second espace. */
function cleVue(role: Role, profil: ProfilSession) {
  return `eduka:visite-vue:v1:${role}:${profil.identifiant}`;
}

function dejaVue(cle: string): boolean {
  try {
    return window.localStorage.getItem(cle) === "1";
  } catch {
    return true; // stockage indisponible (navigation privée…) : on ne relance pas la visite à chaque page
  }
}

function marquerVue(cle: string) {
  try {
    window.localStorage.setItem(cle, "1");
  } catch {
    // stockage indisponible : sans conséquence
  }
}

const Contexte = createContext<{ lancer: () => void } | null>(null);

export function useVisiteGuidee() {
  const valeur = useContext(Contexte);
  if (!valeur) throw new Error("useVisiteGuidee doit être utilisé sous VisiteGuideeProvider.");
  return valeur;
}

export function VisiteGuideeProvider({ role, profil, children }: { role: Role; profil: ProfilSession; children: ReactNode }) {
  const [etapes, setEtapes] = useState<Step[]>([]);
  const [enCours, setEnCours] = useState(false);
  // Change à chaque lancement : Joyride repart de la première étape même si la visite a déjà été jouée.
  const [tour, setTour] = useState(0);
  const cle = cleVue(role, profil);

  const lancer = useCallback(() => {
    setEtapes(construireEtapes(role, profil));
    setTour((t) => t + 1);
    setEnCours(true);
  }, [role, profil]);

  // Première visite de cet espace : on laisse la page se dessiner avant de calculer les cibles.
  useEffect(() => {
    if (dejaVue(cle)) return;
    const id = window.setTimeout(lancer, 900);
    return () => window.clearTimeout(id);
  }, [cle, lancer]);

  const surEvenement = useCallback(
    (data: EventData) => {
      if (data.status === "finished" || data.status === "skipped") {
        marquerVue(cle);
        setEnCours(false);
      }
    },
    [cle]
  );

  const valeur = useMemo(() => ({ lancer }), [lancer]);

  return (
    <Contexte.Provider value={valeur}>
      {children}
      {enCours && (
        <Joyride
          key={tour}
          run
          continuous
          steps={etapes}
          onEvent={surEvenement}
          locale={{
            back: "Précédent",
            close: "Fermer",
            last: "Terminer",
            next: "Suivant",
            nextWithProgress: "Suivant ({current}/{total})",
            open: "Ouvrir",
            skip: "Passer",
          }}
          options={{
            primaryColor: VERT,
            textColor: "#1b2a24",
            overlayColor: "rgba(6, 40, 24, 0.55)",
            zIndex: 1000,
            width: 340,
            showProgress: true,
            skipBeacon: true,
            buttons: ["back", "close", "primary", "skip"],
            closeButtonAction: "skip",
            overlayClickAction: false,
            // Pendant la visite, un clic sur un lien du menu ne doit pas changer de page sous la bulle.
            blockTargetInteraction: true,
            spotlightRadius: 16,
            spotlightPadding: 6,
            scrollOffset: 80,
          }}
          styles={{
            tooltip: { borderRadius: 20, padding: 20 },
            tooltipTitle: { fontSize: 16, fontWeight: 700, textAlign: "left" },
            tooltipContent: { fontSize: 14, lineHeight: 1.55, textAlign: "left", padding: "10px 0 4px" },
            buttonPrimary: { borderRadius: 999, padding: "9px 16px", fontSize: 13, fontWeight: 600 },
            buttonBack: { color: "#6f8079", fontSize: 13, whiteSpace: "nowrap" },
            buttonSkip: { color: "#6f8079", fontSize: 13, whiteSpace: "nowrap" },
          }}
        />
      )}
    </Contexte.Provider>
  );
}
