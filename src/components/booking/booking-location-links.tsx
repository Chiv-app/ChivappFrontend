import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
    buildGoogleMapsUrl,
    parseLocationReference,
} from "@/lib/geocoding";

type Props = {
    address: string;
    city: string | null;
    reference: string | null;
};

export default function BookingLocationLinks({ address, city, reference }: Props) {
    const coords = parseLocationReference(reference);
    const googleMapsUrl = buildGoogleMapsUrl({
        lat: coords?.lat,
        lng: coords?.lng,
        address,
        city,
    });

    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-default-200 bg-default-50/50 p-4 h-full">
            <div>
                <p className="text-sm text-default-500">Ubicación del evento</p>
                <p className="text-sm font-medium text-foreground mt-1">{address}</p>
                {city ? <p className="text-sm text-default-600 mt-0.5">{city}</p> : null}
            </div>

            {googleMapsUrl && (
                <div className="flex flex-wrap gap-2">
                    <Button
                        as="a"
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="sm"
                        color="primary"
                        variant="flat"
                        radius="lg"
                        startContent={
                            <Icon icon="material-symbols:map" width={18} height={18} />
                        }
                    >
                        Abrir en Google Maps
                    </Button>
                </div>
            )}
        </div>
    );
}
