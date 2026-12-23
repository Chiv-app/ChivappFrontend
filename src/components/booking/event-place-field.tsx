"use client";

import { useState } from "react";
import { Button, Input, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import LocationMapPickerField, { type MapLocation } from "@/components/ui/location-map-picker-field";
import { formatLocationReference, looksLikeSharedLocationText, parseLocationReference, resolveSharedLocation } from "@/lib/geocoding";

export type EventPlace = { address: string; city: string; point: MapLocation | null };

export const EMPTY_PLACE: EventPlace = { address: "", city: "", point: null };

/** Coordenadas del lugar en el formato que guarda el servidor, o null si no hay punto en el mapa. */
export function placeReference(place: EventPlace): string | null {
    const { point } = place;
    return point && Number.isFinite(point.lat) && Number.isFinite(point.lng)
        ? formatLocationReference(point.lat, point.lng)
        : null;
}

/** Une lo que se entendió del dictado con el lugar actual. Devuelve también cuántos datos llegaron. */
export function mergePlace(
    current: EventPlace,
    data: { location_address?: string | null; location_city?: string | null; location_reference?: string | null },
): { place: EventPlace; filled: number } {
    const point = data.location_reference ? parseLocationReference(data.location_reference) : null;
    const address = data.location_address || current.address;
    const city = data.location_city || current.city;
    return {
        place: {
            address,
            city,
            point: point ? { address, city: city || null, lat: point.lat, lng: point.lng } : current.point,
        },
        filled: [data.location_address, data.location_city, point].filter(Boolean).length,
    };
}

type Props = {
    value: EventPlace;
    onChange: (next: EventPlace) => void;
    isRequired?: boolean;
    error?: string | null;
    inputId: string;
};

/** Dirección, distrito y punto en el mapa. Acepta pegar una ubicación de WhatsApp o un enlace de Maps. */
export default function EventPlaceField({ value, onChange, isRequired = false, error, inputId }: Props) {
    const [showMap, setShowMap] = useState(false);

    async function resolve(text: string) {
        const found = await resolveSharedLocation(text).catch(() => null);
        if (!found) {
            addToast({
                title: "No pudimos leer esa ubicación",
                description: "Escribe la dirección o marca el punto en el mapa.",
                color: "warning",
            });
            return;
        }
        onChange({ address: found.address, city: found.city || value.city, point: found });
        setShowMap(true);
    }

    return (
        <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                    id={inputId}
                    className="sm:col-span-2"
                    label="Lugar o enlace de Maps"
                    labelPlacement="outside"
                    placeholder="Ej. Av. Grau 450"
                    isRequired={isRequired}
                    isInvalid={Boolean(error)}
                    errorMessage={error}
                    maxLength={255}
                    value={value.address}
                    onPaste={(e) => {
                        const pasted = e.clipboardData?.getData("text") ?? "";
                        if (looksLikeSharedLocationText(pasted)) {
                            e.preventDefault();
                            void resolve(pasted);
                        }
                    }}
                    onValueChange={(address) =>
                        onChange({ ...value, address, point: value.point ? { ...value.point, address } : null })
                    }
                    variant="bordered"
                    radius="lg"
                />
                <Input
                    label="Distrito o ciudad"
                    labelPlacement="outside"
                    placeholder="Ej. Barranco"
                    maxLength={120}
                    value={value.city}
                    onValueChange={(city) => onChange({ ...value, city, point: value.point ? { ...value.point, city } : null })}
                    variant="bordered"
                    radius="lg"
                />
            </div>
            <Button
                type="button"
                size="sm"
                variant="light"
                color="primary"
                radius="lg"
                className="min-h-10 self-start font-semibold"
                aria-expanded={showMap}
                onPress={() => setShowMap((v) => !v)}
                startContent={<Icon icon="lucide:map-pin" width={16} aria-hidden="true" />}
            >
                {showMap ? "Ocultar mapa" : value.point ? "Ver el punto en el mapa" : "Marcar en el mapa"}
            </Button>
            {showMap ? (
                <LocationMapPickerField
                    value={value.point}
                    onChange={(point) =>
                        onChange({
                            address: point?.address || value.address,
                            city: point?.city || value.city,
                            point,
                        })
                    }
                    fallbackQuery={[value.address.trim(), value.city.trim()].filter(Boolean).join(", ") || undefined}
                />
            ) : null}
        </div>
    );
}
