"use client";

import { useEffect } from "react";
import { AdvancedMarker, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import { GoogleMapsShell } from "./google-maps-shell";

function Recenter({ lat, lng }: { lat: number; lng: number }) {
    const map = useMap();
    useEffect(() => {
        if (!map || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
        map.panTo({ lat, lng });
    }, [lat, lng, map]);
    return null;
}

type Props = {
    lat: number;
    lng: number;
};

export default function LocationMapPreviewInner({ lat, lng }: Props) {
    return (
        <GoogleMapsShell heightClass="h-52 sm:h-60">
            {({ mapId }) => (
                <div className="relative h-52 sm:h-60 rounded-2xl overflow-hidden border border-default-200 isolate">
                    <Map
                        defaultCenter={{ lat, lng }}
                        defaultZoom={16}
                        mapId={mapId}
                        gestureHandling="cooperative"
                        disableDefaultUI={false}
                        streetViewControl={false}
                        mapTypeControl={false}
                        internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
                        className="h-full w-full"
                    >
                        <AdvancedMarker position={{ lat, lng }}>
                            <Pin background="#0E7490" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                        </AdvancedMarker>
                        <Recenter lat={lat} lng={lng} />
                    </Map>
                </div>
            )}
        </GoogleMapsShell>
    );
}
