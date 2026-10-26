"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Maximize, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { urlApi } from "@/lib/client/api";
import type { PieceVue } from "@/lib/api-types";

/** Une pièce chargée : adresse locale (`blob:`) du fichier déchiffré par l'API, et son vrai type. */
type PieceChargee = { etat: "chargement" } | { etat: "erreur" } | { etat: "pret"; url: string; type: string };

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
/** Marge autour du document dans la zone d'affichage, et agrandissement maximal d'une petite image « ajustée ». */
const MARGE = 32;
const AGRANDISSEMENT_MAX = 2;

/**
 * Visionneuse plein écran des pièces d'un justificatif (Scolarité, CU14).
 *
 * Chaque pièce est téléchargée une fois (avec le cookie de session : l'API contrôle l'accès) puis affichée selon son
 * vrai type : une image est AJUSTÉE à l'écran — on voit tout le document d'un coup —, avec zoom et rotation (une
 * photo de certificat est souvent prise de travers) ; un PDF s'ouvre dans le lecteur du navigateur. Navigation par
 * miniatures, flèches ou clavier (← →, + −, 0 pour ajuster, R pour tourner, Échap pour fermer). Le panneau de droite
 * reçoit le contexte (étudiant, cours, motif) et les actions (valider / refuser), toujours visibles.
 */
export function VisionneuseJustificatif({
  pieces,
  titre,
  sousTitre,
  panneau,
  onFermer,
}: {
  pieces: PieceVue[];
  titre: string;
  sousTitre?: string;
  /** Contenu du panneau latéral : contexte et décisions. */
  panneau: ReactNode;
  onFermer: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [chargees, setChargees] = useState<Record<string, PieceChargee>>({});
  const [zoom, setZoom] = useState(1); // 1 = ajusté à la zone d'affichage
  const [rotation, setRotation] = useState(0);
  // Taille de la zone d'affichage et taille naturelle de l'image : de quoi calculer l'ajustement exact, rotation comprise.
  const zone = useRef<HTMLDivElement>(null);
  const [tailleZone, setTailleZone] = useState({ l: 0, h: 0 });
  const [tailleImage, setTailleImage] = useState({ l: 0, h: 0 });

  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const observateur = new ResizeObserver(([e]) => setTailleZone({ l: e.contentRect.width, h: e.contentRect.height }));
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  // Téléchargement de toutes les pièces à l'ouverture (miniatures + navigation instantanée), libérées à la fermeture.
  useEffect(() => {
    let actif = true;
    const urls: string[] = [];
    for (const p of pieces) {
      fetch(urlApi(p.url), { credentials: "include", cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw new Error(String(r.status));
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          urls.push(url);
          if (actif) setChargees((c) => ({ ...c, [p.id]: { etat: "pret", url, type: blob.type || r.headers.get("content-type") || "" } }));
        })
        .catch(() => actif && setChargees((c) => ({ ...c, [p.id]: { etat: "erreur" } })));
    }
    return () => {
      actif = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [pieces]);

  const aller = useCallback(
    (i: number) => {
      setIndex((i + pieces.length) % pieces.length);
      setZoom(1);
      setRotation(0);
      setTailleImage({ l: 0, h: 0 });
    },
    [pieces.length],
  );
  const zoomer = (facteur: number) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * facteur * 100) / 100)));

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
      else if (e.key === "ArrowRight") aller(index + 1);
      else if (e.key === "ArrowLeft") aller(index - 1);
      else if (e.key === "+" || e.key === "=") zoomer(1.25);
      else if (e.key === "-") zoomer(0.8);
      else if (e.key === "0") setZoom(1);
      else if (e.key.toLowerCase() === "r") setRotation((r) => (r + 90) % 360);
    };
    document.addEventListener("keydown", surTouche);
    // La page derrière ne défile plus tant que la visionneuse est ouverte.
    const debordement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", surTouche);
      document.body.style.overflow = debordement;
    };
  }, [aller, index, onFermer]);

  if (typeof document === "undefined" || pieces.length === 0) return null;
  const courante = pieces[index];
  const etat = chargees[courante.id] ?? { etat: "chargement" };
  const estImage = etat.etat === "pret" && etat.type.startsWith("image/");
  const estPdf = etat.etat === "pret" && etat.type === "application/pdf";
  const nomFichier = `justificatif-piece-${index + 1}${estPdf ? ".pdf" : estImage ? "." + etat.type.split("/")[1].replace("jpeg", "jpg") : ""}`;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-label={titre}>
      <div className="modal-backdrop-enter absolute inset-0 bg-ink/70 backdrop-blur-[2px]" onClick={onFermer} />
      <div className="modal-panel-enter relative z-10 flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl lg:flex-row">
        {/* Zone du document */}
        <section className="flex min-h-0 flex-1 flex-col bg-[#22262d]">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{titre}</p>
              <p className="text-xs text-white/60">
                Pièce {index + 1} sur {pieces.length}
                {etat.etat === "pret" && ` · ${estPdf ? "PDF" : estImage ? "Image" : "Fichier"}`}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {estImage && (
                <>
                  <OutilBouton titre="Dézoomer (−)" onClick={() => zoomer(0.8)}><ZoomOut size={17} /></OutilBouton>
                  <button type="button" onClick={() => setZoom(1)} title="Ajuster à l'écran (0)" className="min-w-14 rounded-lg px-2 py-1.5 text-xs font-medium tabular-nums text-white/85 hover:bg-white/10">
                    {zoom === 1 ? "Ajusté" : `${Math.round(zoom * 100)} %`}
                  </button>
                  <OutilBouton titre="Zoomer (+)" onClick={() => zoomer(1.25)}><ZoomIn size={17} /></OutilBouton>
                  <OutilBouton titre="Ajuster à l'écran (0)" onClick={() => setZoom(1)}><Maximize size={16} /></OutilBouton>
                  <OutilBouton titre="Pivoter (R)" onClick={() => setRotation((r) => (r + 90) % 360)}><RotateCw size={16} /></OutilBouton>
                  <span className="mx-1 h-5 w-px bg-white/15" />
                </>
              )}
              {etat.etat === "pret" && (
                <>
                  <a href={etat.url} download={nomFichier} title="Télécharger" className="rounded-lg p-2 text-white/85 hover:bg-white/10"><Download size={16} /></a>
                  <a href={etat.url} target="_blank" rel="noreferrer" title="Ouvrir dans un nouvel onglet" className="rounded-lg p-2 text-white/85 hover:bg-white/10"><ExternalLink size={16} /></a>
                </>
              )}
              <OutilBouton titre="Fermer (Échap)" onClick={onFermer} className="lg:hidden"><X size={18} /></OutilBouton>
            </div>
          </header>

          <div ref={zone} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            {etat.etat === "chargement" && <p className="text-sm text-white/70">Chargement de la pièce…</p>}
            {etat.etat === "erreur" && (
              <div className="text-center text-sm text-white/80">
                <p>Cette pièce n&apos;a pas pu être affichée.</p>
                <a href={urlApi(courante.url)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-accent hover:underline">Essayer de l&apos;ouvrir dans un nouvel onglet</a>
              </div>
            )}
            {estPdf && etat.etat === "pret" && <iframe src={etat.url} title={`Pièce ${index + 1}`} className="h-full w-full bg-white" />}
            {estImage && etat.etat === "pret" && (() => {
              // Ajusté (zoom 1) : le document entier tient dans la zone, en tenant compte de la rotation (un quart de
              // tour échange largeur et hauteur). Zoomé : la zone défile pour l'explorer.
              const quartDeTour = rotation % 180 !== 0;
              const larg = quartDeTour ? tailleImage.h : tailleImage.l;
              const haut = quartDeTour ? tailleImage.l : tailleImage.h;
              const ajuste = larg && haut ? Math.min((tailleZone.l - MARGE) / larg, (tailleZone.h - MARGE) / haut, AGRANDISSEMENT_MAX) : 0;
              const echelle = ajuste * zoom;
              const boiteL = larg * echelle;
              const boiteH = haut * echelle;
              return (
                <div className="absolute inset-0 overflow-auto">
                  <div className="flex items-center justify-center" style={{ minWidth: "100%", minHeight: "100%", width: boiteL + MARGE, height: boiteH + MARGE }}>
                    <div className="relative shrink-0" style={{ width: boiteL, height: boiteH }}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- fichier local (blob:) déjà téléchargé, rien à optimiser */}
                      <img
                        src={etat.url}
                        alt={`Pièce ${index + 1} du justificatif`}
                        onLoad={(e) => setTailleImage({ l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                        onDoubleClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
                        draggable={false}
                        className={`absolute left-1/2 top-1/2 max-w-none select-none rounded-md shadow-lg transition-transform duration-200 ${echelle ? "" : "invisible"}`}
                        style={{
                          width: tailleImage.l * echelle,
                          height: tailleImage.h * echelle,
                          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
            {etat.etat === "pret" && !estImage && !estPdf && (
              <a href={etat.url} download={nomFichier} className="text-sm text-accent hover:underline">Format non affichable : télécharger la pièce</a>
            )}

            {pieces.length > 1 && (
              <>
                <FlecheNavigation sens="precedent" onClick={() => aller(index - 1)} />
                <FlecheNavigation sens="suivant" onClick={() => aller(index + 1)} />
              </>
            )}
          </div>

          {pieces.length > 1 && (
            <nav aria-label="Pièces du justificatif" className="flex gap-2 overflow-x-auto border-t border-white/10 px-4 py-3">
              {pieces.map((p, i) => {
                const c = chargees[p.id];
                const image = c?.etat === "pret" && c.type.startsWith("image/");
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => aller(i)}
                    aria-current={i === index}
                    aria-label={`Pièce ${i + 1}`}
                    className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-white/5 transition ${i === index ? "border-accent" : "border-transparent opacity-60 hover:opacity-100"}`}
                  >
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- miniature locale (blob:)
                      <img src={c.url} alt="" className="h-full w-full object-cover" draggable={false} />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-white/70"><FileText size={22} /></span>
                    )}
                    <span className="absolute bottom-0.5 right-1 rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{i + 1}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </section>

        {/* Contexte et décisions */}
        <aside className="flex max-h-[40vh] w-full shrink-0 flex-col border-t border-line lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-ink">Justificatif d&apos;absence</h2>
              {sousTitre && <p className="mt-0.5 text-sm text-ink-muted">{sousTitre}</p>}
            </div>
            <button type="button" onClick={onFermer} aria-label="Fermer (Échap)" className="hidden rounded-lg p-1.5 text-ink-muted hover:bg-ink/[0.05] hover:text-ink lg:block">
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{panneau}</div>
          <p className="hidden border-t border-line px-5 py-2.5 text-[11px] text-ink-muted lg:block">← → pièces · + − zoom · 0 ajuster · R pivoter · Échap fermer</p>
        </aside>
      </div>
    </div>,
    document.body,
  );
}

function OutilBouton({ titre, onClick, children, className = "" }: { titre: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} title={titre} aria-label={titre} className={`rounded-lg p-2 text-white/85 hover:bg-white/10 ${className}`}>
      {children}
    </button>
  );
}

function FlecheNavigation({ sens, onClick }: { sens: "precedent" | "suivant"; onClick: () => void }) {
  const libelle = sens === "precedent" ? "Pièce précédente (←)" : "Pièce suivante (→)";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={libelle}
      title={libelle}
      className={`absolute top-1/2 -translate-y-1/2 ${sens === "precedent" ? "left-3" : "right-3"} flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/65`}
    >
      {sens === "precedent" ? <ChevronLeft size={22} /> : <ChevronRight size={22} />}
    </button>
  );
}
