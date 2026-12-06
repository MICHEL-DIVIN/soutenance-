"use client";

import { useEffect, useState } from "react";
import { CountUp } from "@/components/ui/CountUp";

type Segment = { value: number; color: string; label?: string };

const MIN_FRACTION = 0.035; // toute part non nulle reste visible (>= 3.5% du cercle)
const GAP_PX = 3; // léger espace entre les segments plutôt que des jointures brutes

/** Répartit les fractions en garantissant un minimum visible à chaque part
 * non nulle (une part à 0.8% du total, comme les absences injustifiées,
 * ne doit pas disparaître visuellement - c'est souvent la plus importante). */
function computeFractions(segments: Segment[]) {
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  const raw = segments.map((s) => s.value / total);
  const floored = raw.map((f) => f > 0 && f < MIN_FRACTION);
  const flooredTotal = floored.filter(Boolean).length * MIN_FRACTION;
  const restRawTotal = raw.reduce((sum, f, i) => (floored[i] ? sum : sum + f), 0) || 1;
  const remaining = Math.max(0, 1 - flooredTotal);
  return raw.map((f, i) => (floored[i] ? MIN_FRACTION : f > 0 ? (f / restRawTotal) * remaining : 0));
}

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 176,
  strokeWidth = 20,
}: {
  segments: Segment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
  strokeWidth?: number;
}) {
  const [drawn, setDrawn] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    // Les anneaux se dessinent depuis zéro plutôt que d'apparaître déjà pleins.
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const hovered = hoverIndex !== null;
  const hoveredSegment = hovered ? segments[hoverIndex] : null;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const fractions = computeFractions(segments);

  const arcLengths = fractions.map((f) => f * circumference);
  const cumulativeOffsets = arcLengths.reduce<number[]>((acc, len, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + arcLengths[i - 1]);
    return acc;
  }, []);
  const arcs = segments.map((segment, i) => ({
    ...segment,
    visibleLength: arcLengths[i] > 0 ? Math.max(arcLengths[i] - GAP_PX, 1) : 0,
    dashOffset: -cumulativeOffsets[i],
  }));

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {arcs.map((segment, i) => (
          <circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={segment.color}
            strokeWidth={strokeWidth}
            strokeDasharray={drawn ? `${segment.visibleLength} ${circumference - segment.visibleLength}` : `0 ${circumference}`}
            strokeDashoffset={segment.dashOffset}
            strokeLinecap="round"
            onMouseEnter={() => segment.label && setHoverIndex(i)}
            onMouseLeave={() => setHoverIndex(null)}
            style={{
              cursor: segment.label ? "pointer" : undefined,
              opacity: hovered && hoverIndex !== i ? 0.35 : 1,
              transition: `stroke-dasharray 800ms cubic-bezier(0.22, 1, 0.36, 1) ${i * 120}ms, opacity 200ms ease`,
            }}
          />
        ))}
      </svg>
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center transition-all duration-500"
        style={{ opacity: drawn ? 1 : 0, transform: drawn ? "scale(1)" : "scale(0.85)", transitionDelay: "300ms" }}
      >
        {hoveredSegment ? (
          <>
            <span className="tabular font-display text-3xl font-medium text-ink">
              <CountUp value={String(hoveredSegment.value)} />
            </span>
            <span className="text-xs uppercase tracking-wide text-ink-muted">{hoveredSegment.label}</span>
          </>
        ) : (
          <>
            <span className="tabular font-display text-3xl font-medium text-ink">
              <CountUp value={centerValue} />
            </span>
            <span className="text-xs uppercase tracking-wide text-ink-muted">
              {centerLabel}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
