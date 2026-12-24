import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { useState, useTransition } from "react";
import type { BookingOut } from "@/types/api";
import { Icon } from "@iconify/react";
import {
    Button,
    Textarea,
    Input,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Switch,
    addToast,
} from "@heroui/react";
import { quoteBooking, rejectBooking, updateBooking } from "@/lib/bookings";
import FeeUnknownNote from "@/components/booking/fee-unknown-note";
import OutsideHoursNotice from "@/components/booking/outside-hours-notice";
import { usePlatformFee } from "@/hooks/use-platform-fee";
import CancelBookingModal from "@/components/booking/cancel-booking-modal";
import {
    contractorPayableTotal,
    isDirectExternalBooking,
    platformFeeAmount,
} from "@/lib/platform-fee";
import { parseSoles, priceError } from "@/lib/money-input";
import { formatCurrency } from "@/lib/booking-labels";

const DRAFT_STORAGE_PREFIX = "chivapp_quote_draft_";

type LocalQuoteDraft = {
    priceAgreed?: string;
    quoteNotes?: string;
    locationAddress?: string;
    locationCity?: string;
};

/** Deja el precio y las notas anteriores listos al volver a cotizar. */
export function saveQuoteDraft(bookingId: string, draft: LocalQuoteDraft) {
    try {
        window.localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${bookingId}`, JSON.stringify(draft));
    } catch {
        // Sin almacenamiento, el formulario empieza vacío.
    }
}

export default function BookingQuoteForm({
    booking,
    onUpdated,
}: {
    booking: BookingOut;
    onUpdated?: (updated: BookingOut) => void;
}) {
    const isEditMode =
        booking.status === "accepted" ||
        (booking.status === "requested" && booking.price_agreed != null);

    const [priceAgreed, setPriceAgreed] = useState<string>(() => {
        if (booking.price_agreed != null) return booking.price_agreed.toString();
        if (typeof window !== "undefined") {
            try {
                const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${booking.id}`);
                if (raw) {
                    const parsed = JSON.parse(raw) as LocalQuoteDraft;
                    if (parsed.priceAgreed) return parsed.priceAgreed;
                }
            } catch {
                // Ignore storage errors
            }
        }
        return "";
    });
    const [quoteNotes, setQuoteNotes] = useState<string>(() => {
        if (booking.musician_quote_notes) return booking.musician_quote_notes;
        if (typeof window !== "undefined") {
            try {
                const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${booking.id}`);
                if (raw) {
                    const parsed = JSON.parse(raw) as LocalQuoteDraft;
                    if (parsed.quoteNotes) return parsed.quoteNotes;
                }
            } catch {
                // Ignore storage errors
            }
        }
        return "";
    });
    const [locationAddress, setLocationAddress] = useState(booking.location_address || "");
    const [locationCity, setLocationCity] = useState(booking.location_city || "");
    const [isDirectMode, setIsDirectMode] = useState<boolean>(() =>
        isDirectExternalBooking(booking),
    );
    const [isCancelOpen, setIsCancelOpen] = useState(false);
    const [isRejectOpen, setIsRejectOpen] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");

    const { percent: feePercent, failed: feeFailed, retry: retryFee } = usePlatformFee();

    const [isPendingSubmit, startSubmit] = useTransition();
    const [isPendingReject, startReject] = useTransition();
    const isSubmitting = isPendingSubmit;
    const isRejecting = isPendingReject;

    const [showPriceError, setShowPriceError] = useState(false);
    const priceProblem = priceError(priceAgreed);
    const visiblePriceProblem = showPriceError ? priceProblem : null;
    const priceNum = parseSoles(priceAgreed) ?? 0;
    const isFeeUnknown = !isDirectMode && feePercent == null;
    const effectiveFeePercent = isDirectMode ? 0 : (feePercent ?? 0);

    const contractorTotalPreview = contractorPayableTotal({
        price_agreed: priceNum,
        platform_fee_percent: effectiveFeePercent,
    });

    const feePreview = platformFeeAmount({
        price_agreed: priceNum,
        platform_fee_percent: effectiveFeePercent,
    });

    const handleDraft = () => {
        startSubmit(async () => {
            try {
                if (typeof window !== "undefined") {
                    const draftPayload: LocalQuoteDraft = {
                        priceAgreed,
                        quoteNotes,
                        locationAddress,
                        locationCity,
                    };
                    window.localStorage.setItem(
                        `${DRAFT_STORAGE_PREFIX}${booking.id}`,
                        JSON.stringify(draftPayload),
                    );
                }
                const res = await updateBooking(booking.id, {
                    location_address: locationAddress,
                    location_city: locationCity,
                });
                onUpdated?.(res);
                addToast({
                    title: "Borrador guardado en este dispositivo",
                    description:
                        "El monto y las notas quedaron guardados localmente en tu navegador (aún no se envían al cliente).",
                    color: "success",
                });
            } catch (err) {
                addToast({
                    title: "Error al guardar",
                    description: err instanceof Error ? err.message : "Error desconocido",
                    color: "danger",
                });
            }
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const numericPrice = parseSoles(priceAgreed);
        if (priceProblem || numericPrice == null) {
            setShowPriceError(true);
            document.getElementById("quote-price-input")?.focus();
            return;
        }

        startSubmit(async () => {
            try {
                const res = await quoteBooking(booking.id, {
                    price_agreed: numericPrice,
                    musician_quote_notes: quoteNotes,
                    location_address: locationAddress || booking.location_address,
                    location_city: locationCity || booking.location_city || undefined,
                    location_reference: booking.location_reference ?? undefined,
                    payment_mode: isDirectMode ? "direct" : "platform",
                });
                if (typeof window !== "undefined") {
                    window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${booking.id}`);
                }
                onUpdated?.(res);
                addToast({ title: "Cotización enviada", color: "success" });
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : "Error al enviar";
                addToast({ title: msg || "Error al enviar", color: "danger" });
            }
        });
    };

    const handleReject = () => {
        // Tras enviar la cotización ya no se puede "rechazar": se cancela con la política vigente.
        if (booking.status !== "requested") {
            setIsCancelOpen(true);
            return;
        }
        setIsRejectOpen(true);
    };

    const confirmReject = () => {
        const trimmedReason = rejectionReason.trim() || "No puedo atender la solicitud.";
        startReject(async () => {
            try {
                const res = await rejectBooking(booking.id, {
                    rejection_reason: trimmedReason,
                });
                setIsRejectOpen(false);
                onUpdated?.(res);
                addToast({ title: "Reserva rechazada", color: "success" });
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : "Error al rechazar";
                addToast({ title: msg || "Error al rechazar", color: "danger" });
            }
        });
    };

    return (
        <div className="w-full h-full flex flex-col rounded-2xl border border-default-200/60 bg-content1 p-4 sm:p-5">
            <CancelBookingModal
                bookingId={booking.id}
                isOpen={isCancelOpen}
                onOpenChange={setIsCancelOpen}
                onCancelled={(updated) => onUpdated?.(updated)}
            />
            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isRejectOpen}
                onOpenChange={setIsRejectOpen}
                placement="center"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-1">
                                Rechazar solicitud
                            </ModalHeader>
                            <ModalBody>
                                <p className="text-sm text-default-600">
                                    Indica opcionalmente el motivo del rechazo para que el cliente sepa por qué no puedes atender el evento.
                                </p>
                                <Textarea
                                    label="Motivo del rechazo"
                                    placeholder="Ej. Ya tengo otro compromiso agendado en ese horario."
                                    value={rejectionReason}
                                    onValueChange={setRejectionReason}
                                    minRows={3}
                                    variant="bordered"
                                />
                            </ModalBody>
                            <ModalFooter>
                                <Button
                                    variant="flat"
                                    onPress={onClose}
                                    isDisabled={isRejecting}
                                >
                                    Volver
                                </Button>
                                <Button
                                    color="danger"
                                    onPress={confirmReject}
                                    isLoading={isRejecting}
                                >
                                    Confirmar rechazo
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
            <div className="flex items-start justify-between gap-4 mb-2">
                <div>
                    <h2 className="text-2xl font-bold text-foreground">
                        {isEditMode ? "Editar cotización" : "Enviar cotización"}
                    </h2>
                    <p className="text-sm text-default-500 mt-1">
                        Escribe el monto neto que quieres recibir. El cliente tendrá 48 horas para aceptar, o hasta que empiece el show si falta menos.
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-8 mt-6">
                {/* DETALLES SECTION */}
                <div className="flex flex-col gap-4">
                    <p className="text-xs text-default-500 font-semibold uppercase tracking-wider">Detalles del evento</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            label="Dirección exacta del evento"
                            value={locationAddress}
                            onValueChange={setLocationAddress}
                            variant="bordered"
                            radius="lg"
                        />
                        <Input
                            label="Distrito o ciudad"
                            value={locationCity}
                            onValueChange={setLocationCity}
                            variant="bordered"
                            radius="lg"
                        />
                    </div>
                </div>

                <OutsideHoursNotice eventDate={booking.event_date} startTime={booking.start_time} />

                {/* PRECIO SECTION */}
                <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-end">
                        <label
                            htmlFor="quote-price-input"
                            className="text-xs font-bold text-default-600 uppercase tracking-wider"
                        >
                            Lo que tú recibes (PEN)
                        </label>
                        <span className="text-xs text-default-500">Moneda: Soles (S/)</span>
                    </div>

                    <div className="flex items-center rounded-xl border border-default-200 bg-default-100 px-5 py-2 h-[72px] focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus transition-colors">
                        <span className="text-default-500 text-2xl font-medium mr-3" aria-hidden="true">S/</span>
                        <input
                            id="quote-price-input"
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            aria-required="true"
                            aria-invalid={Boolean(visiblePriceProblem)}
                            aria-describedby={visiblePriceProblem ? "quote-price-error" : undefined}
                            value={priceAgreed}
                            onChange={(e) => setPriceAgreed(e.target.value)}
                            onBlur={() => setShowPriceError(priceAgreed.trim() !== "")}
                            className="bg-transparent text-foreground text-3xl font-bold flex-1 outline-none w-full"
                            placeholder="0.00"
                        />
                    </div>
                    {visiblePriceProblem ? (
                        <p id="quote-price-error" role="alert" className="text-sm text-danger-text">
                            {visiblePriceProblem}
                        </p>
                    ) : null}

                    <div className="rounded-xl border border-default-200 bg-default-50/50 px-5 py-4 flex flex-col gap-3 mt-2">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground">
                                    Omitir pago en plataforma (ya pagó o acordó por otra vía)
                                </p>
                                <p className="text-xs text-default-500 mt-0.5 leading-relaxed">
                                    0% de comisión. El cliente no pasará por Mercado Pago: solo completará sus datos pendientes y firmará el contrato digital para confirmar la reserva.
                                </p>
                            </div>
                            <Switch
                                isSelected={isDirectMode}
                                onValueChange={setIsDirectMode}
                                color="success"
                                size="sm"
                                aria-label="Omitir pago en plataforma"
                            />
                        </div>

                        {isFeeUnknown ? (
                            <div className="border-t border-default-200/70 pt-3">
                                <FeeUnknownNote failed={feeFailed} onRetry={retryFee} />
                            </div>
                        ) : (
                        <div className="border-t border-default-200/70 pt-3 flex flex-col gap-1">
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                                <p className="text-sm font-medium text-default-600">
                                    {isDirectMode ? "Monto acordado por fuera:" : "El cliente pagará:"}{" "}
                                    <span className="text-foreground font-bold text-base tracking-wide">
                                        {formatCurrency(contractorTotalPreview)}
                                    </span>
                                </p>
                            </div>
                            <p className="text-xs text-default-500">
                                {isDirectMode
                                    ? "Sin cobro en Chivapp (0% comisión · pago acordado directamente con el cliente)."
                                    : `Servicio (${formatCurrency(priceNum)})${feePreview > 0 ? ` + comisión plataforma y pasarela (${formatCurrency(feePreview)})` : " — sin comisiones adicionales"}`}
                            </p>
                        </div>
                        )}
                    </div>
                </div>

                {/* MENSAJE SECTION */}
                <div className="flex flex-col gap-3">
                    <label
                        htmlFor="quote-notes-textarea"
                        className="text-xs font-bold text-default-600 uppercase tracking-wider"
                    >
                        Mensaje o condiciones para el cliente <span className="font-normal text-default-500 lowercase">(opcional)</span>
                    </label>

                    <Textarea
                        id="quote-notes-textarea"
                        aria-label="Mensaje o condiciones para el cliente"
                        placeholder="Escribe un mensaje o indicaciones para el cliente (opcional)..."
                        value={quoteNotes}
                        onValueChange={setQuoteNotes}
                        minRows={4}
                        classNames={{
                            inputWrapper: "border border-default-200 bg-default-100 hover:bg-default-200/70 focus-within:!bg-default-100 focus-within:!border-primary",
                            input: "text-foreground text-[15px]",
                        }}
                    />
                </div>

                {/* BOTONES ACTION */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 pt-6 border-t border-default-200">
                    <button
                        type="button"
                        onClick={handleReject}
                        disabled={isRejecting || isSubmitting}
                        className="min-h-11 inline-flex items-center text-sm font-medium text-danger hover:text-danger-text transition-colors self-start sm:self-auto px-2"
                    >
                        {isEditMode ? "Cancelar reserva" : "Rechazar solicitud"}
                    </button>

                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                        <Button
                            type="button"
                            variant="bordered"
                            radius="full"
                            onPress={handleDraft}
                            isDisabled={isSubmitting}
                            className="min-h-11 border-default-300 text-foreground font-medium flex-1 sm:flex-none hover:bg-default-100"
                        >
                            Guardar borrador local
                        </Button>
                        <Button
                            type="submit"
                            color="primary"
                            radius="full"
                            isLoading={isSubmitting}
                            className="min-h-11 font-bold px-6 shadow-md flex-1 sm:flex-none"
                            startContent={
                                !isSubmitting && <Icon icon="lucide:send" width={16} />
                            }
                        >
                            {isEditMode ? "Actualizar cotización" : "Enviar cotización"}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}
