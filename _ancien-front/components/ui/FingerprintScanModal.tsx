"use client";

import { useEffect, useRef, useState } from "react";
import { Fingerprint, Check } from "lucide-react";
import { Modal, ModalFooter, ModalButton } from "./Modal";

type Phase = "gauche" | "droit" | "done";

const STEP_LABEL: Record<Exclude<Phase, "done">, string> = {
  gauche: "Index gauche",
  droit: "Index droit",
};

const SCAN_DURATION_MS = 1500;
const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Simule un scan biométrique en deux temps (index gauche puis droit) avant de
 * confirmer l'enrôlement - remplace le basculement instantané du statut par
 * un retour visuel qui reflète ce que fait réellement le capteur. */
export function FingerprintScanModal({
  open,
  studentName,
  onClose,
  onComplete,
}: {
  open: boolean;
  studentName: string;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("gauche");
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    const frameId = requestAnimationFrame(() => {
      setPhase("gauche");
      setProgress(0);
    });
    return () => cancelAnimationFrame(frameId);
  }, [open]);

  useEffect(() => {
    if (!open || phase === "done") return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      frame.current = requestAnimationFrame(() => {
        setProgress(100);
        setPhase((p) => (p === "gauche" ? "droit" : "done"));
      });
      return () => {
        if (frame.current) cancelAnimationFrame(frame.current);
      };
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / SCAN_DURATION_MS);
      setProgress(t * 100);
      if (t < 1) {
        frame.current = requestAnimationFrame(tick);
      } else {
        setPhase((p) => (p === "gauche" ? "droit" : "done"));
      }
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [open, phase]);

  const dashoffset = CIRCUMFERENCE * (1 - progress / 100);

  return (
    <Modal open={open} onClose={onClose} title="Enrôlement biométrique" description={studentName}>
      <div className="flex flex-col items-center gap-6 py-4">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg viewBox="0 0 128 128" className="absolute inset-0 h-full w-full -rotate-90">
            <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="var(--color-line)" strokeWidth="6" />
            <circle
              cx="64"
              cy="64"
              r={RADIUS}
              fill="none"
              stroke="var(--tone-teal)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={phase === "done" ? 0 : dashoffset}
              style={{ transition: "stroke-dashoffset 80ms linear" }}
            />
          </svg>
          <div
            className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl"
            style={{ background: "var(--tone-teal-soft)" }}
          >
            <Fingerprint size={44} style={{ color: "var(--tone-teal)" }} />
            {phase !== "done" && <span className="scan-sweep absolute inset-x-0 h-8" />}
          </div>
          {phase === "done" && (
            <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-success text-white shadow-sm">
              <Check size={16} />
            </span>
          )}
        </div>

        <div className="text-center">
          {phase !== "done" ? (
            <>
              <p className="text-sm font-semibold text-ink">{STEP_LABEL[phase]}</p>
              <p className="mt-1 text-xs text-ink-muted">Maintenez le doigt sur le capteur…</p>
              <p className="tabular mt-2 font-display text-2xl font-medium text-ink">{Math.round(progress)}%</p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-success">Enrôlement terminé</p>
              <p className="mt-1 text-xs text-ink-muted">Les deux index ont été enregistrés.</p>
            </>
          )}
        </div>
      </div>

      {phase === "done" && (
        <ModalFooter>
          <ModalButton
            onClick={() => {
              onComplete();
              onClose();
            }}
          >
            Terminer
          </ModalButton>
        </ModalFooter>
      )}
    </Modal>
  );
}
