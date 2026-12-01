"use client";

import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/** Vrai sur un écran de téléphone (< 640 px, le palier `sm` de Tailwind), suivi en direct (rotation, fenêtre). */
const REQUETE_TELEPHONE = "(max-width: 639px)";
function useEstTelephone(): boolean {
  return useSyncExternalStore(
    (rappel) => {
      const mq = window.matchMedia(REQUETE_TELEPHONE);
      mq.addEventListener("change", rappel);
      return () => mq.removeEventListener("change", rappel);
    },
    () => window.matchMedia(REQUETE_TELEPHONE).matches,
    () => false
  );
}

/**
 * Grille horaire générique (axe du temps + colonnes de jours), dans l'esprit de la vue « semaine » des
 * grands calendriers (Google Calendar, Outlook) : les événements sont des blocs positionnés et dimensionnés
 * selon leur heure réelle sur un axe commun, pas une liste de cartes empilées par jour — ça rend la densité
 * et les chevauchements lisibles d'un coup d'œil. Ne connaît rien du domaine (séance, créneau...) : ses
 * appelants fournissent des `BlocHoraire` déjà préparés.
 */

export type BlocHoraire = {
  id: string;
  colonne: string;
  heureDebut: string;
  heureFin: string;
  contenu: ReactNode;
  className?: string;
  /** Couleurs spécifiques à ce bloc (teinte par matière, etc.) — en complément de `className`, jamais une
   * classe Tailwind construite dynamiquement à partir d'une variable (le scanner statique ne la verrait pas). */
  style?: CSSProperties;
  titre?: string;
  onClick?: () => void;
};

export type ColonneHoraire = { cle: string; libelle: string; sousLibelle?: string; active?: boolean };

const HAUTEUR_HEURE = 56;
const HAUTEUR_MIN_BLOC = 26;

function versMinutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

/** Empaquetage glouton des blocs qui se chevauchent dans une même colonne, en lanes côte à côte — même
 * principe que les grands calendriers (voir le commentaire en tête de fichier). */
function disposerEnColonnes(blocs: { id: string; debut: number; fin: number }[]): Map<string, { colonne: number; total: number }> {
  const tries = [...blocs].sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  const resultat = new Map<string, { colonne: number; total: number }>();
  let cluster: typeof tries = [];
  let finMaxCluster = -Infinity;

  const vider = () => {
    if (cluster.length === 0) return;
    const finParLane: number[] = [];
    const laneParBloc = new Map<string, number>();
    for (const b of cluster) {
      let lane = finParLane.findIndex((fin) => fin <= b.debut);
      if (lane === -1) {
        lane = finParLane.length;
        finParLane.push(b.fin);
      } else {
        finParLane[lane] = b.fin;
      }
      laneParBloc.set(b.id, lane);
    }
    const total = finParLane.length;
    for (const b of cluster) resultat.set(b.id, { colonne: laneParBloc.get(b.id)!, total });
    cluster = [];
    finMaxCluster = -Infinity;
  };

  for (const b of tries) {
    if (b.debut >= finMaxCluster) vider();
    cluster.push(b);
    finMaxCluster = Math.max(finMaxCluster, b.fin);
  }
  vider();
  return resultat;
}

export function GrilleHoraire({
  colonnes,
  blocs,
  debut = "07:00",
  fin = "20:00",
  heureActuelle,
  onCliquerVide,
}: {
  colonnes: ColonneHoraire[];
  blocs: BlocHoraire[];
  debut?: string;
  fin?: string;
  /** Heure "HH:MM" à afficher comme ligne « maintenant » sur la colonne `active` — omis si hors fenêtre. */
  heureActuelle?: string;
  /** Clic sur une case vide : reçoit la colonne et l'heure approximative (arrondie au 1/4 d'heure). */
  onCliquerVide?: (colonne: string, heure: string) => void;
}) {
  const debutMin = versMinutes(debut);
  const finMin = versMinutes(fin);
  const hauteurTotale = ((finMin - debutMin) / 60) * HAUTEUR_HEURE;
  const heures: number[] = [];
  for (let m = debutMin; m <= finMin; m += 60) heures.push(m);
  const nowMin = heureActuelle ? versMinutes(heureActuelle) : null;

  // Téléphone : six colonnes de jours ne tiennent pas en 390 px (deux jours et demi visibles, blocs illisibles).
  // On affiche UN jour à la fois sur toute la largeur, choisi dans une rangée de jours — comme l'agenda du
  // téléphone. Par défaut : aujourd'hui, sinon le premier jour qui a des blocs.
  const telephone = useEstTelephone();
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const jourParDefaut = colonnes.find((c) => c.active)?.cle ?? colonnes.find((c) => blocs.some((b) => b.colonne === c.cle))?.cle ?? colonnes[0]?.cle;
  const jourMobile = jourChoisi && colonnes.some((c) => c.cle === jourChoisi) ? jourChoisi : jourParDefaut;
  const colonnesAffichees = telephone ? colonnes.filter((c) => c.cle === jourMobile) : colonnes;

  return (
    <div className="scrollbar-fine overflow-x-auto rounded-lg border border-border bg-surface">
      <div className="grid min-w-[800px]" style={{ gridTemplateColumns: `56px repeat(${colonnes.length}, minmax(0, 1fr))` }}>
        <div className="flex items-center justify-center border-b border-line bg-paper/60">
          <span className="text-[9px] font-semibold uppercase tracking-wide text-ink-muted">Heure</span>
        </div>
        {colonnes.map((col) => (
          <div key={col.cle} className={`border-b border-l border-line px-2 py-3 text-center ${col.active ? "bg-accent-soft" : "bg-paper/60"}`}>
            <p className={`text-xs font-semibold capitalize ${col.active ? "text-accent" : "text-ink"}`}>{col.libelle}</p>
            {col.sousLibelle && <p className={`tabular mt-1 text-[10px] ${col.active ? "text-accent" : "text-ink-muted"}`}>{col.sousLibelle}</p>}
          </div>
        ))}

        <div className="relative bg-paper/30" style={{ height: hauteurTotale }}>
          {heures.map((m) => (
            <span key={m} className="tabular absolute right-2 -translate-y-1/2 text-[10px] text-ink-muted" style={{ top: ((m - debutMin) / 60) * HAUTEUR_HEURE }}>
              {String(Math.floor(m / 60)).padStart(2, "0")}h
            </span>
          ))}
        </div>

        {colonnes.map((col, index) => {
          const blocsColonne = blocs.filter((b) => b.colonne === col.cle);
          const dispositions = disposerEnColonnes(blocsColonne.map((b) => ({ id: b.id, debut: versMinutes(b.heureDebut), fin: versMinutes(b.heureFin) })));
          return (
            <div
              key={col.cle}
              className={`relative border-l border-line ${index % 2 === 1 ? "bg-paper/20" : "bg-surface"} ${onCliquerVide ? "cursor-crosshair hover:bg-accent/[0.025]" : ""}`}
              style={{ height: hauteurTotale }}
              onClick={
                onCliquerVide
                  ? (e) => {
                      if (e.target !== e.currentTarget) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const y = e.clientY - rect.top;
                      const brut = debutMin + (y / HAUTEUR_HEURE) * 60;
                      const arrondi = Math.round(brut / 15) * 15;
                      const h = Math.floor(arrondi / 60);
                      const m = arrondi % 60;
                      onCliquerVide(col.cle, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
                    }
                  : undefined
              }
            >
              {heures.map((m) => (
                <div key={m} className="pointer-events-none absolute left-0 right-0 border-t border-line/70" style={{ top: ((m - debutMin) / 60) * HAUTEUR_HEURE }} />
              ))}
              {heures.slice(0, -1).map((m) => (
                <div key={`${m}-demi`} className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-line/40" style={{ top: ((m + 30 - debutMin) / 60) * HAUTEUR_HEURE }} />
              ))}
              {col.active && nowMin !== null && nowMin >= debutMin && nowMin <= finMin && (
                <div className="pointer-events-none absolute left-0 right-0 z-20 flex items-center" style={{ top: ((nowMin - debutMin) / 60) * HAUTEUR_HEURE }}>
                  <span className="-ml-[3px] h-2 w-2 shrink-0 rounded-full bg-danger" />
                  <span className="h-px flex-1 bg-danger" />
                </div>
              )}
              {blocsColonne.map((b) => {
                const d = dispositions.get(b.id) ?? { colonne: 0, total: 1 };
                const top = ((versMinutes(b.heureDebut) - debutMin) / 60) * HAUTEUR_HEURE;
                const hauteur = Math.max(((versMinutes(b.heureFin) - versMinutes(b.heureDebut)) / 60) * HAUTEUR_HEURE, HAUTEUR_MIN_BLOC);
                const largeur = 100 / d.total;
                const gauche = largeur * d.colonne;
                const Elt = b.onClick ? "button" : "div";
                return (
                  <Elt
                    key={b.id}
                    type={b.onClick ? "button" : undefined}
                    onClick={b.onClick}
                    title={b.titre}
                    className={`absolute overflow-hidden rounded-md px-2 py-1 text-left transition-colors hover:z-30 focus-visible:z-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${b.onClick ? "cursor-pointer" : ""} ${b.className ?? ""}`}
                    style={{ ...b.style, top, height: hauteur, left: `calc(${gauche}% + 2px)`, width: `calc(${largeur}% - 4px)` }}
                  >
                    {b.contenu}
                  </Elt>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
    </div>
  );
}
