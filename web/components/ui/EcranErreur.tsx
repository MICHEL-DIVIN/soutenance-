"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Bug,
  Check,
  ChevronDown,
  Copy,
  FileX,
  House,
  Lightbulb,
  LockKeyhole,
  LogIn,
  RefreshCw,
  SearchX,
  ServerCrash,
  ServerCog,
  ShieldX,
  WifiOff,
} from "lucide-react";
import { CONTENUS, referenceErreur, type NatureErreur } from "@/lib/erreurs";

const ICONES: Record<NatureErreur, typeof WifiOff> = {
  reseau: WifiOff,
  indisponible: ServerCog,
  serveur: ServerCrash,
  session: LockKeyhole,
  interdit: ShieldX,
  introuvable: SearchX,
  requete: FileX,
  inattendue: Bug,
};

const TONS = {
  danger: { pastille: "bg-danger text-white", halo: "bg-danger-soft", etiquette: "bg-danger-soft text-danger", trait: "#f04e2a" },
  warning: { pastille: "bg-warning text-white", halo: "bg-warning-soft", etiquette: "bg-warning-soft text-warning", trait: "#ef8f3c" },
  accent: { pastille: "bg-accent text-white", halo: "bg-accent-soft", etiquette: "bg-accent-soft text-accent", trait: "#0b7a47" },
};

/**
 * Illustration de l'erreur : une fenêtre d'application stylisée, un halo de la couleur du ton et une pastille qui
 * porte le pictogramme de la nature. Pour une 404, le nombre géant passe derrière la scène.
 */
export function IllustrationErreur({ nature, taille = 220 }: { nature: NatureErreur; taille?: number }) {
  const contenu = CONTENUS[nature];
  const ton = TONS[contenu.ton];
  const Icone = ICONES[nature];
  return (
    <div className="relative mx-auto select-none" style={{ width: taille, height: taille * 0.82 }} aria-hidden="true">
      {nature === "introuvable" && (
        <span className="absolute inset-x-0 top-0 text-center font-display text-[92px] font-extrabold leading-none tracking-tighter text-accent/10">
          404
        </span>
      )}
      <span className={`absolute left-1/2 top-[18%] h-[72%] w-[72%] -translate-x-1/2 rounded-full ${ton.halo}`} />
      {/* Petites bulles décoratives */}
      <span className={`absolute left-[8%] top-[22%] h-3 w-3 rounded-full ${ton.halo}`} />
      <span className={`absolute right-[10%] top-[10%] h-2 w-2 rounded-full ${ton.halo}`} />
      <span className={`absolute right-[4%] bottom-[30%] h-4 w-4 rounded-full ${ton.halo}`} />
      {/* Fenêtre d'application */}
      <div className="motion-safe:animate-[flotte_5s_ease-in-out_infinite] absolute left-1/2 top-[30%] w-[64%] -translate-x-1/2 rounded-2xl border border-border bg-surface p-3 shadow-[0_18px_40px_-18px_rgba(27,42,36,0.35)]">
        <div className="mb-2.5 flex gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-danger/60" />
          <span className="h-1.5 w-1.5 rounded-full bg-warning/60" />
          <span className="h-1.5 w-1.5 rounded-full bg-success/60" />
        </div>
        <div className="space-y-1.5">
          <span className="block h-2 w-3/4 rounded-full bg-line" />
          <span className="block h-2 w-full rounded-full bg-line" />
          <span className="block h-2 w-1/2 rounded-full bg-line" />
        </div>
        <svg viewBox="0 0 100 24" className="mt-2 h-5 w-full">
          <path d="M2 18 L22 12 L38 16 L54 6 L70 14 L98 4" fill="none" stroke={ton.trait} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 5" opacity="0.55" />
        </svg>
      </div>
      {/* Pastille de la nature */}
      <span className={`absolute bottom-[4%] right-[16%] flex h-16 w-16 items-center justify-center rounded-full ring-8 ring-surface ${ton.pastille} shadow-lg`}>
        <Icone size={28} strokeWidth={2.2} />
      </span>
    </div>
  );
}

type Props = {
  nature: NatureErreur;
  /** Remplace le titre du catalogue (ex. « Étudiant introuvable »). */
  titre?: string;
  /** Message précis renvoyé par l'API : montré sous l'explication pour une action refusée, sinon dans les détails. */
  message?: string | null;
  onReessayer?: () => void | Promise<void>;
  /** Accueil de l'espace courant ; « / » redirige vers le bon espace. */
  accueil?: string;
  /** Plein écran (pages hors espace : 404, erreur globale) ou intégré au contenu d'un espace. */
  pleinEcran?: boolean;
  /** Identifiant technique fourni par Next.js (`error.digest`) : ajouté au rapport. */
  digest?: string;
  /** Actions supplémentaires, placées après les actions par défaut. */
  actions?: ReactNode;
};

/**
 * Écran d'erreur complet, à la manière des grandes applications : on dit ce qui se passe, pourquoi, ce que
 * l'utilisateur peut faire, et on lui donne les boutons pour le faire. Le détail technique reste replié.
 */
export function EcranErreur({ nature, titre, message, onReessayer, accueil = "/", pleinEcran = false, digest, actions }: Props) {
  const contenu = CONTENUS[nature];
  const ton = TONS[contenu.ton];
  const [reessai, setReessai] = useState(false);
  const [details, setDetails] = useState(false);
  const [copie, setCopie] = useState(false);
  const reference = useMemo(() => referenceErreur(), []);

  const reessayer = async () => {
    if (!onReessayer) return;
    setReessai(true);
    try {
      await onReessayer();
    } finally {
      setReessai(false);
    }
  };

  const rapport = [
    `Référence : ${reference}`,
    `Nature : ${contenu.etiquette}`,
    message ? `Message : ${message}` : null,
    digest ? `Identifiant technique : ${digest}` : null,
    typeof window !== "undefined" ? `Page : ${window.location.pathname}` : null,
    `Date : ${new Date().toLocaleString("fr-FR")}`,
  ]
    .filter(Boolean)
    .join("\n");

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(rapport);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      setDetails(true);
    }
  };

  // Pour une action refusée, le message de l'API EST l'explication ; ailleurs il reste dans les détails.
  const texte = nature === "requete" && message ? message : contenu.texte;
  const btn = "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors";

  return (
    <section
      role="alert"
      aria-live="assertive"
      className={`flex w-full flex-col items-center justify-center px-5 text-center ${pleinEcran ? "min-h-screen bg-paper py-12" : "py-10 sm:py-14"}`}
    >
      <div className="w-full max-w-xl motion-safe:animate-[apparition_.35s_ease-out]">
        <IllustrationErreur nature={nature} />
        <span className={`mt-6 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${ton.etiquette}`}>
          {contenu.etiquette}
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold text-ink sm:text-[28px]">{titre ?? contenu.titre}</h1>
        <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-ink-muted">{texte}</p>

        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-border bg-surface p-4 text-left">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Lightbulb size={16} className="text-accent" /> Que pouvez-vous faire ?
          </p>
          <ul className="mt-2.5 space-y-2">
            {contenu.conseils.map((c) => (
              <li key={c} className="flex items-start gap-2.5 text-sm text-ink-muted">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Check size={11} strokeWidth={3} />
                </span>
                {c}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {nature === "session" ? (
            <Link href="/connexion" className={`${btn} bg-accent text-white hover:bg-accent/90`}>
              <LogIn size={15} /> Se reconnecter
            </Link>
          ) : onReessayer ? (
            <button type="button" onClick={() => void reessayer()} disabled={reessai} className={`${btn} bg-accent text-white hover:bg-accent/90 disabled:opacity-60`}>
              <RefreshCw size={15} className={reessai ? "animate-spin" : ""} /> {reessai ? "Nouvelle tentative…" : "Réessayer"}
            </button>
          ) : null}
          {nature !== "session" && (
            <Link href={accueil} className={`${btn} border border-border bg-surface text-ink hover:bg-ink/[0.03]`}>
              <House size={15} /> Retour à l&apos;accueil
            </Link>
          )}
          <button type="button" onClick={() => window.history.back()} className={`${btn} text-ink-muted hover:bg-ink/[0.05] hover:text-ink`}>
            <ArrowLeft size={15} /> Page précédente
          </button>
          {actions}
        </div>

        <div className="mx-auto mt-6 max-w-md text-left">
          <button
            type="button"
            onClick={() => setDetails((v) => !v)}
            aria-expanded={details}
            className="mx-auto flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
          >
            Détails pour le support <ChevronDown size={14} className={`transition-transform ${details ? "rotate-180" : ""}`} />
          </button>
          {details && (
            <div className="mt-3 rounded-xl border border-dashed border-border bg-paper/60 p-3">
              <pre className="whitespace-pre-wrap break-words font-mono text-[11.5px] leading-relaxed text-ink-muted">{rapport}</pre>
              <button type="button" onClick={() => void copier()} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-ink/[0.03]">
                {copie ? <Check size={13} className="text-success" /> : <Copy size={13} />} {copie ? "Copié" : "Copier le rapport"}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * À placer là où une page affichait `{erreur && <Alerte>{erreur}</Alerte>}` pour un chargement : sans aucune
 * donnée, l'écran complet remplace la page ; si une donnée est déjà affichée, un bandeau discret signale qu'elle
 * n'a pas pu être actualisée, sans effacer ce que l'utilisateur lit.
 */
export function ErreurChargement({
  erreur,
  nature,
  aDesDonnees,
  onReessayer,
  accueil,
  titre,
}: {
  erreur: string | null;
  nature: NatureErreur | null;
  aDesDonnees: boolean;
  onReessayer?: () => void | Promise<void>;
  accueil?: string;
  titre?: string;
}) {
  if (!erreur) return null;
  if (!aDesDonnees) return <EcranErreur nature={nature ?? "inattendue"} message={erreur} onReessayer={onReessayer} accueil={accueil} titre={titre} />;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
      <WifiOff size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 font-medium">Affichage peut-être pas à jour : {erreur}</span>
      {onReessayer && (
        <button type="button" onClick={() => void onReessayer()} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-ink/[0.03]">
          <RefreshCw size={12} /> Actualiser
        </button>
      )}
    </div>
  );
}
