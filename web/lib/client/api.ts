"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Referentiel } from "@/lib/api-types";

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
 * URL de base de l'API NestJS (`ciras-api`). Toujours renseignée (voir `.env.local`/`.env.example` —
 * `http://localhost:3001` en développement) : l'ancienne route catch-all Next.js (`app/api/[...chemin]`) et
 * son datastore JSON (`lib/server/*`) ont été retirés à la bascule, il n'y a plus de repli « même origine ».
 * Les appels partent SANS le préfixe `/api` — celui-ci n'existait que pour distinguer les routes API des
 * pages sur une même origine Next.js, il n'a plus de raison d'être une fois l'API sur son propre domaine.
 */
const API_URL = (() => {
  const url = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!url) throw new Error("NEXT_PUBLIC_API_URL doit être renseignée (voir .env.example).");
  return url;
})();

/** Hostname de l'API effectivement utilisé pour cette requête — en dev, calé sur celui de la page courante.
 * Le cookie de session est `SameSite=Lax` (voir `backend/src/auth/jeton.ts`), ce qui suppose web et API sur
 * le même SITE : si la page est servie via `localhost:3000` mais que `NEXT_PUBLIC_API_URL` pointe sur une IP
 * LAN (ou l'inverse), ce sont deux sites différents pour le navigateur et le cookie n'est jamais envoyé côté
 * client (alors que le SSR, lui, le rejoue manuellement et paraît donc toujours fonctionner) — d'où une boucle
 * de redirection vers /connexion qui ne se referme jamais. En production, une seule origine est déployée :
 * aucun ajustement n'est nécessaire ni souhaitable.
 */
function urlBaseApi(): string {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return API_URL;
  try {
    const url = new URL(API_URL);
    url.hostname = window.location.hostname;
    return url.toString().replace(/\/$/, "");
  } catch {
    return API_URL;
  }
}

/** Construit l'URL absolue d'une ressource API — pour un lien direct (`<a href>`, `window.open`), quand
 * `fetch`/`api()` ne conviennent pas (ex. téléchargement d'un justificatif). */
export function urlApi(chemin: string): string {
  return `${urlBaseApi()}/${chemin.replace(/^\//, "")}`;
}

export async function api<T>(chemin: string, { methode = "GET", corps, formulaire }: Options = {}): Promise<T> {
  const reponse = await fetch(urlApi(chemin), {
    method: methode,
    headers: corps !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: formulaire ?? (corps !== undefined ? JSON.stringify(corps) : undefined),
    // L'API est sur son propre domaine (cross-site en production) : le cookie de session httpOnly n'est
    // envoyé que si `credentials: "include"` — voir CORS_ORIGINS côté API, qui doit lister explicitement
    // l'origine du site web (jamais de wildcard avec des identifiants).
    credentials: "include",
    cache: "no-store",
  });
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
    throw new ErreurClient(donnees?.erreur ?? "Une erreur est survenue.", reponse.status, code);
  }
  return donnees as T;
}

export function messageErreur(erreur: unknown): string {
  return erreur instanceof Error ? erreur.message : "Une erreur est survenue.";
}

/** Chargement d'une ressource de l'API, rechargeable après une action. */
export function useDonnees<T>(chemin: string | null, intervalleMs?: number) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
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
      }
    } catch (e) {
      if (numero === requete.current) setErreur(messageErreur(e));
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

  return { donnees, erreur, chargement, recharger, setDonnees };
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

export function telechargerExport(parametres: Record<string, string | null | undefined>) {
  const query = new URLSearchParams(Object.entries(parametres).filter((e): e is [string, string] => Boolean(e[1])));
  return fetch(`${urlApi("export")}?${query}`, { credentials: "include" }).then(async (reponse) => {
    if (!reponse.ok) {
      const donnees = await reponse.json().catch(() => null);
      throw new ErreurClient(donnees?.erreur ?? "Export impossible.", reponse.status, donnees?.code);
    }
    const nom = reponse.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "export.csv";
    const url = URL.createObjectURL(await reponse.blob());
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = nom;
    lien.click();
    URL.revokeObjectURL(url);
  });
}
