"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { WifiOff } from "lucide-react";
import type { QRCourant } from "@/lib/api-types";
import { lireSecretSeance, memoriserSecretSeance } from "@/lib/client/qrCache";
import { qrLocal } from "@/lib/client/qrHorsLigne";
import { useEnLigne } from "@/lib/client/reseau";

/** CU18 — Affiche le code courant et le temps restant avant son renouvellement (30 s). Hors ligne (CU18 hors
 * ligne), bascule sur une génération locale à partir du secret de séance mis en cache (voir
 * `lib/client/qrHorsLigne.ts`/`qrCache.ts`) dès que `qr` a été reçu au moins une fois avec un secret. */
export function QRDynamique({ qr, seanceId, taille = 320 }: { qr: QRCourant | null; seanceId: string; taille?: number }) {
  const [image, setImage] = useState<string | null>(null);
  const [restant, setRestant] = useState(30);
  const enLigne = useEnLigne();
  const [secretCache, setSecretCache] = useState<string | null>(null);
  const [genereLocalement, setGenereLocalement] = useState<{ contenu: string; expireA: string } | null>(null);

  useEffect(() => {
    if (qr?.secretSeance) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSecretCache(qr.secretSeance);
      void memoriserSecretSeance(seanceId, qr.secretSeance);
      return;
    }
    if (!enLigne) {
      let actif = true;
      void lireSecretSeance(seanceId).then((valeur) => {
        if (actif) setSecretCache(valeur);
      });
      return () => {
        actif = false;
      };
    }
  }, [qr?.secretSeance, enLigne, seanceId]);

  useEffect(() => {
    if (enLigne || !secretCache) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGenereLocalement(null);
      return;
    }
    const maj = () => {
      const q = qrLocal(secretCache, seanceId);
      setGenereLocalement({ contenu: q.contenu, expireA: q.expireA.toISOString() });
    };
    maj();
    const id = setInterval(maj, 1_000);
    return () => clearInterval(id);
  }, [enLigne, secretCache, seanceId]);

  const horsLigneActif = !enLigne && !!genereLocalement;
  const contenuAffiche = horsLigneActif ? genereLocalement!.contenu : (qr?.contenu ?? null);
  const expireAAffiche = horsLigneActif ? genereLocalement!.expireA : (qr?.expireA ?? null);

  useEffect(() => {
    if (!contenuAffiche) return;
    let actif = true;
    QRCode.toDataURL(contenuAffiche, { margin: 1, width: taille * 2, errorCorrectionLevel: "M", color: { dark: "#1e2a3b", light: "#ffffff" } })
      .then((url) => actif && setImage(url))
      .catch(() => actif && setImage(null));
    return () => {
      actif = false;
    };
  }, [contenuAffiche, taille]);

  useEffect(() => {
    if (!expireAAffiche) return;
    const maj = () => setRestant(Math.max(0, Math.ceil((new Date(expireAAffiche).getTime() - Date.now()) / 1000)));
    maj();
    const id = setInterval(maj, 250);
    return () => clearInterval(id);
  }, [expireAAffiche]);

  if (!contenuAffiche) {
    return (
      <div className="flex items-center justify-center rounded-3xl bg-paper text-sm text-ink-muted" style={{ width: taille, height: taille }}>
        QR indisponible
      </div>
    );
  }

  const rayon = 20;
  const circonference = 2 * Math.PI * rayon;
  return (
    <div className="flex flex-col items-center gap-4">
      {horsLigneActif && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-warning-soft,#fef3c7)] px-3 py-1 text-xs font-medium text-[var(--color-warning-ink,#92400e)]">
          <WifiOff size={13} /> Hors ligne — QR généré localement, sera revalidé à la reconnexion
        </p>
      )}
      <div className="rounded-3xl bg-white p-4 shadow-[0_10px_40px_rgba(30,42,59,0.12)]">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="QR code de présence de la séance" width={taille} height={taille} className="block" />
        ) : (
          <div style={{ width: taille, height: taille }} />
        )}
      </div>
      <div className="flex items-center gap-3">
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="24" r={rayon} fill="none" stroke="var(--color-line)" strokeWidth="4" />
          <circle
            cx="24"
            cy="24"
            r={rayon}
            fill="none"
            stroke={restant <= 5 ? "var(--color-warning)" : "var(--color-accent)"}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circonference}
            strokeDashoffset={circonference * (1 - restant / 30)}
            transform="rotate(-90 24 24)"
            style={{ transition: "stroke-dashoffset 250ms linear" }}
          />
          <text x="24" y="28" textAnchor="middle" className="tabular fill-ink text-[13px] font-semibold">
            {restant}
          </text>
        </svg>
        <p className="text-sm text-ink-muted">Nouveau code dans {restant} s — scannez depuis l&apos;application mobile.</p>
      </div>
    </div>
  );
}
