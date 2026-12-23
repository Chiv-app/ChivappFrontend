"use client";

import { useState } from "react";
import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import BookingGuestUpsellModal from "@/components/booking/booking-guest-upsell-modal";
import BookingRepertoirePicker from "@/components/booking/booking-repertoire-picker";
import { useAuth } from "@/contexts/auth-context";
import { isDirectExternalBooking } from "@/lib/platform-fee";
import type { BookingOut } from "@/types/api";

/** Después de pagar: lo opcional (canciones y contraseña) y el acceso a la reserva. */
export default function BookingPaidSummary({
    booking,
    onUpdated,
    onDone,
}: {
    booking: BookingOut;
    onUpdated: (booking: BookingOut) => void;
    onDone?: () => void;
}) {
    const { user, refresh } = useAuth();
    const [isPickingSongs, setIsPickingSongs] = useState(false);
    const [isPasswordOpen, setIsPasswordOpen] = useState(false);
    const isDirect = isDirectExternalBooking(booking);
    const optional = [
        {
            key: "songs",
            icon: "material-symbols:music-note",
            title: "Elegir canciones",
            detail: "Cuando quieras, antes del show",
            onPress: () => setIsPickingSongs((open) => !open),
            isVisible: true,
        },
        {
            key: "password",
            icon: "material-symbols:lock-outline",
            title: "Crear una contraseña",
            detail: "Opcional. También entras con un código",
            onPress: () => setIsPasswordOpen(true),
            isVisible: user?.has_password === false,
        },
    ].filter((item) => item.isVisible);

    return (
        <div className="flex flex-col gap-4">
            <div role="status" className="flex flex-col items-center gap-1 py-2 text-center">
                <Icon
                    icon="material-symbols:check-circle-outline"
                    width={44}
                    className="text-success-text"
                    aria-hidden="true"
                />
                <h3 className="text-xl font-bold text-foreground">Reserva confirmada</h3>
                <p className="text-sm text-default-600">
                    {isDirect
                        ? "Tu fecha quedó separada. El pago lo coordinas directamente con el artista."
                        : "Tu pago queda protegido hasta que termine el show."}
                </p>
            </div>
            {optional.map((item) => (
                <button
                    key={item.key}
                    type="button"
                    onClick={item.onPress}
                    aria-expanded={item.key === "songs" ? isPickingSongs : undefined}
                    className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-default-200 bg-content1 px-4 py-3 text-left hover:bg-default-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                    <Icon icon={item.icon} width={22} className="shrink-0 text-primary-text" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                        <span className="block text-xs text-default-600">{item.detail}</span>
                    </span>
                    <Icon icon="material-symbols:chevron-right" width={20} className="shrink-0 text-default-500" aria-hidden="true" />
                </button>
            ))}
            {isPickingSongs ? <BookingRepertoirePicker booking={booking} canEdit onUpdated={onUpdated} /> : null}
            {onDone ? (
                <Button color="primary" size="lg" radius="full" className="font-bold" onPress={onDone}>
                    Ver mi reserva
                </Button>
            ) : null}
            <BookingGuestUpsellModal
                isOpen={isPasswordOpen}
                onClose={() => setIsPasswordOpen(false)}
                onSkip={() => setIsPasswordOpen(false)}
                onSuccess={() => {
                    setIsPasswordOpen(false);
                    void refresh();
                }}
            />
        </div>
    );
}
