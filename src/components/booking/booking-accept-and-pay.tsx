"use client";

import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Button, Checkbox, Input, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import BookingLocationLinks from "@/components/booking/booking-location-links";
import BookingMercadoPagoModal, { type PreparedPayment } from "@/components/booking/booking-mercadopago-modal";
import BookingReopenQuoteModal from "@/components/booking/booking-reopen-quote-modal";
import ContractDocumentView from "@/components/booking/contract-document-view";
import FirstBookingPromoBanner from "@/components/booking/first-booking-promo-banner";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useAuth } from "@/contexts/auth-context";
import { useCancellationPolicy } from "@/hooks/use-cancellation-policy";
import { formatBookingDate, formatBookingTime, formatCurrency } from "@/lib/booking-labels";
import { quoteValidity } from "@/lib/booking-status";
import { acceptQuote, confirmDirectBooking, getBooking, rejectQuote } from "@/lib/bookings";
import { formatClientCancellationRules } from "@/lib/cancellation-policy";
import { getBookingContract } from "@/lib/contracts";
import {
    contractorPayableTotal,
    estimateNormalServiceFee,
    isDirectExternalBooking,
    platformAppFeeAmount,
    platformFeeAmount,
    platformGatewayFeeAmount,
} from "@/lib/platform-fee";
import type { BookingOut, ContractOut } from "@/types/api";

const TERMS_ID = "accept-pay-terms";

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="min-w-0 text-default-600">{label}</dt>
            <dd className="shrink-0 whitespace-nowrap font-medium tabular-nums text-foreground">{value}</dd>
        </div>
    );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
    return (
        <details className="group rounded-2xl border border-default-200 bg-content1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-focus">
                {title}
                <Icon
                    icon="material-symbols:expand-more"
                    width={20}
                    className="shrink-0 text-default-500 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                />
            </summary>
            <div className="flex flex-col gap-4 px-4 pb-4">{children}</div>
        </details>
    );
}

/** Una sola pantalla para revisar la cotización, aceptar el acuerdo y pagar. */
export default function BookingAcceptAndPay({
    booking,
    onUpdated,
    onConfirmed,
}: {
    booking: BookingOut;
    onUpdated: (booking: BookingOut) => void;
    onConfirmed: (booking: BookingOut) => void;
}) {
    const { user } = useAuth();
    const policy = useCancellationPolicy();
    const [contract, setContract] = useState<ContractOut | null>(null);
    const [isLoadingContract, setIsLoadingContract] = useState(true);
    const [contractFailed, setContractFailed] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPaymentPending, setIsPaymentPending] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [isRejectOpen, setIsRejectOpen] = useState(false);
    const [isRejecting, setIsRejecting] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [address, setAddress] = useState(booking.location_address || "");
    const [description, setDescription] = useState(booking.event_description || "");

    const isDirect = isDirectExternalBooking(booking);
    const isSigned = booking.status === "contract_signed" || Boolean(contract?.contractor_signed);
    const price = booking.price_agreed != null ? Number(booking.price_agreed) : null;
    const total = contractorPayableTotal(booking) ?? 0;
    const fee = platformFeeAmount(booking);
    const appFee = platformAppFeeAmount(booking);
    const gatewayFee = platformGatewayFeeAmount(booking);
    const validity = quoteValidity(booking);

    const loadContract = useCallback(async () => {
        const loaded = await getBookingContract(booking.id);
        setContract(loaded);
        return loaded;
    }, [booking.id]);

    const showContract = useCallback(
        () =>
            Promise.resolve()
                .then(loadContract)
                .then(() => setContractFailed(false))
                .catch(() => setContractFailed(true))
                .finally(() => setIsLoadingContract(false)),
        [loadContract],
    );

    useEffect(() => {
        void showContract();
    }, [showContract]);

    /** Acepta el acuerdo (si falta) y deja la reserva lista para confirmar. */
    async function prepare(): Promise<PreparedPayment | null> {
        setError(null);
        if (!isSigned && !termsAccepted) {
            setError("Marca la casilla para aceptar el acuerdo.");
            document.getElementById(TERMS_ID)?.focus();
            return null;
        }
        const read = contract ?? (await loadContract());
        if (booking.status !== "accepted") {
            return {
                booking,
                contractBodySha256: read.body_sha256,
                signatureImageUrl: read.contractor_signature_url,
            };
        }
        const accepted = await acceptQuote(booking.id, { contract_body_sha256: read.body_sha256 ?? null });
        onUpdated(accepted);
        const current = await loadContract();
        if (current.body_sha256 !== read.body_sha256) {
            // Nadie acepta un texto que no leyó.
            setTermsAccepted(false);
            throw new Error("El acuerdo se actualizó. Revísalo y vuelve a aceptarlo para continuar.");
        }
        return { booking: accepted, contractBodySha256: current.body_sha256, signatureImageUrl: null };
    }

    async function confirmDirect() {
        setIsConfirming(true);
        try {
            const ready = await prepare();
            if (!ready) return;
            const confirmed = await confirmDirectBooking(booking.id, {
                accept_terms: true,
                signature_image_url: ready.signatureImageUrl ?? null,
                contract_body_sha256: ready.contractBodySha256 ?? null,
                location_address: address.trim() || undefined,
                location_reference: booking.location_reference || undefined,
                event_description: description.trim() || undefined,
            });
            onConfirmed(confirmed);
        } catch (err) {
            setError(err instanceof Error ? err.message : "No pudimos confirmar la reserva. Inténtalo de nuevo.");
        } finally {
            setIsConfirming(false);
        }
    }

    async function handlePaid() {
        try {
            onConfirmed(await getBooking(booking.id));
        } catch {
            // El pago ya está confirmado: la lista se pondrá al día al recargar.
            onConfirmed({ ...booking, status: "payment_retained" });
        }
    }

    async function handleReject() {
        setIsRejecting(true);
        try {
            const updated = await rejectQuote(booking.id);
            setIsRejectOpen(false);
            onUpdated(updated);
            addToast({ title: "Cotización rechazada", color: "success" });
        } catch (err) {
            addToast({
                title: "No se pudo rechazar",
                description: err instanceof Error ? err.message : "Inténtalo de nuevo.",
                color: "danger",
            });
        } finally {
            setIsRejecting(false);
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5">
                <h3 className="text-lg font-bold text-foreground">
                    {booking.musician_name?.trim() || "El músico"} te cotizó
                </h3>
                <p className="mt-0.5 text-sm text-default-600">
                    {booking.event_type} · {formatBookingDate(booking.event_date)} · {formatBookingTime(booking.start_time)}
                    {booking.end_time ? ` – ${formatBookingTime(booking.end_time)}` : ""}
                </p>
                <dl className="mt-4 flex flex-col gap-2">
                    <Row label="Tarifa del músico" value={price != null ? formatCurrency(price) : "—"} />
                    {isDirect ? (
                        <Row label="Comisión Chivapp" value={formatCurrency(0)} />
                    ) : booking.first_booking_promo_applied ? (
                        <Row label="Comisión y pasarela (gratis en tu 1.ª reserva)" value={formatCurrency(0)} />
                    ) : (
                        <>
                            {appFee > 0 ? <Row label="Comisión de servicio" value={formatCurrency(appFee)} /> : null}
                            {gatewayFee > 0 ? <Row label="Costo de pasarela" value={formatCurrency(gatewayFee)} /> : null}
                            {fee > 0 && appFee === 0 && gatewayFee === 0 ? (
                                <Row label="Comisión de servicio" value={formatCurrency(fee)} />
                            ) : null}
                        </>
                    )}
                    <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-default-200 pt-3">
                        <dt className="font-bold text-foreground">{isDirect ? "Pagas directo al músico" : "Total a pagar"}</dt>
                        <dd className="whitespace-nowrap text-2xl font-extrabold tabular-nums text-primary-text">
                            {formatCurrency(total)}
                        </dd>
                    </div>
                </dl>
                {validity ? (
                    <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-warning-text">
                        <Icon icon="material-symbols:schedule" width={18} aria-hidden="true" />
                        {validity}
                    </p>
                ) : null}
            </div>

            {booking.first_booking_promo_applied && price != null ? (
                <FirstBookingPromoBanner savedAmount={estimateNormalServiceFee(price)} compact />
            ) : null}

            {booking.musician_quote_notes ? (
                <div className="rounded-2xl border border-default-200 bg-content1 p-4">
                    <p className="text-sm font-semibold text-foreground">Mensaje del músico</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-default-700">{booking.musician_quote_notes}</p>
                </div>
            ) : null}

            <Fold title="Ver lugar y detalles del evento">
                <BookingLocationLinks
                    address={booking.location_address}
                    city={booking.location_city}
                    reference={booking.location_reference}
                />
                {booking.event_description ? (
                    <p className="whitespace-pre-wrap text-sm text-default-600">{booking.event_description}</p>
                ) : null}
            </Fold>

            <Fold title="Ver acuerdo y cancelación">
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-default-600">
                    {isDirect ? (
                        <li>El pago y cualquier devolución los coordinas directamente con el músico.</li>
                    ) : (
                        <>
                            <li>Tu dinero queda protegido por Chivapp hasta que termine el show.</li>
                            <li>
                                Si el músico cancela, recuperas el {policy.musician_fault_refund_percent} % de la tarifa. La
                                comisión de servicio y la pasarela no se devuelven.
                            </li>
                            <li>
                                Si cancelas tú: {formatClientCancellationRules(policy)}{" "}
                                <a
                                    href="/legal/reembolsos"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-primary-text underline underline-offset-2"
                                >
                                    Ver política completa
                                </a>
                            </li>
                            <li>Si algo sale mal, puedes reclamar hasta 24 horas después de que termine el show.</li>
                        </>
                    )}
                </ul>
                <ContractDocumentView
                    contract={contract}
                    bookingId={booking.id}
                    isLoading={isLoadingContract}
                    loadFailed={contractFailed}
                    onRetry={() => {
                        setIsLoadingContract(true);
                        void showContract();
                    }}
                    title="Acuerdo de servicio"
                    description="Al aceptar se guarda en PDF con fecha, hora, IP y huella digital."
                />
            </Fold>

            {isDirect ? (
                <div className="grid grid-cols-1 gap-4">
                    <Input
                        label="Dirección exacta del evento"
                        value={address}
                        onValueChange={setAddress}
                        variant="bordered"
                        maxLength={300}
                    />
                    <Textarea
                        label="Indicaciones para el músico (opcional)"
                        value={description}
                        onValueChange={setDescription}
                        variant="bordered"
                        minRows={2}
                    />
                </div>
            ) : null}

            {isPaymentPending ? null : isSigned ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-success-text">
                    <Icon icon="material-symbols:check-circle-outline" width={20} aria-hidden="true" />
                    Ya aceptaste el acuerdo
                </p>
            ) : (
                <div>
                    <Checkbox
                        id={TERMS_ID}
                        isSelected={termsAccepted}
                        isInvalid={Boolean(error) && !termsAccepted}
                        onValueChange={(checked) => {
                            setTermsAccepted(checked);
                            if (checked) setError(null);
                        }}
                        classNames={{ base: "min-h-11 max-w-full", label: "text-sm" }}
                    >
                        He leído y acepto el acuerdo y la política de cancelación
                    </Checkbox>
                    <p className="text-xs text-default-500">
                        Tu aceptación queda registrada con fecha, hora, IP y huella digital (SHA-256) en el PDF.
                    </p>
                </div>
            )}
            {error ? (
                <p role="alert" className="text-sm text-danger-text">
                    {error}
                </p>
            ) : null}

            {isDirect ? (
                <Button
                    color="primary"
                    size="lg"
                    radius="full"
                    className="font-bold"
                    isLoading={isConfirming}
                    onPress={() => void confirmDirect()}
                >
                    Aceptar y confirmar (sin cobro aquí)
                </Button>
            ) : (
                <BookingMercadoPagoModal
                    inline
                    booking={booking}
                    prepare={prepare}
                    amount={total}
                    initialPhone={user?.phone}
                    payLabel={isSigned ? "Pagar" : "Aceptar y pagar"}
                    onPendingChange={(pending) => setIsPaymentPending(pending !== null)}
                    onSuccess={() => void handlePaid()}
                />
            )}

            {isPaymentPending ? null : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button
                        variant="flat"
                        radius="full"
                        className="min-h-11 font-semibold"
                        onPress={() => setIsEditOpen(true)}
                    >
                        Editar solicitud
                    </Button>
                    <Button
                        color="danger"
                        variant="light"
                        radius="full"
                        className="min-h-11 font-semibold"
                        onPress={() => setIsRejectOpen(true)}
                    >
                        Rechazar
                    </Button>
                </div>
            )}

            <ConfirmDialog
                isOpen={isRejectOpen}
                onOpenChange={setIsRejectOpen}
                title="¿Rechazar esta cotización?"
                description="La solicitud se cerrará sin costo y le avisaremos al músico."
                confirmLabel="Rechazar cotización"
                cancelLabel="Volver"
                color="danger"
                isLoading={isRejecting}
                onConfirm={() => void handleReject()}
            />
            <BookingReopenQuoteModal
                booking={booking}
                isOpen={isEditOpen}
                onOpenChange={setIsEditOpen}
                onUpdated={onUpdated}
            />
        </div>
    );
}
