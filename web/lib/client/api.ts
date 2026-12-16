"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Referentiel } from "@/lib/api-types";
import { natureDepuisStatut, type NatureErreur } from "@/lib/erreurs";

export class ErreurClient extends Error {
  constructor(
    message: string,
    public statut: number,
    public code?: string
  ) {
    super(message);
  }
}

type Options = { methode?: "GET" | "POST" | "PATCH" | "DELETE"; corps?: unknown; formulaire?: FormData };

/**
 * URL de base de l'API NestJS (`ciras-api`). Toujours renseignée (voir `.env.local`/`.env.example` -
 * `http://localhost:3001` en développement) : l'ancienne route catch-all Next.js (`app/api/[...chemin]`) et
 * son datastore JSON (`lib/server/*`) ont été retirés à la bascule, il n'y a plus de repli « même origine ».
 * Les appels partent SANS le préfixe `/api` - celui-ci n'existait que pour distinguer les routes API des
 * pages sur une même origine Next.js, il n'a plus de raison d'être une fois l'API sur son propre domaine.
 */
function urlBaseApi(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "");
  if (!url) throw new Error("NEXT_PUBLIC_API_URL doit être renseignée (voir .env.example).");
  // Chemin relatif (ex. `/api-ciras`) : l'API est relayée par le site lui-même (voir `next.config.ts`), donc sur la
  // MÊME origine que les pages - rien à réaligner, et le cookie de session est posé sur le domaine du site.
  if (url.startsWith("/")) return url;
  // Hors production : le navigateur peut charger le site par `localhost` OU par l'IP réseau (téléphone sur le
  // même Wi-Fi) - on réaligne l'hôte de l'API sur celui utilisé pour charger LA PAGE ACTUELLE, sinon le
  // cookie de session (posé par l'hôte qui a répondu à la connexion) n'est jamais renvoyé par le navigateur
  // sur la page suivante si elle est chargée sous un hôte différent (ex. connecté via l'IP réseau, puis
  // navigation vers une page ouverte depuis `localhost` : deux hôtes distincts pour le navigateur, même
  // machine physiquement). Jamais appliqué en production, où l'API est sur un domaine public réellement
  // distinct de celui du site.
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    try {
      const u = new URL(url);
      u.hostname = window.location.hostname;
      return u.toString().replace(/\/$/, "");
    } catch {
      // URL mal formée : on garde la valeur telle quelle plutôt que de planter l'appel.
    }
  }
  return url;
}

/** Construit l'URL absolue d'une ressource API - pour un lien direct (`<a href>`, `window.open`), quand
 * `fetch`/`api()` ne conviennent pas (ex. téléchargement d'un justificatif). */
export function urlApi(chemin: string): string {
  return `${urlBaseApi()}/${chemin.replace(/^\//, "")}`;
}

/** Messages montrés tels quels aux utilisateurs : jamais d'adresse de serveur ni de détail technique. */
const MESSAGE_RESEAU = "Connexion impossible. Vérifiez votre connexion internet puis réessayez.";
const MESSAGE_INDISPONIBLE = "Le service est momentanément indisponible. Réessayez dans un instant.";

export async function api<T>(chemin: string, { methode = "GET", corps, formulaire }: Options = {}): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(urlApi(chemin), {
      method: methode,
      headers: corps !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: formulaire ?? (corps !== undefined ? JSON.stringify(corps) : undefined),
      // L'API est sur son propre domaine (cross-site en production) : le cookie de session httpOnly n'est
      // envoyé que si `credentials: "include"` - voir CORS_ORIGINS côté API, qui doit lister explicitement
      // l'origine du site web (jamais de wildcard avec des identifiants).
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    // Coupure réseau, serveur injoignable ou appel bloqué : le navigateur ne donne qu'un « Failed to fetch ».
    throw new ErreurClient(MESSAGE_RESEAU, 0, "RESEAU");
  }
  const type = reponse.headers.get("content-type") ?? "";
  const donnees = type.includes("application/json") ? await reponse.json() : null;
  if (!reponse.ok) {
    const code = donnees?.code as string | undefined;
    if (reponse.status === 401 && code === "NON_AUTHENTIFIE" && typeof window !== "undefined") {
      window.location.href = "/connexion";
    }
    if (code === "MOT_DE_PASSE_A_CHANGER" && typeof window !== "undefined") {
      window.location.href = "/changer-mot-de-passe";
    }
    // Pas de corps JSON : ce n'est pas notre API qui répond (hébergeur en cours de démarrage, passerelle, panne).
    const indisponible = donnees === null && [502, 503, 504].includes(reponse.status);
    throw new ErreurClient(donnees?.erreur ?? (indisponible ? MESSAGE_INDISPONIBLE : "Une erreur est survenue."), reponse.status, code);
  }
  return donnees as T;
}

/** Seuls nos propres messages sont montrés : une erreur inattendue (JavaScript, navigateur…) reste générique. */
export function messageErreur(erreur: unknown): string {
  return erreur instanceof ErreurClient ? erreur.message : "Une erreur est survenue.";
}

/** Nature de l'erreur (réseau, session, 404…) : elle choisit l'écran d'erreur à montrer (voir `lib/erreurs.ts`). */
export function natureErreur(erreur: unknown): NatureErreur {
  return erreur instanceof ErreurClient ? natureDepuisStatut(erreur.statut, erreur.code) : "inattendue";
}

/** Chargement d'une ressource de l'API, rechargeable après une action. */
export function useDonnees<T>(chemin: string | null, intervalleMs?: number) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nature, setNature] = useState<NatureErreur | null>(null);
  const [chargement, setChargement] = useState(chemin !== null);
  const requete = useRef(0);

  const recharger = useCallback(async () => {
    if (chemin === null) return;
    const numero = ++requete.current;
    try {
      const resultat = await api<T>(chemin);
      if (numero === requete.current) {
        setDonnees(resultat);
        setErreur(null);
        setNature(null);
      }
    } catch (e) {
      if (numero === requete.current) {
        setErreur(messageErreur(e));
        setNature(natureErreur(e));
      }
    } finally {
      if (numero === requete.current) setChargement(false);
    }
  }, [chemin]);

  useEffect(() => {
    if (chemin === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChargement(true);
    void recharger();
    if (!intervalleMs) return;
    const id = setInterval(() => void recharger(), intervalleMs);
    return () => clearInterval(id);
  }, [chemin, intervalleMs, recharger]);

  return { donnees, erreur, nature, chargement, recharger, setDonnees };
}

let referentielEnCache: Promise<Referentiel> | null = null;

export function invaliderReferentiel() {
  referentielEnCache = null;
}

/** Référentiel académique partagé par toutes les pages (noms de classes, UE, salles…). */
export function useReferentiel() {
  const [referentiel, setReferentiel] = useState<Referentiel | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let actif = true;
    referentielEnCache ??= api<Referentiel>("referentiel");
    referentielEnCache
      .then((r) => actif && setReferentiel(r))
      .catch(() => {
        referentielEnCache = null;
      });
    return () => {
      actif = false;
    };
  }, [version]);

  const rafraichir = useCallback(() => {
    invaliderReferentiel();
    setVersion((v) => v + 1);
  }, []);

  return { referentiel, rafraichir };
}

/** CU29 : tout export (CSV, PDF) est généré côté backend (`GET /export?format=...`), jamais côté client -
 * `format` par défaut `"csv"` si omis. */
export function telechargerExport(parametres: Record<string, string | null | undefined>, format: "csv" | "pdf" = "csv") {
  const tousLesParametres: Record<string, string | null | undefined> = { ...parametres, format };
  const query = new URLSearchParams(Object.entries(tousLesParametres).filter((e): e is [string, string] => Boolean(e[1])));
  return fetch(`${urlApi("export")}?${query}`, { credentials: "include" }).then(async (reponse) => {
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      throw new ErreurClient(donnees?.erreur ?? "Export impossible.", reponse.status, donnees?.code);
    }
    // Le nom posé par l'API n'est lisible qu'en même origine (relais de production) : sinon, un nom parlant
    // reconstruit ici (« presences-2026-11-30.csv ») plutôt qu'un « export.csv » anonyme.
    const nom =
      reponse.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ??
      `${parametres.etat ?? "export"}-${new Date().toISOString().slice(0, 10)}.${format}`;
    const url = URL.createObjectURL(await reponse.blob());
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = nom;
    lien.click();
    URL.revokeObjectURL(url);
  });
}

/** Télécharge un fichier produit par l'API (ex. la sauvegarde du super administrateur, CU48). */
export async function telechargerFichier(chemin: string, nomParDefaut: string): Promise<void> {
  let reponse: Response;
  try {
    reponse = await fetch(urlApi(chemin), { credentials: "include", cache: "no-store" });
  } catch {
    throw new ErreurClient(MESSAGE_RESEAU, 0, "RESEAU");
  }
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => null);
    throw new ErreurClient(donnees?.erreur ?? "Téléchargement impossible.", reponse.status, donnees?.code);
  }
  const nom = reponse.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? nomParDefaut;
  const url = URL.createObjectURL(await reponse.blob());
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  lien.click();
  URL.revokeObjectURL(url);
}
