"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import L from "leaflet";
import { Circle, LayersControl, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Crosshair, LocateFixed, Maximize2, Minimize2 } from "lucide-react";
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
    carte.fitBounds(L.latLng(centre).toBounds(Math.max(rayon, 100) * 2.4), { animate: demande > 0 });
    // Le cadrage suit les demandes explicites, pas chaque frappe dans les champs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carte, demande]);
  return null;
}

/**
 * CU45 - Carte du campus : le repère et le cercle montrent la zone où le scan du QR est accepté (géorepérage).
 * Fond satellite (Esri World Imagery) ou plan (OpenStreetMap), au choix, chargé par le navigateur de l'administrateur uniquement.
 */
export default function CarteCampus({ lat, lng, rayon, onChoisir }: Props) {
  const point = lirePoint(lat, lng);
  const metres = Number(rayon);
  const rayonValide = Number.isFinite(metres) && metres > 0 ? metres : null;
  const centre = point ?? BRAZZAVILLE;
  const [demande, setDemande] = useState(0);
  const [localisation, setLocalisation] = useState<"attente" | "refus" | null>(null);
  const [plein, setPlein] = useState(false);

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
          <ClicCarte onChoisir={onChoisir} />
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
