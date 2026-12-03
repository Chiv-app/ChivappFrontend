"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Button, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import { searchPlaces } from "@/lib/geocoding";
import "leaflet/dist/leaflet.css";

export type CoverageRing = {
  radius_km: number;
  surcharge: number;
  label?: string | null;
};

export type CoverageRadiusMapProps = {
  centerLat: number | null;
  centerLng: number | null;
  rings: CoverageRing[];
  defaultCityQuery?: string | null;
  compact?: boolean;
  onChange: (next: {
    centerLat: number | null;
    centerLng: number | null;
    rings: CoverageRing[];
  }) => void;
};

const DEFAULT_CENTER: [number, number] = [-12.0464, -77.0428]; // Lima

const RING_COLORS = [
  { stroke: "#0e7490", fill: "#06b6d4" },
  { stroke: "#059669", fill: "#10b981" },
  { stroke: "#d97706", fill: "#f59e0b" },
  { stroke: "#dc2626", fill: "#ef4444" },
  { stroke: "#7c3aed", fill: "#8b5cf6" },
];

const centerPinIcon = L.divIcon({
  className: "",
  html: `<div style="width:28px;height:36px;display:flex;align-items:flex-start;justify-content:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.35));">
    <svg width="28" height="36" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M16 0C7.163 0 0 7.163 0 16C0 27.2 14.2 40.6 15.1 41.4C15.6 41.9 16.4 41.9 16.9 41.4C17.8 40.6 32 27.2 32 16C32 7.163 24.837 0 16 0Z" fill="#0E7490"/>
      <circle cx="16" cy="15" r="6" fill="#FFFFFF"/>
    </svg>
  </div>`,
  iconSize: [28, 36],
  iconAnchor: [14, 35],
});

function ClickToSetCenter({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onSelect(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      );
    },
  });
  return null;
}

function RecenterMap({ lat, lng, maxRadiusKm }: { lat: number; lng: number; maxRadiusKm: number }) {
  const map = useMap();
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const zoom =
      maxRadiusKm <= 8 ? 12 : maxRadiusKm <= 20 ? 11 : maxRadiusKm <= 45 ? 10 : 9;
    map.setView([lat, lng], zoom, { animate: true });
  }, [lat, lng, maxRadiusKm, map]);
  return null;
}

export default function CoverageRadiusMapInner({
  centerLat,
  centerLng,
  rings,
  defaultCityQuery,
  compact = false,
  onChange,
}: CoverageRadiusMapProps) {
  const [citySearch, setCitySearch] = useState(defaultCityQuery || "");
  const [searching, setSearching] = useState(false);

  const hasCenter =
    typeof centerLat === "number" &&
    Number.isFinite(centerLat) &&
    typeof centerLng === "number" &&
    Number.isFinite(centerLng);

  const effectiveLat = hasCenter ? (centerLat as number) : DEFAULT_CENTER[0];
  const effectiveLng = hasCenter ? (centerLng as number) : DEFAULT_CENTER[1];

  const sortedRings = useMemo(
    () =>
      [...rings]
        .filter((r) => Number(r.radius_km) > 0)
        .sort((a, b) => a.radius_km - b.radius_km),
    [rings],
  );

  // Dibujar los círculos del más grande al más chico para que el más chico quede encima.
  const circlesForRender = useMemo(
    () =>
      sortedRings
        .map((ring, idx) => ({ ring, color: RING_COLORS[idx % RING_COLORS.length] }))
        .reverse(),
    [sortedRings],
  );

  const maxRadiusKm =
    sortedRings.length > 0 ? sortedRings[sortedRings.length - 1].radius_km : 15;

  async function handleCenterByCity() {
    const q = citySearch.trim();
    if (!q) return;
    setSearching(true);
    try {
      const results = await searchPlaces(q);
      if (results.length > 0) {
        const hit = results[0];
        onChange({
          centerLat: Number(hit.lat.toFixed(6)),
          centerLng: Number(hit.lng.toFixed(6)),
          rings:
            rings.length > 0
              ? rings
              : [
                  { radius_km: 10, surcharge: 0, label: "Zona cercana (sin recargo)" },
                  { radius_km: 25, surcharge: 50, label: "Zona intermedia" },
                  { radius_km: 50, surcharge: 120, label: "Zona alejada" },
                ],
        });
      }
    } finally {
      setSearching(false);
    }
  }

  function handleApplyPreset() {
    onChange({
      centerLat: effectiveLat,
      centerLng: effectiveLng,
      rings: [
        { radius_km: 10, surcharge: 0, label: "Zona cercana (sin recargo)" },
        { radius_km: 25, surcharge: 50, label: "Zona intermedia" },
        { radius_km: 50, surcharge: 120, label: "Zona alejada" },
      ],
    });
  }

  function handleAddRing() {
    const lastKm = sortedRings.length > 0 ? sortedRings[sortedRings.length - 1].radius_km : 0;
    const lastPrice = sortedRings.length > 0 ? sortedRings[sortedRings.length - 1].surcharge : 0;
    onChange({
      centerLat: effectiveLat,
      centerLng: effectiveLng,
      rings: [
        ...rings,
        {
          radius_km: Math.min(500, lastKm + 15),
          surcharge: lastKm === 0 ? 0 : lastPrice + 50,
          label: lastKm === 0 ? "Zona base" : `Hasta ${lastKm + 15} km`,
        },
      ],
    });
  }

  function updateRing(idx: number, patch: Partial<CoverageRing>) {
    onChange({
      centerLat: effectiveLat,
      centerLng: effectiveLng,
      rings: rings.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    });
  }

  function removeRing(idx: number) {
    onChange({
      centerLat: hasCenter ? centerLat : null,
      centerLng: hasCenter ? centerLng : null,
      rings: rings.filter((_, i) => i !== idx),
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-default-200/80 bg-default-50/50 p-3.5 sm:p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
            <Icon icon="lucide:radar" width={16} className="text-primary" />
            Cobertura por radio en el mapa
          </p>
          <p className="text-[11px] sm:text-xs text-default-500">
            Haz clic en el mapa para fijar tu punto base y define recargos por distancia (en km).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {rings.length === 0 && (
            <Button
              size="sm"
              color="primary"
              variant="flat"
              radius="full"
              className="text-xs font-semibold"
              onPress={handleApplyPreset}
            >
              Crear 3 radios típicos
            </Button>
          )}
          <Button
            size="sm"
            variant="bordered"
            radius="full"
            className="text-xs font-semibold"
            startContent={<Icon icon="lucide:plus" width={14} />}
            isDisabled={rings.length >= 10}
            onPress={handleAddRing}
          >
            Agregar radio
          </Button>
        </div>
      </div>

      {/* Buscador de ciudad/distrito para centrar el mapa rápido */}
      <div className="flex items-center gap-2">
        <Input
          size="sm"
          variant="bordered"
          radius="full"
          aria-label="Centrar mapa en ciudad o distrito"
          placeholder="Buscar tu ciudad o distrito base (ej. Ayacucho, Miraflores)..."
          value={citySearch}
          onValueChange={setCitySearch}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleCenterByCity();
            }
          }}
        />
        <Button
          size="sm"
          variant="flat"
          radius="full"
          className="font-semibold shrink-0"
          isLoading={searching}
          onPress={() => void handleCenterByCity()}
        >
          Ubicar
        </Button>
      </div>

      {/* Mapa interactivo Leaflet */}
      <div
        className={`w-full overflow-hidden rounded-xl border border-default-200 ${
          compact ? "h-52 sm:h-60" : "h-64 sm:h-72"
        }`}
      >
        <MapContainer
          center={[effectiveLat, effectiveLng]}
          zoom={11}
          scrollWheelZoom={false}
          className="h-full w-full z-0"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToSetCenter
            onSelect={(lat, lng) =>
              onChange({ centerLat: lat, centerLng: lng, rings })
            }
          />
          <RecenterMap
            lat={effectiveLat}
            lng={effectiveLng}
            maxRadiusKm={maxRadiusKm}
          />
          {hasCenter && (
            <Marker position={[effectiveLat, effectiveLng]} icon={centerPinIcon} />
          )}
          {hasCenter &&
            circlesForRender.map(({ ring, color }, i) => (
              <Circle
                key={`${ring.radius_km}-${i}`}
                center={[effectiveLat, effectiveLng]}
                radius={ring.radius_km * 1000}
                pathOptions={{
                  color: color.stroke,
                  fillColor: color.fill,
                  fillOpacity: 0.14,
                  weight: 2,
                }}
              />
            ))}
        </MapContainer>
      </div>

      {/* Lista editable de anillos */}
      {rings.length > 0 && (
        <div className="flex flex-col gap-2">
          {rings.map((ring, idx) => {
            const color = RING_COLORS[idx % RING_COLORS.length];
            return (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-default-200/80 bg-content1 p-2.5"
              >
                <div className="sm:col-span-5 flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: color.stroke }}
                    aria-hidden="true"
                  />
                  <Input
                    size="sm"
                    variant="bordered"
                    aria-label="Nombre del anillo"
                    placeholder="Ej. Zona cercana"
                    value={ring.label || ""}
                    onValueChange={(v) => updateRing(idx, { label: v })}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    size="sm"
                    type="number"
                    min={1}
                    max={500}
                    variant="bordered"
                    aria-label="Radio en kilómetros"
                    endContent={<span className="text-xs text-default-400">km</span>}
                    value={String(ring.radius_km)}
                    onValueChange={(v) =>
                      updateRing(idx, { radius_km: Math.max(1, Number(v) || 1) })
                    }
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    size="sm"
                    type="number"
                    min={0}
                    variant="bordered"
                    aria-label="Recargo en soles"
                    startContent={<span className="text-xs text-default-400">S/</span>}
                    value={String(ring.surcharge)}
                    onValueChange={(v) =>
                      updateRing(idx, { surcharge: Math.max(0, Number(v) || 0) })
                    }
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    isIconOnly
                    size="sm"
                    color="danger"
                    variant="light"
                    aria-label="Quitar radio"
                    onPress={() => removeRing(idx)}
                  >
                    <Icon icon="lucide:trash-2" width={15} />
                  </Button>
                </div>
              </div>
            );
          })}
          <p className="text-[11px] text-default-500">
            Si un cliente comparte su ubicación más allá del radio máximo ({maxRadiusKm} km), el asistente te derivará la consulta para cotizar el traslado.
          </p>
        </div>
      )}
    </div>
  );
}
