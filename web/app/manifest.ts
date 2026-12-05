import type { MetadataRoute } from "next";

/**
 * Rend le site installable (« Ajouter à l'écran d'accueil », ou l'icône d'installation de la barre d'adresse) :
 * il s'ouvre alors dans sa propre fenêtre, sans barre d'adresse ni onglets — le plus proche d'un plein écran au
 * lancement que les navigateurs autorisent (un vrai plein écran exige toujours un geste de l'utilisateur).
 * Icônes tirées du logo de l'application mobile (mobile/assets/icon.png), passées du bleu au vert eduKa (#0b7a47)
 * du site.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "eduKa — CFI-CIRAS",
    short_name: "eduKa",
    description: "Suivi pédagogique et gestion des présences du CFI-CIRAS",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f8faf9",
    theme_color: "#f8faf9",
    icons: [
      { src: "/icones/eduka-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/eduka-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/eduka-masquable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
