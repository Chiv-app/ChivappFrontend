import {
    buildGoogleMapsUrl,
    parseLocationReference,
} from "@/lib/geocoding";
import LocationMapPreview from "@/components/ui/location-map-preview";
import type { BookingOut } from "@/types/api";
import { Icon } from "@iconify/react";
import { BOOKING_STATUS_LABELS, formatBookingDate } from "@/lib/booking-labels";
import { Button, Card, CardBody, Chip } from "@heroui/react";
import { formatClock } from "@/lib/event-duration";

function formatDuration(start: string, end: string | null) {
    if (!end) return null;
    try {
        const d1 = new Date(`1970-01-01T${start}`);
        const d2 = new Date(`1970-01-01T${end}`);
        if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return null;

        const diffMs = d2.getTime() - d1.getTime();
        const diffHrs = diffMs / (1000 * 60 * 60);

        if (diffHrs <= 0) return null;
        if (diffHrs === 1) return "1 hora";
        return `${diffHrs} horas`;
    } catch {
        return null;
    }
}

export default function BookingCommitmentCard({
    booking,
    onEdit,
}: {
    booking: BookingOut;
    onEdit?: () => void;
}) {
    const isMusician = booking.viewer_role === "member";
    const coords = parseLocationReference(booking.location_reference);
    const googleMapsUrl = buildGoogleMapsUrl({
        lat: coords?.lat,
        lng: coords?.lng,
        address: booking.location_address,
        city: booking.location_city,
    });
    const durationText = formatDuration(booking.start_time, booking.end_time);

    return (
        <Card
            className="w-full h-full shadow-lg border border-default-200/50 bg-content1 xl:sticky xl:top-24 rounded-2xl"
            radius="lg"
        >
            <CardBody className="p-6 sm:p-8 flex flex-col gap-8">
                {/* Cabecera */}
                <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold tracking-widest text-primary uppercase">
                            RESUMEN DEL EVENTO
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                            {onEdit ? (
                                <Button
                                    size="sm"
                                    variant="flat"
                                    className="shrink-0 whitespace-nowrap"
                                    onPress={onEdit}
                                    startContent={<Icon icon="lucide:pencil" width={14} />}
                                >
                                    Editar
                                </Button>
                            ) : null}
                            <Chip
                                size="sm"
                                variant="flat"
                                color="primary"
                                className="bg-primary/20 text-primary-text shrink-0 whitespace-nowrap"
                            >
                                <span className="flex items-center gap-1.5">
                                    <span className="size-1.5 rounded-full bg-primary" />
                                    {BOOKING_STATUS_LABELS[booking.status] || booking.status}
                                </span>
                            </Chip>
                        </div>
                    </div>
                    <h2 className="text-3xl font-extrabold text-foreground dark:text-white mt-2">
                        {booking.event_type}
                    </h2>
                </div>

                {/* Lista de Detalles */}
                <div className="flex flex-col gap-6">
                    {/* Fecha y Hora */}
                    <div className="flex gap-4">
                        <div className="flex items-center justify-center size-10 rounded-xl bg-content2/50 text-primary shrink-0">
                            <Icon icon="lucide:calendar" width={20} />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <p className="text-xs text-default-500 font-medium mb-1">Fecha y Hora</p>
                            <p className="text-base font-bold text-foreground dark:text-white text-balance leading-snug">
                                {formatBookingDate(booking.event_date)}
                            </p>
                            <p className="text-sm text-default-400 mt-1 flex items-center gap-1.5">
                                <span className="text-foreground dark:text-white font-medium">
                                    {formatClock(booking.start_time)}
                                </span>
                                {durationText ? (
                                    <>
                                        <span className="size-1 rounded-full bg-default-500" />
                                        <span>Duración aprox: {durationText}</span>
                                    </>
                                ) : null}
                            </p>
                        </div>
                    </div>

                    {/* Ubicación */}
                    <div className="flex gap-4">
                        <div className="flex items-center justify-center size-10 rounded-xl bg-content2/50 text-danger-400 shrink-0">
                            <Icon icon="lucide:map-pin" width={20} />
                        </div>
                        <div className="flex flex-col min-w-0 w-full">
                            <div className="flex items-start justify-between gap-4">
                                <p className="text-xs text-default-500 font-medium mb-1">Ubicación</p>
                                {googleMapsUrl && (
                                    <a
                                        href={googleMapsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs font-semibold text-primary flex items-center gap-1 hover:underline shrink-0"
                                    >
                                        <Icon icon="lucide:flag" width={14} />
                                        Ver en mapa
                                    </a>
                                )}
                            </div>
                            <p className="text-base font-bold text-foreground dark:text-white text-balance leading-snug">
                                {booking.location_address || "Dirección no especificada"}
                                {booking.location_city ? `, ${booking.location_city}` : ""}
                            </p>
                            {booking.location_reference && !coords ? (
                                <p className="text-sm text-default-400 mt-1">
                                    Ref: {booking.location_reference}
                                </p>
                            ) : coords &&
                              booking.location_address?.trim() &&
                              booking.location_address.trim().toLowerCase() !==
                                  "ubicación por confirmar" &&
                              (!booking.location_city?.trim() ||
                                  booking.location_address.trim().toLowerCase() !==
                                      booking.location_city.trim().toLowerCase()) ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-success-text mt-1">
                                    <Icon icon="material-symbols:my-location" width={14} />
                                    Punto GPS exacto confirmado
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning-text mt-1">
                                    <Icon icon="lucide:map-pin-off" width={14} />
                                    Dirección exacta por confirmar
                                </span>
                            )}
                            {(booking.location_address || coords) ? (
                                <div className="mt-3">
                                    <LocationMapPreview
                                        address={booking.location_address}
                                        city={booking.location_city}
                                        reference={booking.location_reference}
                                    />
                                </div>
                            ) : null}
                        </div>
                    </div>

                    {/* Cliente */}
                    <div className="flex gap-4">
                        <div className="flex items-center justify-center size-10 rounded-xl bg-content2/50 text-default-400 shrink-0">
                            <Icon icon="lucide:user" width={20} />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <p className="text-xs text-default-500 font-medium mb-1">
                                {isMusician ? "Músico solicitado" : "Cliente solicitante"}
                            </p>
                            <div className="flex items-center gap-2">
                                <p className="text-base font-bold text-foreground dark:text-white leading-snug">
                                    {isMusician
                                        ? booking.musician_name || "Músico"
                                        : booking.contractor_name || "Cliente particular"}
                                </p>
                                <Chip size="sm" variant="flat" className="bg-content2/60 text-default-500 h-5 px-1 text-xs">
                                    Verificado
                                </Chip>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mensaje del cliente */}
                {booking.event_description ? (
                    <div className="mt-4 flex flex-col gap-2">
                        <p className="text-xs text-default-500 font-medium">Mensaje del cliente:</p>
                        <div className="rounded-xl border border-default-100/5 bg-content2 p-4 relative">
                            <p className="text-[15px] italic text-default-600 leading-relaxed">
                                &ldquo;{booking.event_description}&rdquo;
                            </p>
                        </div>
                    </div>
                ) : null}
            </CardBody>
        </Card>
    );
}
