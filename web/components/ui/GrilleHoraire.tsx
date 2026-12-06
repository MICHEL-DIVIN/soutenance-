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
 * selon leur heure réelle sur un axe commun, pas une liste de cartes empilées par jour - ça rend la densité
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
  /** Couleurs spécifiques à ce bloc (teinte par matière, etc.) - en complément de `className`, jamais une
   * classe Tailwind construite dynamiquement à partir d'une variable (le scanner statique ne la verrait pas). */
  style?: CSSProperties;
  titre?: string;
  onClick?: () => void;
};

export type ColonneHoraire = { cle: string; libelle: string; sousLibelle?: string; active?: boolean };

const HAUTEUR_HEURE = 56; // px par heure - densité proche de Google Calendar (48-60px/h)
const HAUTEUR_MIN_BLOC = 26;

function versMinutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

/** Empaquetage glouton des blocs qui se chevauchent dans une même colonne, en lanes côte à côte - même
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
  debut = "07:30",
  fin = "19:30",
  heureActuelle,
  onCliquerVide,
}: {
  colonnes: ColonneHoraire[];
  blocs: BlocHoraire[];
  debut?: string;
  fin?: string;
  /** Heure "HH:MM" à afficher comme ligne « maintenant » sur la colonne `active` - omis si hors fenêtre. */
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
  // On affiche UN jour à la fois sur toute la largeur, choisi dans une rangée de jours - comme l'agenda du
  // téléphone. Par défaut : aujourd'hui, sinon le premier jour qui a des blocs.
  const telephone = useEstTelephone();
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const jourParDefaut = colonnes.find((c) => c.active)?.cle ?? colonnes.find((c) => blocs.some((b) => b.colonne === c.cle))?.cle ?? colonnes[0]?.cle;
  const jourMobile = jourChoisi && colonnes.some((c) => c.cle === jourChoisi) ? jourChoisi : jourParDefaut;
  const colonnesAffichees = telephone ? colonnes.filter((c) => c.cle === jourMobile) : colonnes;

  return (
    <div className="flex flex-col gap-3">
      {telephone && (
        <div className="scrollbar-hidden -mx-1 flex gap-1.5 overflow-x-auto px-1" role="tablist" aria-label="Jour affiché">
          {colonnes.map((col) => {
            const choisi = col.cle === jourMobile;
            const nombre = blocs.filter((b) => b.colonne === col.cle).length;
            return (
              <button
                key={col.cle}
                type="button"
                role="tab"
                aria-selected={choisi}
                onClick={() => setJourChoisi(col.cle)}
                className={`flex min-w-[52px] flex-1 flex-col items-center rounded-2xl px-2 py-2 transition-colors ${
                  choisi ? "bg-accent text-white shadow-sm" : col.active ? "bg-accent-soft text-accent" : "bg-surface text-ink"
                }`}
              >
                <span className={`text-[11px] font-semibold uppercase ${choisi ? "text-white/80" : "text-ink-muted"}`}>{col.libelle}</span>
                {col.sousLibelle && <span className="tabular text-base font-bold leading-tight">{col.sousLibelle}</span>}
                <span className={`mt-1 h-1.5 w-1.5 rounded-full ${nombre === 0 ? "bg-transparent" : choisi ? "bg-white" : "bg-accent"}`} aria-hidden="true" />
                <span className="sr-only">{nombre} élément(s)</span>
              </button>
            );
          })}
        </div>
      )}
    <div className="scrollbar-fine overflow-x-auto rounded-2xl border border-border bg-surface shadow-[0_3px_14px_rgba(30,42,59,0.045)]">
      <div className={`grid ${telephone ? "" : "min-w-[760px]"}`} style={{ gridTemplateColumns: `52px repeat(${colonnesAffichees.length}, minmax(0, 1fr))` }}>
        {/* Sur téléphone, le jour est déjà indiqué par la rangée de jours au-dessus : pas d'en-tête de colonne. */}
        {!telephone && <div className="border-b border-line" />}
        {!telephone &&
          colonnesAffichees.map((col) => (
            <div key={col.cle} className={`border-b border-l border-line px-2 py-2.5 text-center ${col.active ? "bg-accent-soft" : ""}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-wide ${col.active ? "text-accent" : "text-ink-muted"}`}>{col.libelle}</p>
              {col.sousLibelle && <p className={`tabular mt-0.5 text-sm font-semibold ${col.active ? "text-accent" : "text-ink"}`}>{col.sousLibelle}</p>}
            </div>
          ))}

        <div className="relative" style={{ height: hauteurTotale }}>
          {heures.map((m) => (
            <span key={m} className="tabular absolute right-2 -translate-y-1/2 text-[10px] text-ink-muted" style={{ top: ((m - debutMin) / 60) * HAUTEUR_HEURE }}>
              {String(Math.floor(m / 60)).padStart(2, "0")}h
            </span>
          ))}
        </div>

        {colonnesAffichees.map((col) => {
          const blocsColonne = blocs.filter((b) => b.colonne === col.cle);
          const dispositions = disposerEnColonnes(blocsColonne.map((b) => ({ id: b.id, debut: versMinutes(b.heureDebut), fin: versMinutes(b.heureFin) })));
          return (
            <div
              key={col.cle}
              className="relative border-l border-line"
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
                    className={`absolute overflow-hidden rounded-lg px-2 py-1 text-left transition-[box-shadow] hover:z-30 hover:shadow-md focus-visible:z-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${b.className ?? ""}`}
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
