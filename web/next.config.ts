import type { NextConfig } from "next";

/**
 * Relais vers l'API (production, quand le site et l'API sont sur deux domaines différents, ex. Vercel et Render).
 *
 * Sans lui, le navigateur parle directement à l'API : le cookie de session est alors posé sur le domaine de
 * l'API, que les pages serveur du site ne reçoivent jamais - chaque page protégée renverrait vers /connexion en
 * boucle. Avec le relais, le navigateur appelle `/api-ciras/...` sur le domaine du SITE, Next.js transmet à l'API
 * et laisse passer le `Set-Cookie` : le cookie est posé sur le domaine du site, lisible par les pages serveur.
 *
 * Activation : `API_URL` = adresse absolue de l'API (ex. https://xxx.onrender.com) et
 * `NEXT_PUBLIC_API_URL=/api-ciras`. En développement local, ne rien définir de plus que `NEXT_PUBLIC_API_URL`
 * (adresse absolue, appels directs) : le comportement est inchangé.
 */
// `trim()` : une adresse collée dans l'interface de l'hébergeur emporte souvent une tabulation ou un espace
// invisible, et Next.js refuse alors la redirection (« destination does not start with / ») - build en échec.
const api = process.env.API_URL?.trim().replace(/\/$/, "");
if (api && !/^https?:\/\//.test(api)) {
  throw new Error(`API_URL doit commencer par http:// ou https:// (valeur reçue : ${JSON.stringify(api)}).`);
}

// En-têtes de sécurité appliqués à toutes les réponses du site. Purement défensifs : aucune dépendance ajoutée,
// le rendu est inchangé. HSTS n'est émis qu'en production (en local le site est servi en http).
const enTetesSecurite = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
if (process.env.NODE_ENV === "production") {
  enTetesSecurite.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" });
}

const nextConfig: NextConfig = {
  // Ne pas annoncer la pile technique (`X-Powered-By: Next.js`).
  poweredByHeader: false,
  allowedDevOrigins: ["192.168.100.60"],
  async headers() {
    return [{ source: "/:chemin*", headers: enTetesSecurite }];
  },
  async rewrites() {
    return api ? [{ source: "/api-ciras/:chemin*", destination: `${api}/:chemin*` }] : [];
  },
};

export default nextConfig;
