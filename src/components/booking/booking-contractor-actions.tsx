"use client";

import { useState } from "react";
import { Card, CardBody } from "@heroui/react";
import { Icon } from "@iconify/react";
import BookingAcceptAndPay from "@/components/booking/booking-accept-and-pay";
import BookingContractorRequestedCard from "@/components/booking/booking-contractor-requested-card";
import BookingPaidSummary from "@/components/booking/booking-paid-summary";
import type { BookingOut } from "@/types/api";

type Props = {
    booking: BookingOut;
    onUpdated: (booking: BookingOut) => void;
    onEdit?: () => void;
    /** «Ver mi reserva», después de pagar. */
    onDone?: () => void;
};

export default function BookingContractorActions({
    booking,
    onUpdated,
    onEdit,
    onDone,
}: Props) {
    // La reserva cambia de estado al pagar: esto mantiene visible la confirmación.
    const [justConfirmed, setJustConfirmed] = useState(false);

    if (justConfirmed) {
        return <BookingPaidSummary booking={booking} onUpdated={onUpdated} onDone={onDone} />;
    }

    if (booking.status === "requested") {
        return (
            <BookingContractorRequestedCard
                booking={booking}
                onUpdated={onUpdated}
                onEdit={onEdit}
            />
        );
    }

    // Un solo componente en los tres estados: aceptar cambia el estado a mitad del pago.
    if (["accepted", "contract_pending", "contract_signed"].includes(booking.status)) {
        return (
            <BookingAcceptAndPay
                booking={booking}
                onUpdated={onUpdated}
                onConfirmed={(confirmed) => {
                    setJustConfirmed(true);
                    onUpdated(confirmed);
                }}
            />
        );
    }

    if (booking.status === "cancelled") {
        return (
            <Card className="border border-danger/30 bg-danger/5 shadow-soft">
                <CardBody className="gap-2 p-6">
                    <div className="flex items-center gap-2">
                        <Icon
                            icon="material-symbols:cancel"
                            width={22}
                            className="text-danger shrink-0"
                        />
                        <p className="font-semibold text-foreground">
                            Reserva cancelada
                        </p>
                    </div>
                    <p className="text-sm text-default-600">
                        Esta reserva fue cancelada y no requiere más acciones.
                    </p>
                </CardBody>
            </Card>
        );
    }

    return null;
}
