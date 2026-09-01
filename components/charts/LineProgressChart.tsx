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
};

const WIDTH = 760;

function pointsFor(values: number[], height: number) {
  const step = WIDTH / (values.length - 1);
  return values.map((v, i) => {
    const x = i * step;
    const y = height - (v / 100) * height;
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
}: Props) {
  const actualPoints = pointsFor(actual, height);
  const projectedPoints = pointsFor(projected, height);
  const lastActual = actualPoints[actualPoints.length - 1];
  const lastProjected = projectedPoints[projectedPoints.length - 1];
  const gridLines = [0, 25, 50, 75, 100];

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
            {[100, 75, 50, 25, 0].map((v) => (
              <span key={v}>{v}%</span>
            ))}
          </div>
        )}
        <div className="relative flex-1">
          {annotation && (
            <div
              className="absolute -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-md transition-opacity duration-500"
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
              au lecteur tant qu'il ne survole pas le graphique. */}
          <div
            className="tabular pointer-events-none absolute -translate-y-1/2 translate-x-2.5 whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-white shadow-md transition-opacity duration-500"
            style={{
              left: `${(lastActual[0] / WIDTH) * 100}%`,
              top: `${(lastActual[1] / height) * 100}%`,
              opacity: drawn ? 1 : 0,
              transitionDelay: "950ms",
            }}
          >
            <CountUp value={`${actual[actual.length - 1]}%`} />
          </div>
          <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="w-full"
          style={{ height }}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="areaFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {gridLines.map((v) => {
            const y = height - (v / 100) * height;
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
