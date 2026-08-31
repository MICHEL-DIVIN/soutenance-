"use client";

import { useEffect, useState } from "react";

type Segment = { value: number; color: string };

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

  useEffect(() => {
    // Les anneaux se dessinent depuis zéro plutôt que d'apparaître déjà pleins.
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {segments.map((segment, i) => {
          const fraction = segment.value / total;
          const dash = fraction * circumference;
          const dashArray = drawn ? `${dash} ${circumference - dash}` : `0 ${circumference}`;
          const precedingDash = segments.slice(0, i).reduce((sum, item) => sum + (item.value / total) * circumference, 0);
          const dashOffset = -precedingDash;
          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={strokeWidth}
              strokeDasharray={dashArray}
              strokeDashoffset={dashOffset}
              strokeLinecap={segments.length > 1 ? "butt" : "round"}
              style={{
                transition: "stroke-dasharray 800ms cubic-bezier(0.22, 1, 0.36, 1)",
                transitionDelay: `${i * 120}ms`,
              }}
            />
          );
        })}
      </svg>
      <div
        className="absolute inset-0 flex flex-col items-center justify-center transition-all duration-500"
        style={{ opacity: drawn ? 1 : 0, transform: drawn ? "scale(1)" : "scale(0.85)", transitionDelay: "300ms" }}
      >
        <span className="text-3xl font-semibold text-ink">{centerValue}</span>
        <span className="text-xs uppercase tracking-wide text-ink-muted">
          {centerLabel}
        </span>
      </div>
    </div>
  );
}
