"use client";

import { FormEvent, useState } from "react";
import {
    Button,
    Card,
    CardBody,
    Checkbox,
    Chip,
    Divider,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import BookingReopenQuoteModal from "@/components/booking/booking-reopen-quote-modal";
import BookingRepertoirePicker from "@/components/booking/booking-repertoire-picker";
import BookingMercadoPagoModal from "@/components/booking/booking-mercadopago-modal";
import BookingGuestUpsellModal from "@/components/booking/booking-guest-upsell-modal";
import ContractDocumentView from "@/components/booking/contract-document-view";
import FirstBookingPromoBanner from "@/components/booking/first-booking-promo-banner";
import { formatCurrency } from "@/lib/booking-labels";
import { formatClientCancellationRules } from "@/lib/cancellation-policy";
import { useCancellationPolicy } from "@/hooks/use-cancellation-policy";
import { confirmDirectBooking, getBooking } from "@/lib/bookings";
import { useAuth } from "@/contexts/auth-context";
import {
    contractorPayableTotal,
    estimateNormalServiceFee,
    isDirectExternalBooking,
    platformAppFeeAmount,
    platformFeeAmount,
    platformGatewayFeeAmount,
} from "@/lib/platform-fee";
import type { BookingOut, ContractOut } from "@/types/api";

type Props = {
    booking: BookingOut;
    contract: ContractOut | null;
    isLoadingContract: boolean;
    onUpdated: (booking: BookingOut) => void;
    bypassVerificationCheck?: boolean;
};

const STEPS = [
    "Revisar acuerdo",
    "Elegir repertorio",
    "Confirmar y pagar",
];

export default function BookingContractConfirmCard({
    booking,
    contract,
    isLoadingContract,
    onUpdated,
}: Props) {
    const { user } = useAuth();
    const cancellationPolicy = useCancellationPolicy();
    const [isConfirming, setIsConfirming] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [pendingPayment, setPendingPayment] = useState<{
        paymentId: string | null;
        message: string;
    } | null>(null);
    const [isUpsellModalOpen, setIsUpsellModalOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isContractModalOpen, setIsContractModalOpen] = useState(false);
    const isDirectMode = isDirectExternalBooking(booking);
    const [directAddress, setDirectAddress] = useState(booking.location_address || "");
    const [directReference, setDirectReference] = useState(booking.location_reference || "");
    const [directDescription, setDirectDescription] = useState(booking.event_description || "");
    const fee = platformFeeAmount(booking);
    const appFee = platformAppFeeAmount(booking);
    const gatewayFee = platformGatewayFeeAmount(booking);
    const contractorTotal = contractorPayableTotal(booking);
    const payLabel = contractorTotal != null ? formatCurrency(contractorTotal) : "";
    const isAlreadySigned =
        booking.status === "contract_signed" || Boolean(contract?.contractor_signed);
    const activeSteps = isDirectMode
        ? ["Revisar acuerdo", "Completar datos y repertorio", "Confirmar reserva"]
        : STEPS;

    async function completeDirectConfirmation(signatureUrl: string | null) {
        const confirmed = await confirmDirectBooking(booking.id, {
            accept_terms: true,
            signature_image_url: signatureUrl,
            contract_body_sha256: contract?.body_sha256 ?? null,
            location_address: directAddress.trim() || undefined,
            location_reference: directReference.trim() || undefined,
            event_description: directDescription.trim() || undefined,
        });
        onUpdated(confirmed);
        addToast({
            title: "Reserva confirmada",
            description: "Tu contrato quedó firmado y la reserva está confirmada sin cobro adicional.",
            color: "success",
        });
    }

    async function handleConfirm(event: FormEvent) {
        event.preventDefault();
        setValidationError(null);

        if (!isDirectMode && pendingPayment) {
            setIsPaymentModalOpen(true);
            return;
        }

        if (isAlreadySigned) {
            const existingSig = contract?.contractor_signature_url || null;
            if (isDirectMode) {
                setIsConfirming(true);
                try {
                    await completeDirectConfirmation(existingSig);
                } catch (error) {
                    addToast({
                        title: "No pudimos confirmar la reserva",
                        description: error instanceof Error ? error.message : "Intenta de nuevo.",
                        color: "danger",
                    });
                } finally {
                    setIsConfirming(false);
                }
                return;
            }
            if (user && user.has_password === false) {
                setIsUpsellModalOpen(true);
            } else {
                setIsPaymentModalOpen(true);
            }
            return;
        }

        if (!termsAccepted) {
            const msg = "Marca la casilla para confirmar que leíste y aceptas los términos del contrato.";
            setValidationError(msg);
            addToast({
                title: "Aceptación requerida",
                description: msg,
                color: "warning",
            });
            return;
        }

        setIsConfirming(true);
        try {
            if (isDirectMode) {
                await completeDirectConfirmation(null);
            } else if (user && user.has_password === false) {
                setIsUpsellModalOpen(true);
            } else {
                setIsPaymentModalOpen(true);
            }
        } catch (error) {
            addToast({
                title: isDirectMode ? "No pudimos confirmar la reserva" : "Error al continuar",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsConfirming(false);
        }
    }

    return (
        <Card className="border border-secondary/30 shadow-soft overflow-hidden">
            <div className="bg-gradient-to-br from-secondary/10 via-secondary/5 to-transparent px-6 py-6">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <Chip color="secondary" variant="flat" size="sm">
                        Paso 3 · Contrato
                    </Chip>
                    <Button
                        size="sm"
                        variant="bordered"
                        radius="lg"
                        className="min-h-11"
                        startContent={
                            <Icon icon="material-symbols:edit" width={16} />
                        }
                        onPress={() => setIsEditOpen(true)}
                    >
                        Editar solicitud
                    </Button>
                </div>
                <h2 className="text-2xl font-bold text-foreground">
                    {isDirectMode
                        ? "Contrato, datos del evento y confirmación"
                        : "Contrato, repertorio y pago seguro"}
                </h2>
                <p className="text-sm text-default-600 mt-2 max-w-2xl">
                    {isDirectMode
                        ? "El músico registró tu pago acordado por otra vía (sin cobro ni comisión aquí). Completa o verifica los detalles del evento, elige el repertorio y firma el contrato para confirmar tu reserva."
                        : "Revisa el contrato, elige los temas que quieres del repertorio del músico y confirma tu reserva con Mercado Pago. Si cambias datos del evento, la reserva vuelve a cotización."}
                </p>
            </div>

            <CardBody className="gap-6 p-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {activeSteps.map((step, index) => (
                        <div
                            key={step}
                            className="rounded-2xl border border-default-200 bg-content1 px-4 py-3"
                        >
                            <p className="text-xs font-semibold text-primary-text">
                                Paso {index + 1}
                            </p>
                            <p className="text-sm text-foreground mt-1">{step}</p>
                        </div>
                    ))}
                </div>

                {isDirectMode ? (
                    <div className="rounded-2xl border border-success/30 bg-success/10 p-4 flex items-start gap-3">
                        <Icon
                            icon="material-symbols:check-circle-outline"
                            width={22}
                            className="text-success-text shrink-0 mt-0.5"
                        />
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-foreground">
                                Pago acordado directamente con el músico (0% comisión)
                            </p>
                            <p className="text-xs text-default-600 leading-relaxed">
                                No se te cobrará nada en esta pantalla. Solo completa cualquier dato pendiente de tu evento y firma el contrato digital para dejar todo confirmado.
                            </p>
                        </div>
                    </div>
                ) : booking.first_booking_promo_applied ? (
                    <FirstBookingPromoBanner
                        savedAmount={
                            booking.price_agreed != null
                                ? estimateNormalServiceFee(Number(booking.price_agreed))
                                : 0
                        }
                    />
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-2xl border border-default-200 p-4">
                        <p className="text-xs text-default-500">Tarifa del músico</p>
                        <p className="text-xl font-bold text-foreground mt-1 whitespace-nowrap tabular-nums">
                            {booking.price_agreed != null
                                ? formatCurrency(Number(booking.price_agreed))
                                : "—"}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-default-200 p-4">
                        <p className="text-xs text-default-500">
                            Comisión de servicio
                            {booking.platform_fee_percent != null &&
                            Number(booking.platform_fee_percent) > 0
                                ? ` (${Number(booking.platform_fee_percent)} %)`
                                : ""}
                        </p>
                        <p className={`text-xl font-bold mt-1 whitespace-nowrap tabular-nums ${booking.first_booking_promo_applied ? "text-success-text" : "text-foreground"}`}>
                            {appFee > 0 ? formatCurrency(appFee) : formatCurrency(0)}
                        </p>
                        {booking.first_booking_promo_applied ? (
                            <p className="text-xs font-semibold text-success-text mt-0.5">
                                Gratis en tu 1.ª reserva
                            </p>
                        ) : null}
                    </div>
                    <div className="rounded-2xl border border-default-200 p-4">
                        <p className="text-xs text-default-500">Costo de pasarela</p>
                        <p className={`text-xl font-bold mt-1 whitespace-nowrap tabular-nums ${booking.first_booking_promo_applied ? "text-success-text" : "text-foreground"}`}>
                            {gatewayFee > 0 ? formatCurrency(gatewayFee) : (fee > 0 && appFee === 0 ? formatCurrency(fee) : formatCurrency(0))}
                        </p>
                        {booking.first_booking_promo_applied ? (
                            <p className="text-xs font-semibold text-success-text mt-0.5">
                                Cubierto por Chivapp
                            </p>
                        ) : null}
                    </div>
                    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
                        <p className="text-xs text-default-500">
                            {isDirectMode ? "Total a pagar aquí" : "Total a pagar (pago único 100%)"}
                        </p>
                        <p className="text-xl font-bold text-primary mt-1 whitespace-nowrap tabular-nums">
                            {isDirectMode
                                ? formatCurrency(0)
                                : contractorTotal != null
                                  ? formatCurrency(contractorTotal)
                                  : "—"}
                        </p>
                        <p className="text-xs text-default-500 mt-1">
                            {isDirectMode
                                ? "Pago acordado por fuera · solo falta tu firma"
                                : "Protegido por Chivapp hasta finalizar tu evento"}
                        </p>
                    </div>
                </div>

                <div className="rounded-2xl border border-default-200 bg-content1 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <Icon icon="material-symbols:description-outline" width={22} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground">
                                Acuerdo de servicio listo
                            </p>
                            <p className="text-xs text-default-500 mt-0.5 leading-relaxed">
                                Al confirmar se guarda automáticamente el PDF respaldado con fecha, IP y hash SHA-256. Puedes leerlo completo cuando quieras.
                            </p>
                        </div>
                    </div>
                    <Button
                        size="sm"
                        variant="bordered"
                        radius="full"
                        className="shrink-0 font-semibold"
                        startContent={<Icon icon="material-symbols:visibility-outline" width={16} />}
                        onPress={() => setIsContractModalOpen(true)}
                    >
                        Ver acuerdo completo
                    </Button>
                </div>

                <BookingRepertoirePicker
                    booking={booking}
                    canEdit
                    onUpdated={onUpdated}
                />

                {isDirectMode ? (
                    <div className="rounded-2xl border border-default-200 bg-content1 p-4 space-y-3">
                        <div>
                            <p className="text-sm font-semibold text-foreground">
                                Completa o verifica los datos pendientes del evento
                            </p>
                            <p className="text-xs text-default-500 mt-0.5">
                                Ya conservamos los datos que registraste antes. Si falta algún detalle (dirección exacta, referencia o notas), complétalo aquí antes de firmar.
                            </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Input
                                label="Dirección exacta del evento"
                                labelPlacement="outside"
                                placeholder="Ej. Av. Larco 450, piso 3"
                                value={directAddress}
                                onValueChange={setDirectAddress}
                                variant="bordered"
                                size="sm"
                            />
                            <Input
                                label="Referencia de llegada (opcional)"
                                labelPlacement="outside"
                                placeholder="Ej. Portón negro frente al parque"
                                value={directReference}
                                onValueChange={setDirectReference}
                                variant="bordered"
                                size="sm"
                            />
                        </div>
                        <Textarea
                            label="Notas o indicaciones adicionales (opcional)"
                            labelPlacement="outside"
                            placeholder="Ej. Dedicatoria especial, hora exacta de ingreso, vestimenta..."
                            value={directDescription}
                            onValueChange={setDirectDescription}
                            variant="bordered"
                            minRows={2}
                            size="sm"
                        />
                    </div>
                ) : null}

                {/* Resumen de política de cancelación y protección (solo modalidad plataforma) */}
                {!isDirectMode ? (
                    <div className="rounded-2xl border border-default-200 bg-default-50/70 p-4 space-y-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Icon icon="material-symbols:verified-user-outline" width={18} className="text-primary-text shrink-0" />
                            <span>Política de cancelación y garantía Chivapp</span>
                        </div>
                        <ul className="text-xs text-default-600 space-y-1 list-disc list-inside leading-relaxed">
                            <li>
                                <strong>Cancelación del músico:</strong> recibes el {cancellationPolicy.musician_fault_refund_percent} % de la tarifa del músico (la comisión de servicio y la pasarela no se reembolsan).
                            </li>
                            <li>
                                <strong>Cancelación del cliente:</strong> {formatClientCancellationRules(cancellationPolicy)}{" "}
                                <a
                                    href="/legal/reembolsos"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-primary-text underline underline-offset-2"
                                >
                                    Ver política completa
                                </a>
                            </li>
                            <li>
                                <strong>Pago protegido:</strong> el monto se libera al músico únicamente después de realizado el evento.
                            </li>
                        </ul>
                    </div>
                ) : null}

                <Divider />

                <form onSubmit={handleConfirm} className="flex flex-col gap-5">
                    {isAlreadySigned ? (
                        <div className="rounded-2xl border border-success/30 bg-success/5 p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 text-success font-medium min-w-0">
                                <Icon icon="material-symbols:check-circle" width={22} className="shrink-0" />
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-foreground">Acuerdo aceptado electrónicamente</p>
                                    <p className="text-xs text-default-500">Tu aceptación ya fue registrada. Continúa para confirmar.</p>
                                </div>
                            </div>
                            <Chip size="sm" color="success" variant="flat" className="shrink-0 whitespace-nowrap">Aceptado</Chip>
                        </div>
                    ) : (
                        <>
                            <div className="rounded-2xl border border-default-200 bg-default-50/60 p-4 space-y-2">
                                <Checkbox
                                    isSelected={termsAccepted}
                                    onValueChange={(checked) => {
                                        setTermsAccepted(checked);
                                        if (checked) setValidationError(null);
                                    }}
                                    classNames={{ label: "text-sm leading-relaxed" }}
                                >
                                    He leído el contrato de la solicitud y la política de cancelación, y acepto electrónicamente sus términos y condiciones para confirmar mi reserva.
                                </Checkbox>
                                <p className="text-[11px] text-default-500 pl-7">
                                    Tu aceptación queda registrada con fecha, hora, dirección IP y huella criptográfica (SHA-256) en el PDF del contrato.
                                </p>
                            </div>

                            {validationError && (
                                <p role="alert" className="text-xs font-medium text-danger flex items-center gap-1.5">
                                    <Icon icon="material-symbols:error-outline" width={16} className="shrink-0" />
                                    <span>{validationError}</span>
                                </p>
                            )}
                        </>
                    )}

                    {/* Mercado Pago Security Banner */}
                    {!isDirectMode ? (
                        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary-text shrink-0">
                                    <Icon icon="material-symbols:shield-lock" width={24} />
                                </div>
                                <div className="min-w-0">
                                    <div className="text-sm font-semibold text-foreground flex flex-wrap items-center gap-1.5">
                                        <span>Pago único 100% protegido con Mercado Pago</span>
                                        <Chip size="sm" variant="flat" color="primary" className="text-xs h-5">
                                            Oficial
                                        </Chip>
                                    </div>
                                    <p className="text-xs text-default-500 mt-0.5">
                                        Acepta tarjetas de crédito o débito y Yape sin cargos posteriores.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 text-default-500 text-xs self-end sm:self-auto shrink-0">
                                <Icon icon="logos:visa" width={28} />
                                <Icon icon="logos:mastercard" width={24} />
                                <span className="font-bold text-primary px-1">yape</span>
                            </div>
                        </div>
                    ) : null}

                    {!isDirectMode && pendingPayment ? (
                        <div
                            role="status"
                            aria-live="polite"
                            className="rounded-2xl border border-warning/40 bg-warning/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-foreground">
                                    Tienes un pago en proceso de verificación
                                </p>
                                <p className="text-xs text-default-600">
                                    {pendingPayment.message}
                                </p>
                            </div>
                        </div>
                    ) : null}

                    <Button
                        type="submit"
                        color={isDirectMode ? "success" : pendingPayment ? "warning" : "primary"}
                        radius="lg"
                        size="lg"
                        isLoading={isConfirming}
                        className="font-bold text-sm sm:text-base shadow-lg shadow-primary/20 py-5 sm:py-6 h-auto whitespace-normal leading-snug text-center px-4"
                        startContent={
                            !isConfirming && (
                                <Icon
                                    icon={isDirectMode ? "material-symbols:verified" : "material-symbols:lock"}
                                    width={22}
                                    className="shrink-0"
                                />
                            )
                        }
                    >
                        {isDirectMode
                            ? isConfirming
                                ? "Confirmando reserva..."
                                : "Confirmar reserva ahora (sin cobro aquí)"
                            : isConfirming
                              ? "Conectando con Mercado Pago..."
                              : pendingPayment
                                ? "Ver estado del pago en proceso"
                                : `Aceptar y pagar ${payLabel} con Mercado Pago`}
                    </Button>
                </form>
            </CardBody>

            <BookingGuestUpsellModal
                isOpen={isUpsellModalOpen}
                onClose={() => setIsUpsellModalOpen(false)}
                onSkip={() => {
                    setIsUpsellModalOpen(false);
                    setIsPaymentModalOpen(true);
                }}
                onSuccess={() => {
                    setIsUpsellModalOpen(false);
                    setIsPaymentModalOpen(true);
                }}
            />

            <BookingMercadoPagoModal
                isOpen={isPaymentModalOpen}
                onClose={() => setIsPaymentModalOpen(false)}
                booking={booking}
                amount={contractorTotal ?? 0}
                signatureImageUrl={contract?.contractor_signature_url || null}
                contractBodySha256={contract?.body_sha256}
                onPendingChange={setPendingPayment}
                onSuccess={() => {
                    setPendingPayment(null);
                    void getBooking(booking.id)
                        .then((fresh) => onUpdated(fresh))
                        .catch(() => {
                            // Keep current booking state if fetch fails; parent will poll/refresh.
                        });
                }}
            />

            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isContractModalOpen}
                onOpenChange={setIsContractModalOpen}
                size="3xl"
                scrollBehavior="inside"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader>Acuerdo de servicio</ModalHeader>
                            <ModalBody>
                                <ContractDocumentView
                                    contract={contract}
                                    bookingId={booking.id}
                                    isLoading={isLoadingContract}
                                    title="Acuerdo de la solicitud"
                                    description="Condiciones del servicio acordadas en la cotización. Puedes descargar el PDF cuando lo necesites."
                                />
                            </ModalBody>
                            <ModalFooter>
                                <Button variant="flat" radius="full" onPress={onClose}>
                                    Cerrar
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>

            <BookingReopenQuoteModal
                booking={booking}
                isOpen={isEditOpen}
                onOpenChange={setIsEditOpen}
                onUpdated={onUpdated}
            />
        </Card>
    );
}
