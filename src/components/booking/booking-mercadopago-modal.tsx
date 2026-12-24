"use client";

import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Button,
    Input,
    Tabs,
    Tab,
    Chip,
    Spinner,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { useAuth } from "@/contexts/auth-context";
import { useMercadoPago } from "@/hooks/use-mercadopago";
import { ApiError } from "@/lib/api";
import { formatCurrency } from "@/lib/booking-labels";
import {
    checkMercadoPagoPaymentStatus,
    createMercadoPagoPreference,
    processMercadoPagoPayment,
} from "@/lib/payments";
import type { BookingOut, MercadoPagoPaymentCheckResponse } from "@/types/api";

const PENDING_MP_STATUSES = new Set([
    "pending",
    "in_process",
    "sync_pending",
    "reconciliation_required",
    "authorized",
]);

function isSafeMercadoPagoRedirectUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== "https:") return false;
        const host = parsed.hostname.toLowerCase();
        return (
            host === "mercadopago.com" ||
            host.endsWith(".mercadopago.com") ||
            host.endsWith(".mercadopago.com.pe") ||
            host.endsWith(".mercadopago.cl") ||
            host.endsWith(".mercadopago.com.ar") ||
            host.endsWith(".mercadopago.com.co") ||
            host.endsWith(".mercadopago.com.mx") ||
            host.endsWith(".mercadolibre.com")
        );
    } catch {
        return false;
    }
}

/** Cuánto se espera un cobro que aún no figura antes de dejar que la persona lo intente otra vez. */
const UNCONFIRMED_PAYMENT_WINDOW_MS = 3 * 60 * 1000;

type PendingVerification = {
    paymentId: string | null;
    message: string;
    /** Desde cuándo se espera: que un cobro aún no figure no prueba que no se hizo. */
    since: number;
};

/** Sin respuesta clara del servidor, el cobro pudo haberse hecho. */
function isUncertainPaymentError(err: unknown): boolean {
    return err instanceof ApiError && (err.status === 0 || err.status === 408 || err.status >= 500);
}

function samePhoneDigits(raw?: string | null): string {
    const digits = (raw ?? "").replace(/\D/g, "").replace(/^51(?=9\d{8}$)/, "");
    return /^9\d{8}$/.test(digits) ? digits : "";
}

function groupPhone(digits: string): string {
    return digits.replace(/(\d{3})(?=\d)/g, "$1 ");
}

export type PreparedPayment = {
    booking: BookingOut;
    signatureImageUrl?: string | null;
    contractBodySha256?: string | null;
};

type Props = {
    /** En ventana emergente; en modo `inline` se ignora. */
    isOpen?: boolean;
    onClose?: () => void;
    /** Muestra el pago dentro de la página, sin ventana. */
    inline?: boolean;
    /** Puede faltar en modo `inline`: `prepare` la crea justo antes de cobrar. */
    booking: BookingOut | null;
    /**
     * Se ejecuta antes de cobrar (validar datos, aceptar el acuerdo, crear la reserva).
     * Devuelve null si falta algo que la página ya está señalando; lanza un error para explicarlo aquí.
     */
    prepare?: () => Promise<PreparedPayment | null>;
    initialPhone?: string | null;
    initialDocument?: string | null;
    initialEmail?: string | null;
    /** Texto del botón de Yape, sin el monto. */
    payLabel?: string;
    amount: number;
    signatureImageUrl?: string | null;
    contractBodySha256?: string | null;
    onSuccess: (booking?: BookingOut) => void;
    onPendingChange?: (pending: { paymentId: string | null; message: string } | null) => void;
};

function translateMercadoPagoError(raw?: string | null, fallback?: string): string {
    const defaultMsg =
        fallback ||
        "El pago no pudo ser aprobado por el banco emisor. Por favor verifica tus datos o intenta con otro medio de pago.";
    if (!raw) return defaultMsg;
    const normalized = raw.toLowerCase();

    if (normalized.includes("cc_rejected_high_risk") || normalized.includes("high_risk")) {
        return "Por seguridad, la pasarela rechazó esta operación. Intenta con otra tarjeta, usa Yape o evita pagar desde una cuenta asociada al mismo titular de cobro.";
    }
    if (normalized.includes("cc_rejected_insufficient_amount") || normalized.includes("insufficient_amount")) {
        return "La tarjeta no cuenta con saldo o línea disponible suficiente para cubrir el monto.";
    }
    if (
        normalized.includes("cc_rejected_bad_filled_security_code") ||
        normalized.includes("bad_filled_security_code")
    ) {
        return "El código de seguridad (CVV) de la tarjeta es incorrecto. Revísalo e intenta nuevamente.";
    }
    if (normalized.includes("cc_rejected_bad_filled_date") || normalized.includes("bad_filled_date")) {
        return "La fecha de vencimiento de la tarjeta es incorrecta. Revísala e intenta nuevamente.";
    }
    if (
        normalized.includes("cc_rejected_bad_filled_card_number") ||
        normalized.includes("bad_filled_card_number")
    ) {
        return "El número de la tarjeta es incorrecto. Revísalo e intenta nuevamente.";
    }
    if (normalized.includes("cc_rejected_call_for_authorize") || normalized.includes("call_for_authorize")) {
        return "Tu banco requiere que autorices compras por internet o por este monto antes de reintentar.";
    }
    if (normalized.includes("cc_rejected_card_disabled") || normalized.includes("card_disabled")) {
        return "La tarjeta se encuentra inactiva o bloqueada para compras en línea. Actívala en la app de tu banco.";
    }
    if (normalized.includes("cc_rejected_max_attempts") || normalized.includes("max_attempts")) {
        return "Superaste el límite de intentos permitidos con esta tarjeta. Prueba con Yape u otra tarjeta.";
    }
    if (normalized.includes("cc_rejected_duplicated_payment") || normalized.includes("duplicated_payment")) {
        return "Ya se registró un pago reciente por este mismo monto. Verifica el estado de tu reserva antes de reintentar.";
    }
    if (normalized.includes("cc_rejected_other_reason") || normalized.includes("cc_rejected_")) {
        return "El banco emisor rechazó el cobro. Intenta con otra tarjeta o paga con Yape.";
    }
    return raw;
}

export default function BookingMercadoPagoModal({
    isOpen: isOpenProp = false,
    onClose = () => undefined,
    inline = false,
    booking,
    prepare,
    initialPhone,
    initialDocument,
    initialEmail,
    payLabel = "Yapear",
    amount,
    signatureImageUrl,
    contractBodySha256,
    onSuccess,
    onPendingChange,
}: Props) {
    const isOpen = inline || isOpenProp;
    const bookingId = booking?.id ?? null;
    const { user } = useAuth();
    const { isLoaded, loadError, createYapeToken, renderPaymentBrick, getDeviceSessionId } = useMercadoPago();

    const [selectedTab, setSelectedTab] = useState<string>("yape");
    // null: se usa el celular ya escrito; texto: la persona eligió otro número.
    const [phoneOverride, setPhoneOverride] = useState<string | null>(null);
    const knownPhone = samePhoneDigits(initialPhone);
    const phoneNumber = phoneOverride ?? knownPhone;
    const [otp, setOtp] = useState("");
    const [docOverride, setDocOverride] = useState<string | null>(null);
    const knownDni = /^\d{8}$/.test((initialDocument ?? "").trim()) ? (initialDocument ?? "").trim() : "";
    const yapeDocNumber = docOverride ?? knownDni;
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [otpError, setOtpError] = useState<string | null>(null);
    const [emailOverride, setEmailOverride] = useState<string | null>(null);
    const cardPayerEmail = emailOverride ?? (initialEmail?.trim() || user?.email || "");
    const cardPayerEmailRef = useRef(cardPayerEmail);
    const onSuccessRef = useRef(onSuccess);
    const onCloseRef = useRef(onClose);
    const onPendingChangeRef = useRef(onPendingChange);
    useEffect(() => {
        cardPayerEmailRef.current = cardPayerEmail;
    }, [cardPayerEmail]);
    useEffect(() => {
        onSuccessRef.current = onSuccess;
        onCloseRef.current = onClose;
        onPendingChangeRef.current = onPendingChange;
    }, [onSuccess, onClose, onPendingChange]);
    // La reserva y el acuerdo pueden crearse mientras se paga: el formulario de tarjeta
    // los lee de aquí para no volver a montarse a mitad de un cobro.
    const targetRef = useRef({ booking, prepare, signatureImageUrl, contractBodySha256 });
    useEffect(() => {
        targetRef.current = { booking, prepare, signatureImageUrl, contractBodySha256 };
    }, [booking, prepare, signatureImageUrl, contractBodySha256]);
    const isPayingRef = useRef(false);

    const [isProcessing, setIsProcessing] = useState(false);
    const [processError, setProcessError] = useState<string | null>(null);
    // FE4-01 / FE5-01: estados pendientes / en revisión no deben tratarse como rechazo ni permitir doble cobro.
    const [pendingVerification, setPendingVerification] = useState<PendingVerification | null>(null);
    const [pollingStopped, setPollingStopped] = useState(false);
    const hasPendingVerification = pendingVerification !== null;
    const lastBookingIdRef = useRef<string | null>(bookingId);
    const [isCheckingStatus, setIsCheckingStatus] = useState(false);
    // 409: el monto calculado por el servidor cambió; hay que recargar para ver el nuevo total.
    const [needsReload, setNeedsReload] = useState(false);
    const [brickLoaded, setBrickLoaded] = useState(false);

    const brickControllerRef = useRef<{ unmount: () => void } | null>(null);

    useEffect(() => {
        onPendingChangeRef.current?.(pendingVerification);
    }, [pendingVerification]);

    // Al abrir la ventana se limpian los campos; un pago pendiente de la misma reserva se conserva (FE5-01).
    useEffect(() => {
        if (inline || !isOpen) return;
        void Promise.resolve().then(() => {
            setProcessError(null);
            if (lastBookingIdRef.current !== bookingId) {
                lastBookingIdRef.current = bookingId;
                setPendingVerification(null);
            }
            setPhoneError(null);
            setOtpError(null);
            setNeedsReload(false);
            setIsProcessing(false);
            setPhoneOverride(null);
            setOtp("");
            setDocOverride(null);
            setEmailOverride(null);
        });
    }, [inline, isOpen, bookingId]);

    // FE5-01: Al abrir el modal sin estado pendiente local, consultar el backend por si ya existe un pago en curso
    useEffect(() => {
        if (!isOpen || !bookingId || hasPendingVerification || isPayingRef.current) return;
        let cancelled = false;
        void checkMercadoPagoPaymentStatus(bookingId)
            .then((statusRes) => {
                if (cancelled || isPayingRef.current) return;
                if (statusRes.is_approved || statusRes.booking_status === "payment_retained") {
                    onSuccessRef.current();
                    onCloseRef.current();
                } else if (
                    (Boolean(statusRes.payment_id) || statusRes.status_detail === "reconciliation_required") &&
                    ((statusRes.status && PENDING_MP_STATUSES.has(statusRes.status)) ||
                        (statusRes.status_detail && PENDING_MP_STATUSES.has(statusRes.status_detail)))
                ) {
                    setPendingVerification({
                        since: Date.now(),
                        paymentId: statusRes.payment_id || null,
                        message:
                            statusRes.message ||
                            "Tu pago está siendo verificado por Mercado Pago. No realices un nuevo cobro mientras confirmamos el estado.",
                    });
                }
            })
            .catch(() => {
                // Ignorar si aún no hay pagos iniciados o error de red transitorio
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, hasPendingVerification, bookingId]);

    /** Aplica una respuesta definitiva del cobro; devuelve false si todavía hay que esperar. */
    const settleVerification = useCallback(
        (statusRes: MercadoPagoPaymentCheckResponse, pending: PendingVerification): boolean => {
            if (statusRes.is_approved || statusRes.booking_status === "payment_retained") {
                addToast({
                    title: "¡Pago confirmado!",
                    description: "Tu reserva ha sido confirmada exitosamente.",
                    color: "success",
                });
                onSuccessRef.current();
                onCloseRef.current();
                return true;
            }
            if (statusRes.status === "not_started") {
                if (Date.now() - pending.since < UNCONFIRMED_PAYMENT_WINDOW_MS) return false;
                setPendingVerification(null);
                setProcessError("No encontramos ningún cobro por tu último intento. Ya puedes volver a pagar.");
                return true;
            }
            if (statusRes.status === "rejected" || statusRes.status === "cancelled") {
                setPendingVerification(null);
                setProcessError(
                    statusRes.message ||
                        "El pago fue rechazado por la entidad financiera. Puedes intentar con otro medio.",
                );
                return true;
            }
            return false;
        },
        [],
    );

    /** Se perdió la respuesta del cobro: se verifica en vez de invitar a pagar de nuevo. */
    const startUncertainVerification = useCallback(() => {
        setProcessError(null);
        setPendingVerification({
            paymentId: null,
            message: "Tardamos más de lo normal en recibir la respuesta. Puede que tu pago ya se haya hecho.",
            since: Date.now(),
        });
    }, []);

    // FE4-01 / FE6-04: consultar periódicamente el estado cuando el pago quedó pendiente de confirmación (con guardas de visibilidad, inFlight y tope de 5 min)
    useEffect(() => {
        if (!pendingVerification || !bookingId) return;
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) setPollingStopped(false);
        });
        let inFlight = false;
        const startedAt = Date.now();
        const MAX_DURATION_MS = 5 * 60 * 1000;

        const interval = setInterval(async () => {
            if (cancelled || inFlight) return;
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
            if (Date.now() - startedAt > MAX_DURATION_MS) {
                clearInterval(interval);
                setPollingStopped(true);
                return;
            }
            inFlight = true;
            try {
                const statusRes = await checkMercadoPagoPaymentStatus(
                    bookingId,
                    pendingVerification.paymentId,
                );
                if (!cancelled) settleVerification(statusRes, pendingVerification);
            } catch {
                // Silenciar errores transitorios de red durante el sondeo
            } finally {
                inFlight = false;
            }
        }, 4000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [pendingVerification, bookingId, settleVerification]);

    const handleConflict409 = useCallback(async (err: unknown, payingBookingId: string): Promise<boolean> => {
        if (!(err instanceof ApiError && err.status === 409)) return false;
        if (/pago en proceso/i.test(err.message)) {
            try {
                const statusRes = await checkMercadoPagoPaymentStatus(payingBookingId);
                setPendingVerification({
                    since: Date.now(),
                    paymentId: statusRes.payment_id ?? null,
                    message: statusRes.message || err.message,
                });
            } catch {
                setPendingVerification({
                    since: Date.now(),
                    paymentId: null,
                    message: err.message,
                });
            }
            return true;
        }
        setNeedsReload(true);
        return false;
    }, []);

    async function handleManualStatusCheck() {
        if (!pendingVerification || !bookingId) return;
        setIsCheckingStatus(true);
        try {
            const statusRes = await checkMercadoPagoPaymentStatus(
                bookingId,
                pendingVerification.paymentId,
            );
            if (!settleVerification(statusRes, pendingVerification)) {
                addToast({
                    title: "Aún en verificación",
                    description:
                        (statusRes.status !== "not_started" && statusRes.message) ||
                        "Mercado Pago sigue procesando la operación. Te avisaremos en cuanto se acredite.",
                    color: "warning",
                });
            }
        } catch {
            addToast({
                title: "No se pudo consultar el estado",
                description: "Revisa tu conexión e inténtalo en unos segundos.",
                color: "warning",
            });
        } finally {
            setIsCheckingStatus(false);
        }
    }

    /** Deja lista la reserva que se va a cobrar; null si la página está pidiendo algún dato. */
    const resolveTarget = useCallback(async (): Promise<PreparedPayment | null> => {
        const target = targetRef.current;
        if (target.prepare) return target.prepare();
        return target.booking ? { ...target, booking: target.booking } : null;
    }, []);

    // Mount Payment Brick when Card tab is selected and not in pending verification (FE5-02)
    useEffect(() => {
        let isMounted = true;

        if (isOpen && selectedTab === "card" && isLoaded && !hasPendingVerification) {
            void Promise.resolve().then(() => {
                if (isMounted) setBrickLoaded(false);
            });

            // Clean previous brick if exists
            if (brickControllerRef.current) {
                try {
                    brickControllerRef.current.unmount();
                } catch {
                    // Ignore unmount error
                }
                brickControllerRef.current = null;
            }

            const timer = setTimeout(async () => {
                const container = document.getElementById("mp-payment-brick-container");
                if (!container || !isMounted) return;

                // Ensure container is empty before creating a new Brick instance
                container.innerHTML = "";

                try {
                    const controller = await renderPaymentBrick({
                        containerId: "mp-payment-brick-container",
                        amount: amount,
                        payerEmail: cardPayerEmailRef.current.trim() || undefined,
                        onReady: () => {
                            if (isMounted) {
                                setBrickLoaded(true);
                            }
                        },
                        onSubmit: async (param: Record<string, unknown>) => {
                            // Support both cardPayment (direct formData) and payment ({ formData })
                            const rawForm = (param?.formData || param || {}) as {
                                token?: string;
                                payment_method_id?: string;
                                paymentMethodId?: string;
                                issuer_id?: string;
                                issuerId?: string;
                                installments?: number;
                                transaction_amount?: number;
                                payer?: {
                                    email?: string;
                                    identification?: { type?: string; number?: string };
                                };
                            };
                            const formData = rawForm;
                            const token = formData.token;
                            const paymentMethodId = formData.payment_method_id || formData.paymentMethodId;
                            const issuerId = formData.issuer_id || formData.issuerId;
                            const installments = formData.installments || 1;
                            const resolvedEmail =
                                cardPayerEmailRef.current.trim() ||
                                formData.payer?.email ||
                                undefined;
                            const idType = formData.payer?.identification?.type;
                            const idNumber = formData.payer?.identification?.number;

                            if (!token) {
                                const msg = "No se pudo validar los datos de la tarjeta. Revisa los campos e intenta de nuevo.";
                                setProcessError(msg);
                                throw new Error(msg);
                            }

                            const cardAmount =
                                formData.transaction_amount != null
                                    ? Number(formData.transaction_amount)
                                    : Math.max(1, Number(Number(amount).toFixed(2)) || 1);

                            setIsProcessing(true);
                            setProcessError(null);
                            isPayingRef.current = true;
                            let payingBookingId: string | null = null;
                            try {
                                const target = await resolveTarget();
                                if (!target) {
                                    throw new Error("Revisa los datos marcados arriba para poder pagar.");
                                }
                                payingBookingId = target.booking.id;
                                const res = await processMercadoPagoPayment({
                                    booking_id: target.booking.id,
                                    payment_type: "full",
                                    token: token,
                                    payment_method_id: paymentMethodId,
                                    issuer_id: issuerId,
                                    installments: Number(installments) || 1,
                                    payer_email: resolvedEmail,
                                    device_id: getDeviceSessionId(),
                                    identification_type: idType,
                                    identification_number: idNumber,
                                    signature_image_url: target.signatureImageUrl,
                                    contract_body_sha256: target.contractBodySha256 ?? undefined,
                                    amount: cardAmount,
                                });

                                if (res.success && res.status === "approved") {
                                    addToast({
                                        title: "¡Pago aprobado!",
                                        description: "Tu pago con tarjeta fue procesado con éxito.",
                                        color: "success",
                                    });
                                    onSuccessRef.current();
                                    onCloseRef.current();
                                } else if (
                                    (res.status && PENDING_MP_STATUSES.has(res.status)) ||
                                    (res.status_detail && PENDING_MP_STATUSES.has(res.status_detail))
                                ) {
                                    setPendingVerification({
                                        since: Date.now(),
                                        paymentId: res.payment_id || null,
                                        message:
                                            res.message ||
                                            "Tu pago está siendo verificado por Mercado Pago y el banco emisor. No realices un nuevo cobro mientras confirmamos el estado.",
                                    });
                                } else {
                                    const errMsg = translateMercadoPagoError(
                                        res.message,
                                        "El pago no pudo ser aprobado por el banco emisor. Por favor prueba con otra tarjeta.",
                                    );
                                    setProcessError(errMsg);
                                    throw new Error(errMsg);
                                }
                            } catch (err) {
                                if (payingBookingId && (await handleConflict409(err, payingBookingId))) {
                                    return;
                                }
                                if (payingBookingId && isUncertainPaymentError(err)) {
                                    startUncertainVerification();
                                    return;
                                }
                                const rawMsg = err instanceof Error ? err.message : "Error al procesar el pago con tarjeta.";
                                const errMsg = translateMercadoPagoError(rawMsg, "Error al procesar el pago con tarjeta.");
                                setProcessError(errMsg);
                                throw err;
                            } finally {
                                isPayingRef.current = false;
                                setIsProcessing(false);
                            }
                        },
                        onError: (error: unknown) => {
                            console.error("Error en Mercado Pago Brick:", error);
                            if (isMounted) {
                                setBrickLoaded(true);
                                const errObj = error as Record<string, unknown> | undefined;
                                const cause = (errObj?.message as string) || (errObj?.cause as string) || "";
                                setProcessError(
                                    cause
                                        ? translateMercadoPagoError(cause)
                                        : "Ocurrió un error en la pasarela de tarjetas. Puedes pagar con Yape o en la web segura de Mercado Pago."
                                );
                            }
                        },
                    });

                    if (isMounted) {
                        brickControllerRef.current = controller;
                    }
                } catch (err) {
                    console.error("No se pudo instanciar Payment Brick:", err);
                    if (isMounted) {
                        setBrickLoaded(true);
                        setProcessError("No se pudo inicializar el formulario de tarjetas. Puedes pagar en la web segura de Mercado Pago con el botón inferior o usar Yape.");
                    }
                }
            }, 150);

            return () => {
                isMounted = false;
                clearTimeout(timer);
                if (brickControllerRef.current) {
                    try {
                        brickControllerRef.current.unmount();
                    } catch {
                        // ignore
                    }
                    brickControllerRef.current = null;
                }
            };
        }
    }, [
        isOpen,
        selectedTab,
        isLoaded,
        hasPendingVerification,
        amount,
        renderPaymentBrick,
        getDeviceSessionId,
        handleConflict409,
        resolveTarget,
        startUncertainVerification,
    ]);

    // Handle Yape Payment
    async function handleYapePayment() {
        setProcessError(null);
        setPhoneError(null);
        setOtpError(null);
        const cleanPhone = phoneNumber.replace(/\D/g, "");
        const cleanOtp = otp.replace(/\D/g, "");

        let hasValidationError = false;
        if (cleanPhone.length !== 9) {
            setPhoneError("Ingresa un número de celular válido de 9 dígitos.");
            hasValidationError = true;
        }
        if (cleanOtp.length !== 6) {
            setOtpError("Ingresa el código de aprobación de 6 dígitos de tu app Yape.");
            hasValidationError = true;
        }
        if (hasValidationError) return;

        setIsProcessing(true);
        isPayingRef.current = true;
        let payingBookingId: string | null = null;
        try {
            const target = await resolveTarget();
            if (!target) return;

            // 1. Tokenizar en Mercado Pago con mp.yape
            const token = await createYapeToken({
                phoneNumber: cleanPhone,
                otp: cleanOtp,
            });

            const yapeAmount = Math.max(1, Number(Number(amount).toFixed(2)) || 1);

            // 2. Procesar el pago en nuestro backend
            payingBookingId = target.booking.id;
            const res = await processMercadoPagoPayment({
                booking_id: target.booking.id,
                payment_type: "full",
                token: token,
                payment_method_id: "yape",
                payer_email: cardPayerEmailRef.current.trim() || undefined,
                device_id: getDeviceSessionId(),
                identification_type: yapeDocNumber.trim() ? "DNI" : undefined,
                identification_number: yapeDocNumber.trim() || undefined,
                signature_image_url: target.signatureImageUrl,
                contract_body_sha256: target.contractBodySha256 ?? undefined,
                amount: yapeAmount,
            });

            if (res.success && res.status === "approved") {
                addToast({
                    title: "¡Yapeo exitoso!",
                    description: "Tu reserva ha quedado confirmada inmediatamente.",
                    color: "success",
                });
                onSuccess();
                onClose();
            } else if (
                (res.status && PENDING_MP_STATUSES.has(res.status)) ||
                (res.status_detail && PENDING_MP_STATUSES.has(res.status_detail))
            ) {
                setPendingVerification({
                    since: Date.now(),
                    paymentId: res.payment_id || null,
                    message:
                        res.message ||
                        "Tu operación con Yape está siendo confirmada por Mercado Pago. No vuelvas a yapear; estamos verificando el estado automáticamente.",
                });
            } else {
                setProcessError(
                    translateMercadoPagoError(
                        res.message,
                        "Tu código de aprobación de Yape no es válido o ha expirado. Genera uno nuevo en tu app.",
                    ),
                );
            }
        } catch (err) {
            if (payingBookingId && (await handleConflict409(err, payingBookingId))) {
                return;
            }
            if (payingBookingId && isUncertainPaymentError(err)) {
                startUncertainVerification();
                return;
            }
            const rawMsg =
                err instanceof Error ? err.message : "Error al procesar el pago con Yape. Verifica tus datos.";
            setProcessError(translateMercadoPagoError(rawMsg, "Error al procesar el pago con Yape. Verifica tus datos."));
        } finally {
            isPayingRef.current = false;
            setIsProcessing(false);
        }
    }

    // Fallback: Checkout Pro
    async function handleCheckoutProRedirect() {
        setIsProcessing(true);
        setProcessError(null);
        let payingBookingId: string | null = null;
        try {
            const target = await resolveTarget();
            if (!target) {
                setIsProcessing(false);
                return;
            }
            payingBookingId = target.booking.id;
            const pref = await createMercadoPagoPreference({
                booking_id: target.booking.id,
                payment_type: "full",
                signature_image_url: target.signatureImageUrl,
                contract_body_sha256: target.contractBodySha256 ?? undefined,
            });
            const redirectUrl = pref.init_point || pref.sandbox_init_point;
            if (redirectUrl && isSafeMercadoPagoRedirectUrl(redirectUrl)) {
                window.location.href = redirectUrl;
            } else {
                throw new Error("No se pudo generar un enlace seguro de Mercado Pago.");
            }
        } catch (err) {
            if (payingBookingId && (await handleConflict409(err, payingBookingId))) {
                setIsProcessing(false);
                return;
            }
            setProcessError(
                err instanceof Error ? err.message : "Error al redirigir a Mercado Pago."
            );
            setIsProcessing(false);
        }
    }

    const paymentLabel = "Pago único";

    const paymentBody = (
        <>
            {/* Alerta de Error si ocurre */}
            {processError && (
                <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 text-danger-text text-sm flex items-start gap-2.5"
                >
                    <Icon icon="material-symbols:warning" className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <div>
                        <p className="font-semibold">No pudimos procesar el pago</p>
                        <p className="text-xs mt-0.5">{processError}</p>
                        {needsReload ? (
                            <Button
                                size="sm"
                                color="danger"
                                variant="flat"
                                className="mt-2"
                                startContent={<Icon icon="material-symbols:refresh" className="w-4 h-4" />}
                                onPress={() => window.location.reload()}
                            >
                                Recargar página
                            </Button>
                        ) : null}
                    </div>
                </div>
            )}

            {/* Aviso conciso de validación de pago */}
            <div className="p-3 rounded-xl bg-default-100/70 border border-default-200 text-default-700 text-xs flex items-start gap-2.5">
                <Icon icon="material-symbols:verified-user" className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                <p>
                    Usa un medio de pago a tu nombre. Por seguridad antifraude, Mercado Pago no permite pagar con tarjetas o cuentas Yape asociadas al propio músico.
                </p>
            </div>

            {/* Error de Carga SDK */}
            {loadError && !pendingVerification && (
                <div role="alert" className="p-3.5 rounded-xl bg-warning-50 border border-warning-200 text-warning-text text-sm">
                    {loadError}
                </div>
            )}

            {/* Estado de Pago en Proceso (FE4-01: evita doble cobro) */}
            {pendingVerification ? (
                <div
                    role="status"
                    aria-live="polite"
                    className="p-5 rounded-2xl bg-warning-50/70 dark:bg-warning-900/20 border border-warning-300 text-warning-text space-y-3"
                >
                    <div className="flex items-start gap-3">
                        <Spinner size="sm" color="warning" className="mt-0.5 shrink-0" />
                        <div className="space-y-1">
                            <p className="font-bold text-sm text-foreground">
                                Estamos verificando tu pago
                            </p>
                            <p className="text-xs text-default-700 leading-relaxed">
                                {pendingVerification.message}
                            </p>
                            <p className="text-xs text-default-500">
                                {pollingStopped
                                    ? "Sigue en revisión. Puedes cerrar esta página: te avisaremos cuando se confirme."
                                    : "No vuelvas a pagar, para que no se te cobre dos veces. Consultamos el estado por ti y te avisaremos cuando se confirme."}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                            size="sm"
                            color="warning"
                            variant="flat"
                            isLoading={isCheckingStatus}
                            onPress={handleManualStatusCheck}
                            startContent={!isCheckingStatus && <Icon icon="material-symbols:refresh" className="w-4 h-4" />}
                        >
                            Verificar estado del pago
                        </Button>
                    </div>
                </div>
            ) : (
            /* Pestañas de Métodos de Pago */
            <Tabs
                aria-label="Métodos de pago de Mercado Pago"
                selectedKey={selectedTab}
                onSelectionChange={(k) => {
                    setSelectedTab(k as string);
                    setProcessError(null);
                }}
                color="primary"
                variant="bordered"
                className="w-full"
                classNames={{
                    tabList: "grid grid-cols-2 w-full p-1",
                    tab: "min-h-11 py-2 text-xs sm:text-sm",
                }}
            >
                {/* TAB 1: YAPE NATIVO */}
                <Tab
                    key="yape"
                    title={
                        <div className="flex items-center gap-1.5 sm:gap-2">
                            <Icon icon="material-symbols:smartphone" className="w-4 h-4 shrink-0" />
                            <span className="font-semibold">Yape</span>
                            <Chip size="sm" variant="bordered" className="h-5 border-current text-xs text-inherit hidden sm:inline-flex">
                                Recomendado
                            </Chip>
                        </div>
                    }
                >
                    <div className="space-y-4 pt-2">
                        <div className="p-3.5 rounded-2xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/40 text-xs text-default-700 space-y-1.5">
                            <div className="flex items-center gap-1.5 font-bold text-purple-800 dark:text-purple-300">
                                <Icon icon="material-symbols:info" className="w-4 h-4" />
                                ¿Cómo obtener tu código de aprobación?
                            </div>
                            <ol className="list-decimal list-inside space-y-1 text-default-600">
                                <li>Abre tu aplicación <strong>Yape</strong> en tu celular.</li>
                                <li>Abre el menú y pulsa en <strong>Código de aprobación</strong>.</li>
                                <li>Copia el código temporal de <strong>6 dígitos</strong> e ingrésalo abajo.</li>
                            </ol>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {phoneOverride === null && knownPhone ? (
                                <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-xl border border-default-200 bg-content1 px-3 py-1">
                                    <p className="text-sm text-foreground">
                                        Yape desde <strong className="tabular-nums">{groupPhone(knownPhone)}</strong>
                                    </p>
                                    <Button
                                        size="sm"
                                        variant="light"
                                        color="primary"
                                        className="min-h-11 px-2 font-semibold"
                                        isDisabled={isProcessing}
                                        onPress={() => setPhoneOverride("")}
                                    >
                                        Usar otro número
                                    </Button>
                                </div>
                            ) : (
                            <Input
                                label="Celular registrado en Yape"
                                labelPlacement="outside"
                                placeholder="Ej. 987 654 321"
                                type="tel"
                                inputMode="numeric"
                                autoComplete="tel-national"
                                value={phoneNumber}
                                onValueChange={(val) => {
                                    setPhoneOverride(val);
                                    setPhoneError(null);
                                }}
                                maxLength={9}
                                isInvalid={Boolean(phoneError)}
                                errorMessage={phoneError || undefined}
                                startContent={
                                    <span className="text-default-500 text-sm font-semibold">+51</span>
                                }
                                variant="bordered"
                                isDisabled={isProcessing}
                            />
                            )}
                            <Input
                                label="DNI del titular (opcional)"
                                labelPlacement="outside"
                                placeholder="Ej. 71234567"
                                type="text"
                                inputMode="numeric"
                                value={yapeDocNumber}
                                onValueChange={setDocOverride}
                                maxLength={15}
                                variant="bordered"
                                isDisabled={isProcessing}
                                description="Ayuda a validar tu pago de forma segura."
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <Input
                                label="Código de aprobación (6 dígitos)"
                                labelPlacement="outside"
                                placeholder="Ej. 123456"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                value={otp}
                                onValueChange={(val) => {
                                    setOtp(val);
                                    setOtpError(null);
                                }}
                                maxLength={6}
                                isInvalid={Boolean(otpError)}
                                errorMessage={otpError || undefined}
                                variant="bordered"
                                classNames={{
                                    input: "tracking-widest font-mono text-base font-bold",
                                }}
                                isDisabled={isProcessing}
                            />
                        </div>

                        <Button
                            color="secondary"
                            className="w-full font-bold bg-[#742284] hover:bg-[#5e1b6b] text-white shadow-soft py-6"
                            size="lg"
                            onPress={handleYapePayment}
                            isLoading={isProcessing}
                            isDisabled={!isLoaded}
                            startContent={!isProcessing && <Icon icon="material-symbols:check-circle" className="w-5 h-5" />}
                        >
                            {payLabel} {formatCurrency(amount)}
                        </Button>
                    </div>
                </Tab>

                {/* TAB 2: TARJETAS DE CRÉDITO / DÉBITO */}
                <Tab
                    key="card"
                    title={
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <Icon icon="material-symbols:credit-card" className="w-4 h-4 text-primary shrink-0" />
                            <span className="font-semibold truncate">
                                <span className="hidden sm:inline">Tarjeta débito / crédito</span>
                                <span className="sm:hidden">Tarjeta</span>
                            </span>
                        </div>
                    }
                >
                    <div className="space-y-3 pt-2">
                        <p className="text-xs text-default-500">
                            Aceptamos Visa, Mastercard, American Express y Diners. Transacción procesada de forma encriptada.
                        </p>

                        <div className="flex flex-col gap-1.5 bg-default-50 p-3 rounded-xl border border-default-200">
                            <label
                                htmlFor="mp-card-payer-email"
                                className="text-xs font-semibold text-default-700 flex items-center gap-1.5"
                            >
                                <Icon icon="material-symbols:mail" className="w-4 h-4 text-primary" />
                                Correo electrónico del titular
                            </label>
                            <Input
                                id="mp-card-payer-email"
                                aria-label="Correo electrónico del titular"
                                placeholder="Ej. tu.correo@ejemplo.com"
                                type="email"
                                autoComplete="email"
                                value={cardPayerEmail}
                                onValueChange={setEmailOverride}
                                variant="bordered"
                                size="sm"
                                className="bg-content1"
                            />
                            <p className="text-xs text-default-500">
                                Recibirás la constancia de la transacción en este correo.
                            </p>
                        </div>

                        <div className="relative min-h-[320px]">
                            {!brickLoaded && (
                                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-8 gap-3 bg-content1/80 backdrop-blur-sm border border-dashed border-default-200 rounded-2xl">
                                    <Spinner size="md" color="primary" />
                                    <p className="text-xs text-default-500">Cargando formulario seguro de tarjetas...</p>
                                </div>
                            )}

                            <div
                                id="mp-payment-brick-container"
                                className="min-h-[320px]"
                            />
                        </div>
                    </div>
                </Tab>
            </Tabs>
            )}
        </>
    );

    const externalCheckoutLink = pendingVerification ? null : (
                                    <Button
            variant="light"
            size="sm"
            className="text-xs text-default-500 hover:text-primary-text min-h-11 h-auto py-2 whitespace-normal text-center sm:text-left"
            onPress={handleCheckoutProRedirect}
            isDisabled={isProcessing}
        >
            <Icon icon="material-symbols:link" className="w-3.5 h-3.5 mr-1 shrink-0 inline" />
            <span>¿Prefieres pagar en la web externa de Mercado Pago?</span>
        </Button>
    );

    if (inline) {
        return (
            <section aria-label="Cómo pagas" className="flex flex-col gap-4">
                <p className="text-sm font-bold text-foreground">Cómo pagas</p>
                {paymentBody}
                {externalCheckoutLink}
            </section>
        );
    }

    return (
        <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={isOpen}
            onClose={() => {
                if (!isProcessing) onClose();
            }}
            size="2xl"
            scrollBehavior="inside"
            backdrop="blur"
            classNames={{
                base: "mx-2 sm:mx-auto max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-4rem)] sm:max-h-[92dvh]",
                wrapper: "items-end sm:items-center",
            }}
        >
            <ModalContent>
                {() => (
                    <>
                        <ModalHeader className="flex flex-col gap-1 pb-2 pr-10 sm:pr-12">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <div className="p-2 rounded-xl bg-primary/10 text-primary-text shrink-0">
                                        <Icon icon="material-symbols:verified-user" className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-500" />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-base sm:text-xl font-bold text-foreground truncate">
                                            Pago seguro en Chivapp
                                        </h3>
                                        <p className="text-xs text-default-500 line-clamp-1">
                                            Checkout respaldado por Mercado Pago
                                        </p>
                                    </div>
                                </div>
                                <Chip color="success" variant="flat" size="sm" startContent={<Icon icon="material-symbols:lock" />} className="hidden xs:inline-flex">
                                    100% protegido
                                </Chip>
                            </div>
                        </ModalHeader>

                        <ModalBody className="gap-5 py-3">
                            {/* Resumen del Monto */}
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-2xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20 gap-3">
                                <div>
                                    <span className="text-xs uppercase tracking-wider font-semibold text-primary">
                                        Concepto a pagar
                                    </span>
                                    <p className="text-sm font-medium text-foreground">
                                        {booking?.event_type} · {paymentLabel}
                                    </p>
                                </div>
                                <div className="text-left sm:text-right">
                                    <span className="text-xs text-default-500">Total a debitar</span>
                                    <p className="text-2xl font-black text-primary">
                                        {formatCurrency(amount)}
                                    </p>
                                </div>
                            </div>

                            {paymentBody}
                        </ModalBody>

                        <ModalFooter className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 border-t border-default-100 pt-3">
                            {externalCheckoutLink ?? <div />}

                            <Button
                                variant="flat"
                                color="default"
                                size="sm"
                                onPress={onClose}
                                isDisabled={isProcessing}
                                className="w-full sm:w-auto min-h-11"
                            >
                                {pendingVerification ? "Cerrar" : "Cancelar"}
                            </Button>
                        </ModalFooter>
                    </>
                )}
            </ModalContent>
        </Modal>
    );
}
