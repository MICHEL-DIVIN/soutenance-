"use client";

import { useEffect, useState } from "react";

type DayAttendance = { day: string; present: number; absent: number };

const GRID_LINES = [100, 75, 50, 25, 0];

export function WeeklyAttendanceChart({ data }: { data: DayAttendance[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    // Les barres partent de 0 et montent à leur hauteur réelle une fois montées,
    // au lieu d'apparaître déjà pleines.
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4">
        <div className="tabular flex h-48 flex-col justify-between py-0 text-[11px] text-ink-muted">
          {GRID_LINES.map((v) => (
            <span key={v} className="leading-none">
              {v}%
            </span>
          ))}
        </div>

        <div className="relative h-48 flex-1">
          {GRID_LINES.map((v) => (
            <span
              key={v}
              aria-hidden
              className="absolute inset-x-0 border-t border-dashed border-line"
              style={{ top: `${100 - v}%` }}
            />
          ))}

          <div className="absolute inset-0 flex items-end gap-6">
            {data.map((d, i) => (
              <div
                key={d.day}
                className="group relative flex h-full flex-1 items-end justify-center"
                onMouseEnter={() => setHovered(d.day)}
                onMouseLeave={() => setHovered(null)}
              >
                <div
                  className="w-full max-w-11 rounded-t-lg bg-gradient-to-b from-accent to-accent/35 transition-[height,opacity] duration-700 ease-out"
                  style={{
                    height: grown ? `${d.present}%` : "0%",
                    transitionDelay: `${i * 60}ms`,
                    opacity: hovered && hovered !== d.day ? 0.45 : 1,
                  }}
                />
                {hovered === d.day && (
                  <div
                    className="tabular pointer-events-none absolute z-10 -translate-y-2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
                    style={{ bottom: `${d.present}%` }}
                  >
                    {d.present}% présents
                    <span className="ml-1.5 font-normal text-white/60">{d.absent}% absents</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-6 pl-10">
        {data.map((d) => (
          <div
            key={d.day}
            className={`flex-1 text-center text-[13px] transition-colors ${
              hovered === d.day ? "font-semibold text-ink" : "text-ink-muted"
            }`}
          >
            {d.day}
          </div>
        ))}
      </div>
    </div>
  );
}
