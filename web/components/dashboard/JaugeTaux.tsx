"use client";

import { useEffect, useId, useState } from "react";
import { CountUp } from "@/components/ui/CountUp";

/** Dégradés de l'arc selon les seuils du tableau de bord : sous 75 % rouge, sous 88 % orange, sinon vert. */
// Aplat : la même couleur aux deux extrémités (le dégradé délavait l'arc).
const DEGRADES: Record<"ok" | "moyen" | "bas", [string, string]> = {
  ok: ["#0b7a47", "#0b7a47"],
  moyen: ["#f3a250", "#f3a250"],
  bas: ["#ef6a4c", "#ef6a4c"],
};

/**
 * Jauge circulaire d'un pourcentage (arc de 270°, ouvert en bas) : lecture immédiate d'un taux, comme un cadran.
 * À l'affichage, l'arc se remplit depuis zéro pendant que le chiffre compte jusqu'à sa valeur ; un point lumineux
 * marque l'extrémité de l'arc. Mouvement réduit : la valeur s'affiche directement (voir `globals.css` et `CountUp`).
 */
export function JaugeTaux({ valeur, libelle }: { valeur: number; libelle: string }) {
  const v = Math.max(0, Math.min(100, Math.round(valeur)));
  const [affiche, setAffiche] = useState(0);
  const id = useId().replace(/:/g, "");
  useEffect(() => {
    const cadre = requestAnimationFrame(() => setAffiche(v));
    return () => cancelAnimationFrame(cadre);
  }, [v]);

  const rayon = 70;
  const circonference = 2 * Math.PI * rayon;
  const arc = circonference * 0.75; // 270°
  const [debut, fin] = DEGRADES[v < 75 ? "bas" : v < 88 ? "moyen" : "ok"];
  // Extrémité de l'arc (départ à 135°, sens horaire), pour le point lumineux.
  const angle = ((135 + 270 * (affiche / 100)) * Math.PI) / 180;
  const pointX = 90 + rayon * Math.cos(angle);
  const pointY = 90 + rayon * Math.sin(angle);

  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 180 170" className="h-44 w-48" role="img" aria-label={`${libelle} : ${v} %`}>
        <defs>
          <linearGradient id={`jauge-${id}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={debut} />
            <stop offset="100%" stopColor={fin} />
          </linearGradient>
        </defs>
        <g transform="rotate(135 90 90)">
          <circle cx="90" cy="90" r={rayon} fill="none" stroke="var(--color-line)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${arc} ${circonference}`} />
          <circle
            cx="90"
            cy="90"
            r={rayon}
            fill="none"
            stroke={`url(#jauge-${id})`}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${(arc * affiche) / 100} ${circonference}`}
            style={{ transition: "stroke-dasharray 1400ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </g>
        <circle
          cx={pointX}
          cy={pointY}
          r="5"
          fill="#ffffff"
          stroke={fin}
          strokeWidth="3"
          style={{ transition: "cx 1400ms cubic-bezier(0.22, 1, 0.36, 1), cy 1400ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
        <circle cx="90" cy="90" r="46" fill="var(--color-accent-soft)" />
        <text x="90" y="98" textAnchor="middle" className="tabular fill-ink font-display text-[28px] font-bold">
          <CountUp value={`${v}%`} duration={1400} />
        </text>
        <text x="38" y="160" textAnchor="middle" className="fill-ink-muted text-[11px]">0</text>
        <text x="142" y="160" textAnchor="middle" className="fill-ink-muted text-[11px]">100</text>
      </svg>
      <figcaption className="-mt-2 text-center text-xs text-ink-muted">{libelle}</figcaption>
    </figure>
  );
}
