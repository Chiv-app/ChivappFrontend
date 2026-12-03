"use client";

import { useEffect, useState, type ReactNode } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { Icon } from "@iconify/react";

type MapsRuntimeConfig = {
  apiKey: string;
  mapId: string;
};

let cachedMapsConfig: MapsRuntimeConfig | null = null;
let inflightMapsPromise: Promise<MapsRuntimeConfig> | null = null;

function loadMapsConfig(): Promise<MapsRuntimeConfig> {
  if (cachedMapsConfig) return Promise.resolve(cachedMapsConfig);
  const envKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();
  const envMapId =
    (process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "").trim() || "DEMO_MAP_ID";
  if (envKey) {
    cachedMapsConfig = { apiKey: envKey, mapId: envMapId };
    return Promise.resolve(cachedMapsConfig);
  }
  if (!inflightMapsPromise) {
    inflightMapsPromise = fetch("/api/maps/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string; mapId?: string } | null) => {
        const cfg: MapsRuntimeConfig = {
          apiKey: (data?.apiKey || "").trim(),
          mapId: (data?.mapId || "").trim() || "DEMO_MAP_ID",
        };
        cachedMapsConfig = cfg;
        return cfg;
      })
      .catch(() => {
        const cfg: MapsRuntimeConfig = { apiKey: "", mapId: "DEMO_MAP_ID" };
        cachedMapsConfig = cfg;
        return cfg;
      });
  }
  return inflightMapsPromise;
}

export function GoogleMapsShell({
  heightClass = "h-64",
  children,
}: {
  heightClass?: string;
  children: (cfg: { mapId: string }) => ReactNode;
}) {
  const [config, setConfig] = useState<MapsRuntimeConfig | null>(
    cachedMapsConfig,
  );

  useEffect(() => {
    if (config) return;
    let cancelled = false;
    void loadMapsConfig().then((cfg) => {
      if (!cancelled) setConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, [config]);

  if (!config) {
    return (
      <div
        className={`${heightClass} w-full animate-pulse rounded-xl border border-default-200 bg-default-100/70`}
      />
    );
  }

  if (!config.apiKey) {
    return (
      <div
        className={`${heightClass} w-full rounded-xl border border-dashed border-default-300 bg-default-50 flex flex-col items-center justify-center gap-2 p-4 text-center`}
      >
        <Icon icon="lucide:map-pin-off" width={24} className="text-default-400" />
        <p className="text-xs font-semibold text-default-700">
          Google Maps pendiente de activar
        </p>
        <p className="text-[11px] text-default-500 max-w-xs">
          Configura <code className="font-mono">GOOGLE_MAPS_API_KEY</code> en Cloud Run para habilitar el mapa interactivo.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={config.apiKey} language="es" region="PE">
      {children({ mapId: config.mapId })}
    </APIProvider>
  );
}
