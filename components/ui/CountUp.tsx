"use client";

import { useEffect, useRef, useState } from "react";

type Parsed = { prefix: string; suffix: string; numeric: number; decimals: number };

function parseValue(raw: string): Parsed | null {
  const match = raw.match(/^(\D*)([\d.,\s]*\d)(\D*)$/);
  if (!match) return null;
  const [, prefix, core, suffix] = match;
  const decimals = core.includes(".") ? core.split(".").pop()!.length : 0;
  const numeric = parseFloat(core.replace(/[^\d.]/g, ""));
  if (Number.isNaN(numeric)) return null;
  return { prefix, suffix, numeric, decimals };
}

/** Anime un chiffre de 0 vers sa valeur finale à l'affichage. Accepte les
 * chaînes déjà formatées (« 1 248 », « 4.2% », « 92% ») : seule la partie
 * numérique est animée, préfixe/suffixe et décimales sont préservés. */
export function CountUp({ value, duration = 900 }: { value: string; duration?: number }) {
  const parsed = parseValue(value);
  const [display, setDisplay] = useState(parsed ? parsed.prefix + "0" + parsed.suffix : value);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!parsed || reduceMotion) {
      frame.current = requestAnimationFrame(() => setDisplay(value));
      return () => {
        if (frame.current) cancelAnimationFrame(frame.current);
      };
    }

    const { prefix, suffix, numeric, decimals } = parsed;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = numeric * eased;
      if (t < 1) {
        setDisplay(
          prefix +
            current.toLocaleString("fr-FR", {
              minimumFractionDigits: decimals,
              maximumFractionDigits: decimals,
            }) +
            suffix
        );
        frame.current = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <>{display}</>;
}
