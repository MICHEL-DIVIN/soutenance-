"use client";

import { createContext, useCallback, useContext, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, FileDown, Inbox, Loader2, Printer } from "lucide-react";
import { Badge, type BadgeTone } from "./Badge";
import { messageErreur, telechargerExport } from "@/lib/client/api";
import {
  LIBELLE_JUSTIFICATIF,
  LIBELLE_SIGNATURE,
  LIBELLE_STATUT_COMPTE,
  LIBELLE_STATUT_PRESENCE,
  LIBELLE_STATUT_SEANCE,
  type StatutCompte,
  type StatutJustificatif,
  type StatutPresence,
  type StatutSeance,
  type StatutSignature,
} from "@/lib/domain";

export function PageHeader({ titre, description, cas, actions }: { titre: string; description?: string; cas?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 print:mb-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-2xl">{titre}</h1>
          {/* Repère « CU » : masqué sur téléphone, où il se cassait sur deux lignes à côté du titre. */}
          {cas && (
            <span className="hidden shrink-0 whitespace-nowrap rounded-md bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-ink-muted sm:inline print:hidden" title="Cas d'utilisation réalisé">
              {cas}
            </span>
          )}
        </div>
        {description && <p className="mt-1 max-w-3xl text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

const VARIANTES = {
  primaire: "bg-accent text-white hover:bg-accent/90",
  secondaire: "border border-border bg-surface text-ink hover:bg-ink/[0.03]",
  danger: "bg-danger text-white hover:bg-danger/90",
  fantome: "text-ink-muted hover:bg-ink/[0.05] hover:text-ink",
};

export function Bouton({
  variante = "primaire",
  taille = "md",
  chargement = false,
  icone,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: keyof typeof VARIANTES;
  taille?: "sm" | "md";
  chargement?: boolean;
  icone?: ReactNode;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || chargement}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        taille === "sm" ? "px-3.5 py-1.5 text-xs" : "px-5 py-2.5 text-sm"
      } ${VARIANTES[variante]} ${className}`}
    >
      {chargement ? <Loader2 size={taille === "sm" ? 13 : 15} className="animate-spin" /> : icone}
      {children}
    </button>
  );
}

export function Chargement({ texte = "Chargement…" }: { texte?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-muted">
      <Loader2 size={16} className="animate-spin" /> {texte}
    </div>
  );
}

export function EtatVide({ titre, texte, icone }: { titre: string; texte?: string; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {/* L'état vide est aussi utilisé à l'intérieur de cartes : pas de carte ici, seulement une pastille d'accent
          bien visible sur le fond menthe comme sur le blanc. */}
      <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">{icone ?? <Inbox size={22} />}</span>
      <p className="text-sm font-semibold text-ink">{titre}</p>
      {texte && <p className="max-w-sm text-sm text-ink-muted">{texte}</p>}
    </div>
  );
}

export function Alerte({ ton = "danger", children }: { ton?: "danger" | "warning" | "success" | "info"; children: ReactNode }) {
  const classes = {
    danger: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning",
    success: "bg-success-soft text-success",
    info: "bg-accent-soft text-accent",
  }[ton];
  return (
    <div className={`flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium ${classes}`}>
      {ton === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Onglets<T extends string>({ valeur, options, onChange }: { valeur: T; options: { valeur: T; libelle: string; compteur?: number }[]; onChange: (v: T) => void }) {
  return (
    // Une seule ligne qui défile au doigt si elle dépasse l'écran, au lieu de passer à la ligne.
    <div className="scrollbar-hidden inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-surface p-1 shadow-[0_1px_3px_rgba(30,42,59,0.06)] print:hidden">
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          onClick={() => onChange(o.valeur)}
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors sm:px-4 sm:text-sm ${
            valeur === o.valeur ? "bg-accent text-white" : "text-ink-muted hover:text-ink"
          }`}
        >
          {o.libelle}
          {o.compteur !== undefined && (
            <span className={`tabular rounded-full px-1.5 text-[11px] ${valeur === o.valeur ? "bg-white/25" : "bg-paper"}`}>{o.compteur}</span>
          )}
        </button>
      ))}
    </div>
  );
}

type Toast = { id: number; texte: string; ton: "success" | "danger" };
const ToastContext = createContext<(texte: string, ton?: Toast["ton"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const notifier = useCallback((texte: string, ton: Toast["ton"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, texte, ton }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastContext.Provider value={notifier}>
      {children}
      <div className="pointer-events-none fixed bottom-6 right-6 z-[60] flex flex-col items-end gap-2 print:hidden">
        {toasts.map((t) => (
          <p
            key={t.id}
            role="status"
            className={`modal-panel-enter max-w-sm rounded-2xl px-4 py-2.5 text-sm font-medium text-white shadow-xl ${t.ton === "success" ? "bg-ink" : "bg-danger"}`}
          >
            {t.texte}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** CU29 - Exporter l'état consulté : CSV et PDF sont tous deux générés par le backend (`GET /export`,
 * `ExportService`), jamais côté client - ni reconstruction locale, ni `window.print()` de la vue à l'écran. */
export function ActionsExport({ parametres }: { parametres: Record<string, string | null | undefined> }) {
  const notifier = useToast();
  const [formatEnCours, setFormatEnCours] = useState<"csv" | "pdf" | null>(null);

  const exporter = async (format: "csv" | "pdf") => {
    setFormatEnCours(format);
    try {
      await telechargerExport(parametres, format);
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setFormatEnCours(null);
    }
  };

  return (
    <>
      <Bouton variante="secondaire" icone={<FileDown size={15} />} chargement={formatEnCours === "csv"} onClick={() => exporter("csv")}>
        CSV
      </Bouton>
      <Bouton variante="secondaire" icone={<Printer size={15} />} chargement={formatEnCours === "pdf"} onClick={() => exporter("pdf")}>
        PDF
      </Bouton>
    </>
  );
}

const TON_SEANCE: Record<StatutSeance, BadgeTone> = { prevue: "neutral", en_cours: "accent", effectuee: "success", annulee: "danger", reportee: "warning" };
/** `nonAssuree` : séance prévue dont l'heure de fin est passée sans démarrage (calculé par le serveur). */
export const BadgeSeance = ({ statut, nonAssuree }: { statut: StatutSeance; nonAssuree?: boolean }) =>
  nonAssuree ? <Badge tone="danger">Non assurée</Badge> : <Badge tone={TON_SEANCE[statut]}>{LIBELLE_STATUT_SEANCE[statut]}</Badge>;

const TON_PRESENCE: Record<StatutPresence, BadgeTone> = { present: "success", absent: "danger", absent_justifie: "warning" };
export const BadgePresence = ({ statut }: { statut: StatutPresence }) => <Badge tone={TON_PRESENCE[statut]}>{LIBELLE_STATUT_PRESENCE[statut]}</Badge>;

const TON_JUSTIFICATIF: Record<StatutJustificatif, BadgeTone> = { en_attente: "warning", valide: "success", refuse: "danger" };
export const BadgeJustificatif = ({ statut }: { statut: StatutJustificatif }) => <Badge tone={TON_JUSTIFICATIF[statut]}>{LIBELLE_JUSTIFICATIF[statut]}</Badge>;

const TON_SIGNATURE: Record<StatutSignature, BadgeTone> = { en_attente: "warning", signe: "success", conteste: "danger" };
export const BadgeSignature = ({ statut }: { statut: StatutSignature }) => <Badge tone={TON_SIGNATURE[statut]}>{LIBELLE_SIGNATURE[statut]}</Badge>;

const TON_COMPTE: Record<StatutCompte, BadgeTone> = { actif: "success", suspendu: "danger", en_attente_activation: "warning" };
export const BadgeCompte = ({ statut }: { statut: StatutCompte }) => <Badge tone={TON_COMPTE[statut]}>{LIBELLE_STATUT_COMPTE[statut]}</Badge>;

/** Aplats des barres de progression (mêmes couleurs que l'histogramme du tableau de bord). */
const DEGRADE_PROGRESSION = {
  accent: "#0b7a47",
  warning: "#f3a250",
  danger: "#ef6a4c",
};

/** Barre de progression qui se remplit à l'affichage (`delai` en ms pour une cascade dans une liste). */
export function BarreProgression({ valeur, ton = "accent", delai = 0 }: { valeur: number; ton?: "accent" | "warning" | "danger"; delai?: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-paper">
      <div
        className="progression-remplit h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.max(0, Math.min(100, valeur))}%`, background: DEGRADE_PROGRESSION[ton], animationDelay: `${delai}ms` }}
      />
    </div>
  );
}

export const tableClasses = "data-table w-full text-left text-sm";
export const theadClasses = "border-b border-line text-xs uppercase tracking-wide text-ink-muted";
