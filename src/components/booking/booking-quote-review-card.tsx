"use client";

import { useState } from "react";
import { Button, Card, CardBody, Chip, Divider } from "@heroui/react";
import { Icon } from "@iconify/react";
import BookingLocationLinks from "@/components/booking/booking-location-links";
import FirstBookingPromoBanner from "@/components/booking/first-booking-promo-banner";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import {
    formatBookingDate,
    formatBookingTime,
    formatCurrency,
    formatQuotedAt,
} from "@/lib/booking-labels";
import {
    contractorPayableTotal,
    estimateNormalServiceFee,
    isDirectExternalBooking,
    platformAppFeeAmount,
    platformFeeAmount,
    platformGatewayFeeAmount,
} from "@/lib/platform-fee";
import type { BookingOut } from "@/types/api";

type Props = {
    booking: BookingOut;
    isAccepting: boolean;
    isRejecting: boolean;
    onAccept: () => void;
    onReject: () => void;
};

export default function BookingQuoteReviewCard({
    booking,
    isAccepting,
    isRejecting,
    onAccept,
    onReject,
}: Props) {
    const [isRejectConfirmOpen, setIsRejectConfirmOpen] = useState(false);
    const total = booking.price_agreed != null ? Number(booking.price_agreed) : null;
    const isFirstBookingPromo = Boolean(booking.first_booking_promo_applied);
    const fee = platformFeeAmount(booking);
    const appFee = platformAppFeeAmount(booking);
    const gatewayFee = platformGatewayFeeAmount(booking);
    const contractorTotal = contractorPayableTotal(booking);
    const savedAmount = isFirstBookingPromo && total != null ? estimateNormalServiceFee(total) : 0;
    const quotedAt = formatQuotedAt(booking.quoted_at);

    return (
        <Card className="border border-primary/20 shadow-soft overflow-hidden">
            <div className="bg-gradient-to-br from-primary/10 via-primary/5 to-transparent px-6 py-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                            <Chip color="primary" variant="flat" size="sm">
                                Cotización recibida
                            </Chip>
                            {isFirstBookingPromo ? (
                                <Chip color="success" variant="flat" size="sm" className="font-semibold">
                                    0% comisión · 1ra contrata
                                </Chip>
                            ) : null}
                        </div>
                        <h2 className="text-2xl font-bold text-foreground">
                            Cotización del músico
                        </h2>
                        <p className="text-sm text-default-600 mt-2 max-w-xl">
                            Revisa el precio, las condiciones y la ubicación antes de decidir.
                            {quotedAt ? ` Enviada el ${quotedAt}.` : ""}
                        </p>
                    </div>
                    {contractorTotal != null ? (
                        <div className="w-full sm:w-auto rounded-3xl border border-primary/20 bg-content1/80 px-5 py-4 text-left sm:text-right shadow-soft shrink-0">
                            <p className="text-xs text-default-500">
                                {isDirectExternalBooking(booking)
                                    ? "Tarifa acordada"
                                    : "Total a pagar"}
                            </p>
                            <p className="text-3xl font-bold text-primary whitespace-nowrap tabular-nums">
                                {formatCurrency(contractorTotal)}
                            </p>
                        </div>
                    ) : null}
                </div>
            </div>

            <CardBody className="gap-6 p-6">
                {isFirstBookingPromo ? (
                    <FirstBookingPromoBanner savedAmount={savedAmount} />
                ) : null}

                <div className="rounded-2xl border border-default-200 bg-default-50/50 p-5">
                    <p className="font-semibold text-foreground mb-4">
                        {isDirectExternalBooking(booking)
                            ? "Resumen del acuerdo directo (0 % comisión)"
                            : "Desglose del pago único"}
                    </p>
                    <div className="flex flex-col gap-3 text-sm">
                        <div className="flex justify-between items-center gap-3">
                            <span className="text-default-600 min-w-0">Tarifa del artista</span>
                            <span className="font-medium text-foreground whitespace-nowrap shrink-0 tabular-nums">{total != null ? formatCurrency(total) : "—"}</span>
                        </div>
                        {isFirstBookingPromo ? (
                            <div className="flex justify-between items-center gap-3">
                                <span className="text-default-600 min-w-0">Comisión y pasarela (1ra contrata)</span>
                                <span className="inline-flex items-center gap-2 shrink-0 whitespace-nowrap tabular-nums">
                                    {savedAmount > 0 ? (
                                        <span className="text-xs text-default-400 line-through whitespace-nowrap">
                                            {formatCurrency(savedAmount)}
                                        </span>
                                    ) : null}
                                    <span className="font-bold text-success-text whitespace-nowrap">S/ 0.00</span>
                                </span>
                            </div>
                        ) : null}
                        {appFee > 0 && (
                            <div className="flex justify-between items-center gap-3">
                                <span className="text-default-600 min-w-0">
                                    Comisión de servicio
                                    {booking.platform_fee_percent != null && Number(booking.platform_fee_percent) > 0
                                        ? ` (${Number(booking.platform_fee_percent)} %)`
                                        : ""}
                                </span>
                                <span className="font-medium text-foreground whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(appFee)}</span>
                            </div>
                        )}
                        {gatewayFee > 0 && (
                            <div className="flex justify-between items-center gap-3">
                                <span className="text-default-600 min-w-0">Costo de pasarela</span>
                                <span className="font-medium text-foreground whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(gatewayFee)}</span>
                            </div>
                        )}
                        {fee > 0 && appFee === 0 && gatewayFee === 0 && (
                            <div className="flex justify-between items-center gap-3">
                                <span className="text-default-600 min-w-0">Tarifa de servicio</span>
                                <span className="font-medium text-foreground whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(fee)}</span>
                            </div>
                        )}
                        <Divider className="my-1" />
                        <div className="flex justify-between items-baseline gap-3 text-base">
                            <span className="font-bold text-foreground min-w-0">
                                {isDirectExternalBooking(booking)
                                    ? "Monto acordado (pago directo)"
                                    : "Total a pagar"}
                            </span>
                            <span className="text-lg font-extrabold text-primary whitespace-nowrap shrink-0 tabular-nums">{contractorTotal != null ? formatCurrency(contractorTotal) : "—"}</span>
                        </div>
                    </div>
                </div>
                {fee > 0 ? (
                    <p className="text-xs text-default-500 -mt-2">
                        * El músico recibe su tarifa íntegra. La tarifa de servicio incluye la comisión de la plataforma y los costos de procesamiento bancario.
                    </p>
                ) : null}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-default-200 p-4">
                        <div className="flex items-center gap-2 mb-3">
                            <Icon
                                icon="material-symbols:event"
                                width={20}
                                className="text-primary"
                            />
                            <p className="font-semibold text-foreground">Resumen del evento</p>
                        </div>
                        <div className="flex flex-col gap-2 text-sm">
                            <p>
                                <span className="text-default-500">Tipo: </span>
                                <span className="text-foreground">{booking.event_type}</span>
                            </p>
                            <p>
                                <span className="text-default-500">Fecha: </span>
                                <span className="text-foreground">
                                    {formatBookingDate(booking.event_date)}
                                </span>
                            </p>
                            <p>
                                <span className="text-default-500">Hora: </span>
                                <span className="text-foreground">
                                    {formatBookingTime(booking.start_time)}
                                    {booking.end_time
                                        ? ` – ${formatBookingTime(booking.end_time)}`
                                        : ""}
                                </span>
                            </p>
                        </div>
                    </div>

                    {booking.musician_quote_notes ? (
                        <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Icon
                                    icon="material-symbols:chat-info"
                                    width={20}
                                    className="text-warning"
                                />
                                <p className="font-semibold text-foreground">
                                    Notas del músico
                                </p>
                            </div>
                            <p className="text-sm text-default-700 leading-relaxed">
                                {booking.musician_quote_notes}
                            </p>
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-default-200 bg-default-50/50 p-4">
                            <p className="text-sm text-default-500">
                                El músico no agregó notas adicionales en esta cotización.
                            </p>
                        </div>
                    )}
                </div>

                <BookingLocationLinks
                    address={booking.location_address}
                    city={booking.location_city}
                    reference={booking.location_reference}
                />

                {booking.event_description ? (
                    <div className="rounded-2xl border border-default-200 p-4">
                        <p className="text-sm font-semibold text-foreground mb-2">
                            Tu solicitud original
                        </p>
                        <p className="text-sm text-default-600">{booking.event_description}</p>
                    </div>
                ) : null}

                <Divider />

                <div className="rounded-2xl border border-default-200 bg-default-50/60 p-4 space-y-3">
                    <p className="text-sm font-semibold text-foreground">
                        {isDirectExternalBooking(booking)
                            ? "¿Qué pasa después de aceptar esta cotización?"
                            : "¿Qué pasa después y cómo te protege Chivapp?"}
                    </p>
                    <ol className="flex flex-col gap-2 text-sm text-default-600">
                        <li className="flex items-start gap-2">
                            <Icon
                                icon="material-symbols:check-circle"
                                width={18}
                                className="text-success shrink-0 mt-0.5"
                            />
                            {isDirectExternalBooking(booking)
                                ? "Si aceptas, pasarás al acuerdo digital para confirmar los detalles de tu evento (pago acordado directamente con el músico, 0 % comisión en Chivapp)."
                                : "Si aceptas, pasarás al contrato digital para elegir repertorio, firmar y pagar de forma segura con Mercado Pago (aún no se realiza ningún cobro en este paso)."}
                        </li>
                        <li className="flex items-start gap-2">
                            <Icon
                                icon="material-symbols:shield-lock"
                                width={18}
                                className="text-primary shrink-0 mt-0.5"
                            />
                            {isDirectExternalBooking(booking)
                                ? "Esta reserva es de pago directo fuera de plataforma: Chivapp registra tu acuerdo y comprobante digital, mientras que el pago y cualquier ajuste se coordinan directamente con el músico."
                                : "Tu dinero queda protegido hasta que el evento se realice. Si el músico cancela, recibes el 100% de reembolso; si tú cancelas después de pagar, la devolución se calcula según la anticipación al evento estipulada en el contrato."}
                        </li>
                        <li className="flex items-start gap-2">
                            <Icon
                                icon="material-symbols:cancel"
                                width={18}
                                className="text-danger shrink-0 mt-0.5"
                            />
                            Si rechazas esta cotización, la solicitud se cerrará sin costo y el músico será notificado.
                        </li>
                    </ol>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
                    <Button
                        color="danger"
                        variant="flat"
                        radius="lg"
                        size="lg"
                        isLoading={isRejecting}
                        onPress={() => setIsRejectConfirmOpen(true)}
                        className="font-semibold w-full sm:w-auto sm:min-w-44"
                    >
                        Rechazar cotización
                    </Button>
                    <ConfirmDialog
                        isOpen={isRejectConfirmOpen}
                        onOpenChange={setIsRejectConfirmOpen}
                        title="¿Rechazar esta cotización?"
                        description="Si rechazas esta cotización, la solicitud se cerrará sin costo y el músico será notificado."
                        confirmLabel="Rechazar cotización"
                        cancelLabel="Volver"
                        color="danger"
                        isLoading={isRejecting}
                        onConfirm={() => {
                            setIsRejectConfirmOpen(false);
                            onReject();
                        }}
                    />
                    <Button
                        color="primary"
                        radius="lg"
                        size="lg"
                        isLoading={isAccepting}
                        onPress={onAccept}
                        className="font-semibold w-full sm:w-auto sm:min-w-52"
                        startContent={
                            <Icon icon="material-symbols:thumb-up" width={20} />
                        }
                    >
                        Aceptar cotización
                    </Button>
                </div>
            </CardBody>
        </Card>
    );
}
