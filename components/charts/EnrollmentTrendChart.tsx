"use client";

import { useEffect, useRef, useState } from "react";

type Series = { label: string; values: number[]; color: string };

const WIDTH = 760;

function pointsFor(values: number[], height: number, max: number) {
  const step = WIDTH / (values.length - 1);
  return values.map((v, i) => {
    const x = i * step;
    const y = height - (v / max) * height;
    return [x, y] as const;
  });
}

/** Courbe lissée (Catmull-Rom → Bézier), même rendu que LineProgressChart. */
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

export function EnrollmentTrendChart({
  labels,
  series,
  height = 220,
}: {
  labels: string[];
  series: [Series, Series];
  height?: number;
}) {
  const rawMax = Math.max(...series[0].values, ...series[1].values);
  // Pas de graduation adapté à l'échelle réelle des données plutôt qu'un
  // arrondi fixe à la centaine — sinon un flux mensuel (dizaines) se
  // retrouve écrasé en bas d'un axe gradué pour des centaines.
  const step = rawMax <= 40 ? 10 : rawMax <= 100 ? 20 : rawMax <= 500 ? 100 : 200;
  const max = Math.ceil(rawMax / step) * step;
  const gridLines = [0, max / 4, max / 2, (max * 3) / 4, max];

  const mainRef = useRef<SVGPathElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const paths = series.map((s) => {
    const points = pointsFor(s.values, height, max);
    return { ...s, points, last: points[points.length - 1] };
  });

  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hovered = hoverIndex !== null;

  const handleMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const step = WIDTH / (labels.length - 1);
    setHoverIndex(Math.min(labels.length - 1, Math.max(0, Math.round(relX / step))));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 text-xs text-ink-muted">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>

      <div className="flex gap-3">
        <div className="tabular flex flex-col justify-between py-0 text-xs text-ink-muted" style={{ height }}>
          {[...gridLines].reverse().map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>

        <div className="relative flex-1">
          {hovered && (
            <div
              className="tabular pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+12px)] whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white shadow-lg"
              style={{ left: `${(paths[0].points[hoverIndex][0] / WIDTH) * 100}%`, top: `${(paths[0].points[hoverIndex][1] / height) * 100}%` }}
            >
              <p className="mb-1 font-normal text-white/60">{labels[hoverIndex]}</p>
              {paths.map((s) => (
                <p key={s.label} className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
                  {s.label} : {s.values[hoverIndex]}
                </p>
              ))}
            </div>
          )}
          <svg viewBox={`0 0 ${WIDTH} ${height}`} className="w-full cursor-crosshair" style={{ height }} preserveAspectRatio="none">
            <defs>
              <linearGradient id="enrollmentAreaFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={paths[0].color} stopOpacity="0.24" />
                <stop offset="60%" stopColor={paths[0].color} stopOpacity="0.05" />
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
              d={`${smoothPath(paths[0].points)} L ${paths[0].last[0]} ${height} L 0 ${height} Z`}
              fill="url(#enrollmentAreaFade)"
              stroke="none"
              style={{ opacity: drawn ? 1 : 0, transition: "opacity 600ms ease", transitionDelay: "500ms" }}
            />

            <path
              d={smoothPath(paths[1].points)}
              fill="none"
              stroke={paths[1].color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ opacity: drawn ? 1 : 0, transition: "opacity 600ms ease", transitionDelay: "300ms" }}
            />

            <path
              ref={mainRef}
              d={smoothPath(paths[0].points)}
              fill="none"
              stroke={paths[0].color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ opacity: drawn ? 1 : 0, transition: "opacity 600ms ease" }}
            />

            {paths.map((s) => (
              <circle
                key={s.label}
                cx={s.last[0]}
                cy={s.last[1]}
                r={4}
                fill="var(--color-surface)"
                stroke={s.color}
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
                style={{ opacity: drawn ? 1 : 0, transition: "opacity 400ms ease", transitionDelay: "900ms" }}
              />
            ))}

            {hovered && (
              <g>
                <line
                  x1={paths[0].points[hoverIndex][0]}
                  y1={0}
                  x2={paths[0].points[hoverIndex][0]}
                  y2={height}
                  stroke="var(--color-ink-muted)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
                {paths.map((s) => (
                  <circle
                    key={s.label}
                    cx={s.points[hoverIndex][0]}
                    cy={s.points[hoverIndex][1]}
                    r={5}
                    fill="var(--color-surface)"
                    stroke={s.color}
                    strokeWidth={3}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            )}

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
        </div>
      </div>

      <div className="tabular flex justify-between pl-10 text-xs text-ink-muted">
        {labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  );
}
