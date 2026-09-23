"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent } from "react";
import { HAUTEUR_SIGNATURE, LARGEUR_SIGNATURE, cheminSvg } from "@/lib/signature";

export type PadSignatureHandle = { effacer: () => void };

const ENCRE = "#1E3A8A";
const EPAISSEUR = 5;
/** En dessous de cette distance (unités du repère 1000 × 400), un point de plus n'apporte rien au tracé. */
const PAS_MIN = 3;

/**
 * Cadre de signature : on signe au doigt, au stylet ou à la souris, comme au bas d'une page. Les points sont enregistrés dans le
 * repère fixe 1000 × 400 (indépendant de la taille de l'écran) et remontés à chaque levée de crayon.
 */
export const PadSignature = forwardRef<PadSignatureHandle, { onChange: (traits: number[][]) => void }>(function PadSignature({ onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const traits = useRef<number[][]>([]);
  const enCours = useRef<number[] | null>(null);
  const rappel = useRef(onChange);
  useEffect(() => {
    rappel.current = onChange;
  }, [onChange]);

  const dessiner = useCallback(() => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const echelle = c.width / LARGEUR_SIGNATURE;
    ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
    ctx.lineWidth = EPAISSEUR;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = ENCRE;
    ctx.stroke(new Path2D(cheminSvg(enCours.current ? [...traits.current, enCours.current] : traits.current)));
  }, []);

  // La résolution suit la taille affichée (et l'écran Retina) ; le tracé, stocké normalisé, est simplement redessiné.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ajuster = () => {
      const largeur = Math.max(1, Math.round(c.clientWidth * (window.devicePixelRatio || 1)));
      c.width = largeur;
      c.height = Math.round((largeur * HAUTEUR_SIGNATURE) / LARGEUR_SIGNATURE);
      dessiner();
    };
    ajuster();
    const observateur = new ResizeObserver(ajuster);
    observateur.observe(c);
    return () => observateur.disconnect();
  }, [dessiner]);

  const point = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const borne = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
    return [borne(((e.clientX - r.left) / r.width) * LARGEUR_SIGNATURE, LARGEUR_SIGNATURE), borne(((e.clientY - r.top) / r.height) * HAUTEUR_SIGNATURE, HAUTEUR_SIGNATURE)];
  };

  const terminer = () => {
    if (!enCours.current) return;
    traits.current.push(enCours.current);
    enCours.current = null;
    dessiner();
    rappel.current(traits.current.map((t) => [...t]));
  };

  useImperativeHandle(ref, () => ({
    effacer: () => {
      traits.current = [];
      enCours.current = null;
      dessiner();
      rappel.current([]);
    },
  }));

  return (
    <div className="relative w-full select-none overflow-hidden rounded-2xl border border-line bg-white" style={{ aspectRatio: "5 / 2" }}>
      <div className="pointer-events-none absolute inset-x-6 bottom-[26%] border-b border-dashed border-ink-muted/40" />
      <span className="pointer-events-none absolute bottom-[28%] left-3 text-lg text-ink-muted/50">✕</span>
      <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-xs text-ink-muted/60">Signez ici, au doigt, au stylet ou à la souris</span>
      <canvas
        ref={canvas}
        aria-label="Cadre de signature"
        className="absolute inset-0 h-full w-full cursor-crosshair"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          enCours.current = [...point(e)];
          dessiner();
        }}
        onPointerMove={(e) => {
          const trait = enCours.current;
          if (!trait) return;
          const [x, y] = point(e);
          if (Math.hypot(x - trait[trait.length - 2], y - trait[trait.length - 1]) < PAS_MIN) return;
          trait.push(x, y);
          dessiner();
        }}
        onPointerUp={terminer}
        onPointerCancel={terminer}
      />
    </div>
  );
});
