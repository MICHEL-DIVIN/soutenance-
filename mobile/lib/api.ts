import { useCallback, useEffect, useRef, useState } from "react";
import { Share } from "react-native";
import * as Print from "expo-print";
import { useFocusEffect } from "expo-router";
import { API_URL } from "./config";
import { formatJour, dateISO } from "./dates";
import { analyserCsv, TITRE_ETAT, versHtml } from "./export";
import { signalerResultatReseau } from "./reseau";
import { fermerSession, tokenCourant } from "./session";

/** Messages montrés tels quels aux utilisateurs : jamais d'adresse de serveur ni de détail technique. */
const MESSAGE_RESEAU = "Connexion impossible. Vérifiez votre connexion internet puis réessayez.";
const MESSAGE_INDISPONIBLE = "Le service est momentanément indisponible. Réessayez dans un instant.";

export class ErreurApi extends Error {
  constructor(
    message: string,
    public statut: number,
    public code?: string
  ) {
    super(message);
  }
}

type Options = { methode?: "GET" | "POST" | "PATCH" | "DELETE"; corps?: unknown; formulaire?: FormData };

export async function api<T>(chemin: string, { methode = "GET", corps, formulaire }: Options = {}): Promise<T> {
  const token = tokenCourant();
  const entetes: Record<string, string> = { Accept: "application/json" };
  if (token) entetes.Authorization = `Bearer ${token}`;
  if (corps !== undefined) entetes["Content-Type"] = "application/json";

  let reponse: Response;
  try {
    reponse = await fetch(`${API_URL}/${chemin.replace(/^\//, "")}`, {
      method: methode,
      headers: entetes,
      body: formulaire ?? (corps !== undefined ? JSON.stringify(corps) : undefined),
    });
    signalerResultatReseau(true); // une réponse HTTP, même en erreur, prouve que le réseau fonctionne
  } catch (erreur) {
    signalerResultatReseau(false);
    // L'utilisateur ne voit que « Connexion impossible » ; en développement, la vraie cause va dans le terminal
    // d'Expo (c'est ainsi qu'un formulaire mal formé, rejeté par expo/fetch avant tout envoi, a pu être trouvé).
    if (__DEV__) console.warn(`[api] ${methode} ${chemin} : échec avant toute réponse du serveur`, erreur);
    throw new ErreurApi(MESSAGE_RESEAU, 0, "RESEAU");
  }

  const donnees = (reponse.headers.get("content-type") ?? "").includes("application/json") ? await reponse.json() : null;
  if (!reponse.ok) {
    const code = donnees?.code as string | undefined;
    if (reponse.status === 401 && code === "NON_AUTHENTIFIE" && token) fermerSession();
    // Pas de corps JSON : ce n'est pas notre API qui répond (hébergeur en cours de démarrage, passerelle, panne).
    const indisponible = donnees === null && [502, 503, 504].includes(reponse.status);
    throw new ErreurApi(donnees?.erreur ?? (indisponible ? MESSAGE_INDISPONIBLE : "Une erreur est survenue."), reponse.status, code);
  }
  return donnees as T;
}

/** Seuls nos propres messages sont montrés : une erreur inattendue (JavaScript, module natif…) reste générique. */
export const messageErreur = (e: unknown) => (e instanceof ErreurApi ? e.message : "Une erreur est survenue.");

export type FormatExport = "csv" | "pdf";

/**
 * CU29 - Exporter un état consulté. L'API reconstruit l'état sur le périmètre demandé (CSV) ; on le confie ensuite à la feuille
 * de partage du téléphone (CSV) ou à l'impression du système, qui permet d'enregistrer en PDF.
 */
export async function exporterEtat(parametres: Record<string, string | null | undefined>, format: FormatExport = "csv"): Promise<void> {
  const token = tokenCourant();
  const requete = new URLSearchParams(Object.entries(parametres).filter((e): e is [string, string] => !!e[1])).toString();
  let reponse: Response;
  try {
    reponse = await fetch(`${API_URL}/export?${requete}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  } catch {
    throw new ErreurApi(MESSAGE_RESEAU, 0, "RESEAU");
  }
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => null);
    throw new ErreurApi(donnees?.erreur ?? "Export impossible.", reponse.status, donnees?.code);
  }
  const csv = (await reponse.text()).replace(/^\uFEFF/, "");
  if (format === "csv") {
    const nom = reponse.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "export.csv";
    await Share.share({ title: nom, message: csv });
    return;
  }
  const maintenant = new Date();
  const edition = `${formatJour(dateISO(maintenant))} à ${String(maintenant.getHours()).padStart(2, "0")}:${String(maintenant.getMinutes()).padStart(2, "0")}`;
  await Print.printAsync({ html: versHtml(TITRE_ETAT[parametres.etat ?? ""] ?? "État CIRAS", analyserCsv(csv), edition) });
}

/** Ressource de l'API rechargée à chaque retour sur l'écran, et périodiquement si demandé. */
export function useApi<T>(chemin: string | null, intervalleMs?: number) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);
  const numero = useRef(0);

  const recharger = useCallback(async () => {
    if (!chemin) return;
    const n = ++numero.current;
    setChargement(true);
    try {
      const r = await api<T>(chemin);
      if (n === numero.current) {
        setDonnees(r);
        setErreur(null);
      }
    } catch (e) {
      if (n === numero.current) setErreur(messageErreur(e));
    } finally {
      if (n === numero.current) setChargement(false);
    }
  }, [chemin]);

  useFocusEffect(
    useCallback(() => {
      void recharger();
      if (!intervalleMs) return;
      const id = setInterval(() => void recharger(), intervalleMs);
      return () => clearInterval(id);
    }, [recharger, intervalleMs])
  );

  useEffect(() => {
    if (!chemin) setDonnees(null);
  }, [chemin]);

  return { donnees, erreur, chargement, recharger, setDonnees };
}
