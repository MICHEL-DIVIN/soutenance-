"use client";

import { useEffect, useRef, useState } from "react";
import { CountUp } from "@/components/ui/CountUp";

type Props = {
  labels: string[];
  actual: number[];
  projected: number[];
  height?: number;
  showAxis?: boolean;
  annotation?: string;
  showLegend?: boolean;
  /** Échelle haute de l'axe Y — 100 pour un pourcentage, ou la valeur max
   * réelle des séries pour une grandeur absolue (heures, effectifs...). */
  max?: number;
  /** Suffixe affiché après chaque valeur (axe, infobulles, badge) — "%" par
   * défaut, ou " h" / autre unité pour une grandeur non pourcentage. */
  unit?: string;
};

const WIDTH = 760;

function pointsFor(values: number[], height: number, max: number) {
  const step = WIDTH / (values.length - 1);
  return values.map((v, i) => {
    const x = i * step;
    const y = height - (v / max) * height;
    return [x, y] as const;
  });
}

/** Courbe lissée (Catmull-Rom → Bézier) — le rendu arrondi d'eduKa. */
function smoothPath(points: readonly (readonly [number, number])[]) {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export function LineProgressChart({
  labels,
  actual,
  projected,
  height = 260,
  showAxis = false,
  annotation,
  showLegend = true,
  max = 100,
  unit = "%",
}: Props) {
  const actualPoints = pointsFor(actual, height, max);
  const projectedPoints = pointsFor(projected, height, max);
  const lastActual = actualPoints[actualPoints.length - 1];
  const lastProjected = projectedPoints[projectedPoints.length - 1];
  const gridLines = [0, max / 4, max / 2, (max * 3) / 4, max];

  // La courbe « actual » se dessine du premier point au dernier au montage,
  // au lieu d'apparaître déjà tracée.
  const lineRef = useRef<SVGPathElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [pathLength, setPathLength] = useState(0);

  useEffect(() => {
    if (lineRef.current) setPathLength(lineRef.current.getTotalLength());
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual.join(",")]);

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hovered = hoverIndex !== null;
  const hoverActual = hovered ? actualPoints[hoverIndex] : null;
  const hoverProjected = hovered ? projectedPoints[hoverIndex] : null;

  const handleMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const step = WIDTH / (actual.length - 1);
    setHoverIndex(Math.min(actual.length - 1, Math.max(0, Math.round(relX / step))));
  };

  return (
    <div className="flex flex-col gap-3">
      {showLegend && (
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-3 rounded-full bg-accent" /> Réel
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-3 rounded-full border border-dashed border-ink-muted" /> Prévu
          </span>
        </div>
      )}
      <div className={`flex gap-3 ${annotation ? "mt-16" : ""}`}>
        {showAxis && (
          <div
            className="tabular flex flex-col justify-between py-0 text-xs text-ink-muted"
            style={{ height }}
          >
            {[...gridLines].reverse().map((v) => (
              <span key={v}>{v}{unit}</span>
            ))}
          </div>
        )}
        <div className="relative flex-1">
          {!hovered && annotation && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-md transition-opacity duration-500"
              style={{
                left: `${(lastProjected[0] / WIDTH) * 100}%`,
                top: `${(lastProjected[1] / height) * 100 - 4}%`,
                opacity: drawn ? 1 : 0,
                transitionDelay: "900ms",
              }}
            >
              {annotation}
            </div>
          )}
          {/* Valeur du dernier point « réel » toujours visible — sans elle,
              une courbe sans axe ni légende de valeurs ne dit rien de concret
              au lecteur tant qu'il ne survole pas le graphique. Remplacée par
              l'infobulle de survol dès que le curseur est sur le graphique. */}
          {!hovered && (
            <div
              className="tabular pointer-events-none absolute -translate-y-1/2 translate-x-2.5 whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-white shadow-md transition-opacity duration-500"
              style={{
                left: `${(lastActual[0] / WIDTH) * 100}%`,
                top: `${(lastActual[1] / height) * 100}%`,
                opacity: drawn ? 1 : 0,
                transitionDelay: "950ms",
              }}
            >
              <CountUp value={`${actual[actual.length - 1]}${unit}`} />
            </div>
          )}
          {hovered && hoverActual && (
            <div
              className="tabular pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+12px)] whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
              style={{
                left: `${(hoverActual[0] / WIDTH) * 100}%`,
                top: `${(hoverActual[1] / height) * 100}%`,
              }}
            >
              {labels[hoverIndex]} — {actual[hoverIndex]}{unit}
              {projected[hoverIndex] !== undefined && (
                <span className="ml-1.5 font-normal text-white/60">vs {projected[hoverIndex]}{unit} prévu</span>
              )}
            </div>
          )}
          <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="w-full cursor-crosshair"
          style={{ height }}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="areaFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.3" />
              <stop offset="60%" stopColor="var(--color-accent)" stopOpacity="0.05" />
              <stop offset="100%" stopColor="var(--color-ink-muted)" stopOpacity="0.08" />
            </linearGradient>
          </defs>

          {gridLines.map((v) => {
            const y = height - (v / max) * height;
            return (
              <line
                key={v}
                x1={0}
                y1={y}
                x2={WIDTH}
                y2={y}
                stroke="var(--color-line)"
                strokeWidth={1}
                strokeDasharray="5 6"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

          <path
            d={`${smoothPath(actualPoints)} L ${lastActual[0]} ${height} L 0 ${height} Z`}
            fill="url(#areaFade)"
            stroke="none"
            style={{ opacity: drawn ? 1 : 0, transition: "opacity 600ms ease", transitionDelay: "500ms" }}
          />
          <path
            d={smoothPath(projectedPoints)}
            fill="none"
            stroke="var(--color-ink-muted)"
            strokeOpacity={0.35}
            strokeWidth={2}
            strokeDasharray="7 7"
            vectorEffect="non-scaling-stroke"
            style={{ opacity: drawn ? 1 : 0, transition: "opacity 500ms ease", transitionDelay: "700ms" }}
          />
          <path
            ref={lineRef}
            d={smoothPath(actualPoints)}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{
              strokeDasharray: pathLength || 1,
              strokeDashoffset: drawn ? 0 : pathLength || 1,
              transition: "stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
          <circle
            cx={lastActual[0]}
            cy={lastActual[1]}
            r={7}
            fill="var(--color-accent)"
            fillOpacity={0.2}
            style={{ opacity: drawn ? 1 : 0, transition: "opacity 400ms ease", transitionDelay: "900ms" }}
          />
          <circle
            cx={lastActual[0]}
            cy={lastActual[1]}
            r={4}
            fill="var(--color-surface)"
            stroke="var(--color-accent)"
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
            style={{ opacity: drawn ? 1 : 0, transition: "opacity 400ms ease", transitionDelay: "900ms" }}
          />

          {hovered && hoverActual && hoverProjected && (
            <g>
              <line
                x1={hoverActual[0]}
                y1={0}
                x2={hoverActual[0]}
                y2={height}
                stroke="var(--color-ink-muted)"
                strokeWidth={1}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={hoverProjected[0]}
                cy={hoverProjected[1]}
                r={4}
                fill="var(--color-surface)"
                stroke="var(--color-ink-muted)"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={hoverActual[0]}
                cy={hoverActual[1]}
                r={6}
                fill="var(--color-accent)"
                fillOpacity={0.2}
              />
              <circle
                cx={hoverActual[0]}
                cy={hoverActual[1]}
                r={4}
                fill="var(--color-surface)"
                stroke="var(--color-accent)"
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}

          {/* Zone de capture du survol — transparente, posée au-dessus de tout
              le reste pour détecter la position du curseur sur toute la largeur
              du graphique, y compris là où rien n'est peint (pas de fill par défaut). */}
          <rect
            x={0}
            y={0}
            width={WIDTH}
            height={height}
            fill="transparent"
            onMouseMove={handleMove}
            onMouseLeave={() => setHoverIndex(null)}
          />
        </svg>
        <div className="tabular mt-3 flex justify-between text-xs text-ink-muted">
          {labels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}
