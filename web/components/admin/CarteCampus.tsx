"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import { Circle, LayersControl, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Crosshair, LocateFixed, Maximize2, Minimize2, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";

/** Centre de Brazzaville : point de départ quand aucune coordonnée n'est encore définie. */
const BRAZZAVILLE: [number, number] = [-4.2634, 15.2429];
const VERT = "#0b7a47";

/** Repère dessiné en HTML (pas d'image à charger), déplaçable à la souris ou au doigt. */
const REPERE = L.divIcon({
  className: "",
  html: `<span style="display:block;width:22px;height:22px;border-radius:9999px;background:${VERT};border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45)"></span>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

type Props = {
  lat: string;
  lng: string;
  rayon: string;
  /** Coordonnées choisies sur la carte (clic, glisser ou « Ma position »), arrondies au millionième de degré. */
  onChoisir: (lat: string, lng: string) => void;
  /** Change après chaque enregistrement : la vue se recadre sur le campus et son cercle. */
  recentrage?: number;
};

const arrondir = (v: number) => String(Math.round(v * 1e6) / 1e6);

function lirePoint(lat: string, lng: string): [number, number] | null {
  const a = Number(lat);
  const b = Number(lng);
  if (lat.trim() === "" || lng.trim() === "" || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return [a, b];
}

/** Un clic sur la carte place le campus à cet endroit. */
function ClicCarte({ onChoisir }: Pick<Props, "onChoisir">) {
  useMapEvents({ click: (e) => onChoisir(arrondir(e.latlng.lat), arrondir(e.latlng.lng)) });
  return null;
}

/** Cadre la vue sur le cercle du campus : au premier affichage, puis à chaque demande (bouton « Recentrer »). */
function Cadrage({ centre, rayon, demande }: { centre: [number, number]; rayon: number; demande: number }) {
  const carte = useMap();
  useEffect(() => {
    carte.fitBounds(L.latLng(centre).toBounds(Math.max(rayon, 40) * 2.4), { animate: demande > 0 });
    // Le cadrage suit les demandes explicites, pas chaque frappe dans les champs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carte, demande]);
  return null;
}

type Lieu = { nom: string; lat: number; lng: number };

/** Coordonnées collées telles quelles : « -4.2634, 15.2429 » (virgule, point-virgule ou espace entre les deux). */
const COORDONNEES = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/;

/**
 * Recherche d'un lieu par Nominatim (OpenStreetMap), appelé par le navigateur de l'administrateur :
 * d'abord au Congo, puis partout si rien n'y est trouvé. Une requête par validation, jamais à la frappe.
 */
async function chercherLieux(q: string, signal: AbortSignal): Promise<Lieu[]> {
  for (const auCongo of [true, false]) {
    const params = new URLSearchParams({ q, format: "jsonv2", limit: "6", "accept-language": "fr" });
    if (auCongo) params.set("countrycodes", "cg");
    const r = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal, headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error(`Nominatim ${r.status}`);
    const lieux = (await r.json()) as { display_name: string; lat: string; lon: string }[];
    if (lieux.length > 0) return lieux.map((l) => ({ nom: l.display_name, lat: Number(l.lat), lng: Number(l.lon) }));
  }
  return [];
}

/** Amène la vue sur le lieu trouvé, assez près pour distinguer les bâtiments. */
function Vol({ cible }: { cible: (Lieu & { n: number }) | null }) {
  const carte = useMap();
  useEffect(() => {
    if (cible) carte.flyTo([cible.lat, cible.lng], 17, { duration: 0.8 });
  }, [carte, cible]);
  return null;
}

/**
 * CU45 - Carte du campus : le repère et le cercle montrent la zone où le scan du QR est accepté (géorepérage).
 * Fond satellite (Esri World Imagery) ou plan (OpenStreetMap), au choix, chargé par le navigateur de l'administrateur uniquement.
 */
export default function CarteCampus({ lat, lng, rayon, onChoisir, recentrage = 0 }: Props) {
  const point = lirePoint(lat, lng);
  const metres = Number(rayon);
  const rayonValide = Number.isFinite(metres) && metres > 0 ? metres : null;
  const centre = point ?? BRAZZAVILLE;
  const [demande, setDemande] = useState(0);
  const [localisation, setLocalisation] = useState<"attente" | "refus" | null>(null);
  const [plein, setPlein] = useState(false);
  const [requete, setRequete] = useState("");
  const [resultats, setResultats] = useState<Lieu[] | null>(null);
  const [recherche, setRecherche] = useState<"attente" | "erreur" | null>(null);
  const [cible, setCible] = useState<(Lieu & { n: number }) | null>(null);
  const enCours = useRef<AbortController | null>(null);

  // Après un enregistrement, puis à chaque nouveau rayon saisi (une fois la frappe finie), le cercle entier reste visible.
  const recadrages = useRef({ recentrage, rayon: rayonValide });
  useEffect(() => {
    const avant = recadrages.current;
    recadrages.current = { recentrage, rayon: rayonValide };
    if (avant.recentrage !== recentrage) return setDemande((n) => n + 1);
    if (avant.rayon === rayonValide || rayonValide === null) return;
    const t = setTimeout(() => setDemande((n) => n + 1), 600);
    return () => clearTimeout(t);
  }, [recentrage, rayonValide]);

  useEffect(() => () => enCours.current?.abort(), []);

  const rechercher = async () => {
    const q = requete.trim();
    if (!q) return;
    const coords = COORDONNEES.exec(q);
    if (coords) {
      const p = lirePoint(coords[1], coords[2]);
      if (p) {
        setResultats(null);
        onChoisir(arrondir(p[0]), arrondir(p[1]));
        setDemande((n) => n + 1);
        return;
      }
    }
    enCours.current?.abort();
    const controle = new AbortController();
    enCours.current = controle;
    setRecherche("attente");
    try {
      const lieux = await chercherLieux(q, controle.signal);
      setResultats(lieux);
      setRecherche(null);
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setResultats(null);
        setRecherche("erreur");
      }
    }
  };

  const aller = (l: Lieu) => {
    setResultats(null);
    setCible((c) => ({ ...l, n: (c?.n ?? 0) + 1 }));
  };

  // En plein écran : Échap referme, et la page derrière ne défile plus.
  useEffect(() => {
    if (!plein) return;
    const fermer = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlein(false);
    };
    const debordement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", fermer);
    return () => {
      document.body.style.overflow = debordement;
      window.removeEventListener("keydown", fermer);
    };
  }, [plein]);

  const evenements = useMemo(
    () => ({
      dragend: (e: L.LeafletEvent) => {
        const p = (e.target as L.Marker).getLatLng();
        onChoisir(arrondir(p.lat), arrondir(p.lng));
      },
    }),
    [onChoisir],
  );

  const maPosition = () => {
    if (!navigator.geolocation) return setLocalisation("refus");
    setLocalisation("attente");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocalisation(null);
        onChoisir(arrondir(pos.coords.latitude), arrondir(pos.coords.longitude));
        setDemande((n) => n + 1);
      },
      () => setLocalisation("refus"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const bloc = (
    <div
      className={plein ? "fixed inset-0 z-[1200] flex flex-col gap-2 bg-paper p-3 sm:p-4" : "space-y-2"}
      role={plein ? "dialog" : undefined}
      aria-modal={plein || undefined}
      aria-label={plein ? "Carte du campus en plein écran" : undefined}
    >
      {plein && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-ink">Emplacement du campus</p>
            <p className="text-xs text-ink-muted">
              {point ? `${point[0]} ; ${point[1]}` : "Aucun point choisi"}
              {rayonValide ? ` · rayon ${rayonValide.toLocaleString("fr-FR")} m` : ""}
            </p>
          </div>
          <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90" onClick={() => setPlein(false)}>
            <Minimize2 size={14} /> Terminer
          </button>
        </div>
      )}
      <div className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={requete}
              onChange={(e) => setRequete(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void rechercher();
                } else if (e.key === "Escape" && resultats) {
                  e.stopPropagation();
                  setResultats(null);
                }
              }}
              placeholder="Rechercher un lieu (quartier, rue, établissement) ou coller des coordonnées"
              aria-label="Rechercher un lieu sur la carte"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-ink outline-none focus:border-accent"
            />
          </div>
          <button
            type="button"
            onClick={() => void rechercher()}
            disabled={recherche === "attente" || requete.trim() === ""}
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {recherche === "attente" ? "Recherche…" : "Rechercher"}
          </button>
        </div>
        {resultats && (
          <div className="absolute left-0 right-0 top-full z-[1100] mt-1 overflow-hidden rounded-lg border border-line bg-white shadow-lg">
            {resultats.length === 0 ? (
              <p className="px-3 py-2 text-sm text-ink-muted">Aucun lieu trouvé. Essayez un quartier ou une rue, ou cliquez directement sur la carte.</p>
            ) : (
              <ul className="max-h-64 overflow-auto">
                {resultats.map((l, i) => (
                  <li key={`${l.lat},${l.lng},${i}`}>
                    <button type="button" className="w-full px-3 py-2 text-left text-sm text-ink hover:bg-paper" onClick={() => aller(l)}>
                      {l.nom}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-line px-3 py-1 text-[11px] text-ink-muted">Recherche : © OpenStreetMap (Nominatim)</p>
          </div>
        )}
        {recherche === "erreur" && <p className="mt-1 text-xs text-danger">Recherche indisponible pour le moment : déplacez-vous sur la carte et cliquez sur le bâtiment.</p>}
        {cible && !resultats && <p className="mt-1 text-xs text-ink-muted">Lieu trouvé : cliquez maintenant sur le bâtiment pour y placer le campus.</p>}
      </div>
      <div className={plein ? "relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line" : "relative h-80 overflow-hidden rounded-xl border border-line sm:h-[26rem]"}>
        <MapContainer center={centre} zoom={15} scrollWheelZoom className="h-full w-full" attributionControl>
          {/* Satellite par défaut pour viser le bâtiment ; le plan garde les noms de rues. */}
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="Satellite">
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                maxZoom={19}
                attribution="Images &copy; Esri, Maxar, Earthstar Geographics"
              />
            </LayersControl.BaseLayer>
            <LayersControl.BaseLayer name="Plan">
              <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
            </LayersControl.BaseLayer>
          </LayersControl>
          <ClicCarte
            onChoisir={(a, b) => {
              setCible(null);
              onChoisir(a, b);
            }}
          />
          <Vol cible={cible} />
          <Cadrage centre={centre} rayon={rayonValide ?? 300} demande={demande} />
          {point && (
            <>
              {rayonValide && <Circle center={point} radius={rayonValide} pathOptions={{ color: "#ffffff", weight: 2.5, fillColor: VERT, fillOpacity: 0.2 }} />}
              <Marker position={point} icon={REPERE} draggable eventHandlers={evenements} />
            </>
          )}
        </MapContainer>
        <button
          type="button"
          onClick={() => setPlein((v) => !v)}
          title={plein ? "Réduire la carte (Échap)" : "Agrandir la carte"}
          aria-label={plein ? "Réduire la carte" : "Agrandir la carte"}
          className="absolute bottom-8 right-2.5 z-[1000] inline-flex items-center gap-1.5 rounded-md border-2 border-black/20 bg-white px-2.5 py-1.5 text-xs font-medium text-ink shadow-sm hover:bg-gray-50"
        >
          {plein ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {plein ? "Réduire" : "Agrandir"}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
        <span className="basis-full sm:basis-auto sm:flex-1">Cliquez sur la carte ou faites glisser le repère pour placer le campus ; le cercle montre la zone où le scan est accepté.</span>
        <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline" onClick={() => setDemande((n) => n + 1)}>
          <Crosshair size={12} /> Recentrer
        </button>
        <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-60" disabled={localisation === "attente"} onClick={maPosition}>
          <LocateFixed size={12} /> {localisation === "attente" ? "Localisation…" : "Ma position"}
        </button>
        {localisation === "refus" && <span className="basis-full text-danger">Position indisponible : autorisez la localisation dans le navigateur, ou cliquez sur la carte.</span>}
      </div>
    </div>
  );

  // Le plein écran est rendu directement dans <body> : un parent animé (transform) empêcherait « fixed » de couvrir tout l'écran.
  // Changer de parent recrée la carte, qui se recadre alors sur le campus.
  return plein ? createPortal(bloc, document.body) : bloc;
}
