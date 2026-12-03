"use client";

import { useEffect, useMemo, useState } from "react";
import {
    AdvancedMarker,
    InfoWindow,
    Map,
    useMap,
} from "@vis.gl/react-google-maps";
import { GoogleMapsShell } from "@/components/ui/google-maps-shell";

export type LiveMapPoint = {
    key: string;
    lat: number;
    lng: number;
    label: string;
    color: string;
};

type Props = {
    points: LiveMapPoint[];
    className?: string;
};

function FitBounds({ serialized }: { serialized: string }) {
    const map = useMap();
    useEffect(() => {
        if (!map || !serialized) return;
        const coords = serialized
            .split("|")
            .filter(Boolean)
            .map((pair) => {
                const [latS, lngS] = pair.split(",");
                return { lat: Number(latS), lng: Number(lngS) };
            })
            .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (coords.length === 0) return;
        if (coords.length === 1) {
            map.setCenter(coords[0]);
            map.setZoom(15);
            return;
        }
        const bounds = new google.maps.LatLngBounds();
        coords.forEach((p) => bounds.extend(p));
        map.fitBounds(bounds, 48);
    }, [map, serialized]);
    return null;
}

export default function LiveLocationMapInner({ points, className }: Props) {
    const [activeKey, setActiveKey] = useState<string | null>(null);

    const defaultCenter = useMemo(() => {
        if (points.length === 0) return { lat: -12.0464, lng: -77.0428 };
        return { lat: points[0].lat, lng: points[0].lng };
    }, [points]);

    const serializedPoints = points
        .map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`)
        .join("|");

    const activePoint = points.find((p) => p.key === activeKey) ?? null;

    return (
        <GoogleMapsShell heightClass={`h-64 sm:h-80 ${className ?? ""}`}>
            {({ mapId }) => (
                <div
                    className={`relative h-64 sm:h-80 rounded-2xl overflow-hidden border border-default-200 isolate ${className ?? ""}`}
                >
                    <Map
                        defaultCenter={defaultCenter}
                        defaultZoom={14}
                        mapId={mapId}
                        gestureHandling="cooperative"
                        streetViewControl={false}
                        mapTypeControl={false}
                        internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
                        className="h-full w-full"
                    >
                        {points.map((point) => (
                            <AdvancedMarker
                                key={point.key}
                                position={{ lat: point.lat, lng: point.lng }}
                                title={point.label}
                                onClick={() => setActiveKey(point.key)}
                            >
                                <span
                                    style={{
                                        display: "block",
                                        width: 18,
                                        height: 18,
                                        borderRadius: 9999,
                                        background: point.color,
                                        border: "2px solid #fff",
                                        boxShadow: "0 1px 4px rgba(0,0,0,.35)",
                                    }}
                                />
                            </AdvancedMarker>
                        ))}
                        {activePoint && (
                            <InfoWindow
                                position={{ lat: activePoint.lat, lng: activePoint.lng }}
                                onCloseClick={() => setActiveKey(null)}
                            >
                                <p className="text-xs font-semibold text-slate-900">
                                    {activePoint.label}
                                </p>
                            </InfoWindow>
                        )}
                        <FitBounds serialized={serializedPoints} />
                    </Map>
                </div>
            )}
        </GoogleMapsShell>
    );
}
