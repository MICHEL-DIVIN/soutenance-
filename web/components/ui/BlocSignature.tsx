import { PenLine } from "lucide-react";
import { HAUTEUR_SIGNATURE, LARGEUR_SIGNATURE, cheminSvg, type SignatureManuscrite } from "@/lib/signature";
import { formatDateLongue } from "@/lib/dates";

/** Tracé manuscrit affiché tel qu'il a été signé (même repère et même épaisseur que le cadre de saisie). */
export function TraceSignature({ signature, className = "h-20" }: { signature: SignatureManuscrite; className?: string }) {
  return (
    <svg viewBox={`0 0 ${LARGEUR_SIGNATURE} ${HAUTEUR_SIGNATURE}`} className={`w-auto text-[#1E3A8A] ${className}`} role="img" aria-label="Signature manuscrite de l'enseignant">
      <path d={cheminSvg(signature.traits)} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Bloc « signature » au bas d'une fiche : le tracé au-dessus d'une ligne, puis le nom, la date et la référence de la signature. */
export function BlocSignature({ signature, nom, date, reference }: { signature: SignatureManuscrite; nom: string; date: string | null; reference: string | null }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
        <PenLine size={12} /> Signature de l&apos;enseignant
      </p>
      <div className="mt-1 border-b border-line pb-1">
        <TraceSignature signature={signature} />
      </div>
      <p className="mt-1.5 text-xs text-ink-muted">
        {nom}
        {date && ` · signée le ${formatDateLongue(date)}`}
        {reference && <span className="ml-1 font-mono text-[11px]">· Réf. {reference}</span>}
      </p>
    </div>
  );
}
