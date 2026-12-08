"use client";

import { useState, useEffect, useRef } from "react";
import { Button, Input, Select, SelectItem, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { apiFetch } from "@/lib/api";
import { autocompleteBookingLink, type BookingLinkOut } from "@/lib/booking-links";
import { startVoiceDictation, type VoiceDictationSession } from "@/lib/voice-dictation";
import { contractorPayableTotal, platformFeeAmount } from "@/lib/platform-fee";
import { formatCurrency, getEventTypeOptions } from "@/lib/booking-labels";
import { todayPeruIso } from "@/lib/date-utils";
import { getPlatformPaymentInstructions } from "@/lib/payments";
import LocationMapPickerField, { type MapLocation } from "@/components/ui/location-map-picker-field";
import {
    formatLocationReference,
    looksLikeSharedLocationText,
    parseLocationReference,
    resolveSharedLocation,
} from "@/lib/geocoding";

type Props = {
    onSuccess: () => void;
};

export default function MusicianCreateLinkForm({ onSuccess }: Props) {
    const [price, setPrice] = useState("");
    const [paymentMode, setPaymentMode] = useState<"platform" | "direct">("platform");
    const [advanceAmount, setAdvanceAmount] = useState("");
    const [eventDate, setEventDate] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [eventType, setEventType] = useState("");
    const [locationAddress, setLocationAddress] = useState("");
    const [locationCity, setLocationCity] = useState("");
    const [location, setLocation] = useState<MapLocation | null>(null);
    const [showMapPicker, setShowMapPicker] = useState(false);
    const [clientFullname, setClientFullname] = useState("");
    const [clientPhone, setClientPhone] = useState("");
    const [clientEmail, setClientEmail] = useState("");
    const [eventDescription, setEventDescription] = useState("");
    const [sourceType, setSourceType] = useState<"manual" | "voice_dictation">("manual");
    const [showExtraFields, setShowExtraFields] = useState(false);

    // Autocompletado por voz o texto
    const [quickNote, setQuickNote] = useState("");
    const [isExtracting, setIsExtracting] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const dictationSessionRef = useRef<VoiceDictationSession | null>(null);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [createdLink, setCreatedLink] = useState<string | null>(null);
    const [livePlatformFeePercent, setLivePlatformFeePercent] = useState<number>(2);

    useEffect(() => {
        getPlatformPaymentInstructions()
            .then(res => {
                if (res.platform_fee_percent != null) {
                    setLivePlatformFeePercent(res.platform_fee_percent);
                }
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        return () => {
            dictationSessionRef.current?.stop();
        };
    }, []);

    const applyExtractedFields = (data: Awaited<ReturnType<typeof autocompleteBookingLink>>) => {
        let filledCount = 0;
        if (data.price != null && data.price >= 10) {
            setPrice(String(data.price));
            filledCount++;
        }
        if (data.event_date) {
            setEventDate(data.event_date);
            filledCount++;
        }
        if (data.start_time) {
            setStartTime(data.start_time.slice(0, 5));
            filledCount++;
        }
        if (data.end_time) {
            setEndTime(data.end_time.slice(0, 5));
            filledCount++;
        }
        if (data.event_type) {
            setEventType(data.event_type);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.location_address) {
            setLocationAddress(data.location_address);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.location_city) {
            setLocationCity(data.location_city);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.location_reference) {
            const parsedRef = parseLocationReference(data.location_reference);
            if (parsedRef) {
                setLocation({
                    address:
                        data.location_address ||
                        locationAddress ||
                        `Ubicación (${parsedRef.lat.toFixed(5)}, ${parsedRef.lng.toFixed(5)})`,
                    city: data.location_city || locationCity || null,
                    lat: parsedRef.lat,
                    lng: parsedRef.lng,
                });
                setShowExtraFields(true);
                setShowMapPicker(true);
                filledCount++;
            }
        }
        if (data.client_fullname) {
            setClientFullname(data.client_fullname);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.client_phone) {
            setClientPhone(data.client_phone);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.client_email) {
            setClientEmail(data.client_email);
            filledCount++;
        }
        if (data.event_description) {
            setEventDescription(data.event_description);
            setShowExtraFields(true);
            filledCount++;
        }
        if (data.transcript) {
            setQuickNote(data.transcript);
        }
        setSourceType("voice_dictation");
        addToast({
            title: filledCount > 0 ? "Datos extraídos automáticamente" : "No se detectaron datos claros",
            description:
                filledCount > 0
                    ? `Se completaron ${filledCount} campo(s) de la contrata. Revísalos antes de generar el link.`
                    : "Menciona el tipo de evento, fecha, hora, lugar, teléfono del cliente o monto.",
            color: filledCount > 0 ? "success" : "warning",
        });
    };

    const handleExtractFromText = async () => {
        if (!quickNote.trim()) {
            addToast({
                title: "Escribe o dicta los detalles",
                description: "Describe en una frase qué acordaste con el cliente por llamada o WhatsApp.",
                color: "warning",
            });
            return;
        }
        setIsExtracting(true);
        try {
            const trimmed = quickNote.trim();
            const [res, sharedLoc] = await Promise.all([
                autocompleteBookingLink({ text: trimmed }),
                looksLikeSharedLocationText(trimmed)
                    ? resolveSharedLocation(trimmed).catch(() => null)
                    : Promise.resolve(null),
            ]);
            if (sharedLoc) {
                res.location_address = sharedLoc.address || res.location_address;
                res.location_city = sharedLoc.city || res.location_city;
                res.location_reference = formatLocationReference(
                    sharedLoc.lat,
                    sharedLoc.lng,
                );
            }
            applyExtractedFields(res);
        } catch (err: unknown) {
            addToast({
                title: "No se pudo autocompletar",
                description: (err as Error).message || "Intenta nuevamente",
                color: "danger",
            });
        } finally {
            setIsExtracting(false);
        }
    };

    const handleResolvePastedLocation = async (rawText: string) => {
        const resolved = await resolveSharedLocation(rawText).catch(() => null);
        if (!resolved) return;
        setLocation(resolved);
        setLocationAddress(resolved.address);
        if (resolved.city) {
            setLocationCity(resolved.city);
        }
        setShowExtraFields(true);
        setShowMapPicker(true);
        addToast({
            title: "Ubicación de WhatsApp / Maps cargada",
            description: `${resolved.address}${resolved.city ? ` (${resolved.city})` : ""}`,
            color: "success",
        });
    };

    const handleToggleVoiceRecording = async () => {
        if (isRecording) {
            dictationSessionRef.current?.stop();
            setIsRecording(false);
            return;
        }
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            addToast({
                title: "Micrófono no disponible",
                description: "Tu navegador no permite grabar audio aquí. Escribe o pega el texto directamente.",
                color: "warning",
            });
            return;
        }
        try {
            const session = await startVoiceDictation({
                initialText: quickNote,
                onTranscriptChange: (liveText) => {
                    setQuickNote(liveText);
                },
                onComplete: async ({ transcriptText, base64DataUrl, mimeType }) => {
                    const effectiveText = transcriptText.trim() || quickNote.trim();
                    if (!effectiveText && !base64DataUrl) return;
                    setIsExtracting(true);
                    try {
                        const res = await autocompleteBookingLink({
                            text: effectiveText || null,
                            audio_base64: base64DataUrl || null,
                            audio_mime_type: mimeType,
                        });
                        applyExtractedFields(res);
                    } catch (err: unknown) {
                        addToast({
                            title: "No se pudo procesar el audio",
                            description: (err as Error).message || "Puedes escribir los datos en el cuadro de texto.",
                            color: "danger",
                        });
                    } finally {
                        setIsExtracting(false);
                    }
                },
            });
            dictationSessionRef.current = session;
            setIsRecording(true);
        } catch (err: unknown) {
            const errName = err instanceof DOMException ? err.name : "";
            const isNoDevice = errName === "NotFoundError" || errName === "DevicesNotFoundError";
            const isBusy = errName === "NotReadableError" || errName === "TrackStartError";
            addToast({
                title: isNoDevice
                    ? "No se detectó un micrófono"
                    : isBusy
                      ? "Micrófono en uso"
                      : "Permiso de micrófono bloqueado",
                description: isNoDevice
                    ? "Conecta un micrófono o escribe los detalles en el cuadro de texto."
                    : isBusy
                      ? "Otra aplicación está usando el micrófono. Ciérrala e inténtalo de nuevo."
                      : "Permite el acceso al micrófono desde el ícono junto a la barra de direcciones del navegador.",
                color: "warning",
            });
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const numericPrice = Number(price);
        if (!Number.isFinite(numericPrice) || numericPrice < 10 || numericPrice > 50000) {
            addToast({
                title: "Precio fuera de rango",
                description: "El precio acordado debe estar entre S/ 10.00 y S/ 50,000.00.",
                color: "danger",
            });
            return;
        }
        if (Math.round(numericPrice * 100) !== numericPrice * 100) {
            addToast({
                title: "Precio inválido",
                description: "El precio puede tener como máximo 2 decimales.",
                color: "danger",
            });
            return;
        }
        const numericAdvance = advanceAmount.trim() ? Number(advanceAmount) : 0;
        if (
            paymentMode === "direct" &&
            advanceAmount.trim() &&
            (!Number.isFinite(numericAdvance) ||
                numericAdvance < 0 ||
                numericAdvance > numericPrice)
        ) {
            addToast({
                title: "Monto abonado inválido",
                description:
                    "El monto abonado no puede ser negativo ni mayor que el precio acordado.",
                color: "danger",
            });
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await apiFetch<BookingLinkOut>("/booking-links", {
                method: "POST",
                body: JSON.stringify({
                    price: numericPrice,
                    event_date: eventDate || null,
                    start_time: startTime || null,
                    end_time: endTime || null,
                    event_type: eventType.trim() || null,
                    location_address: locationAddress.trim() || null,
                    location_city: locationCity.trim() || null,
                    location_reference:
                        location &&
                        Number.isFinite(location.lat) &&
                        Number.isFinite(location.lng)
                            ? formatLocationReference(location.lat, location.lng)
                            : null,
                    client_fullname: clientFullname.trim() || null,
                    client_phone: clientPhone.trim() || null,
                    client_email: clientEmail.trim() || null,
                    event_description: eventDescription.trim() || null,
                    source: sourceType,
                    payment_mode: paymentMode,
                    advance_amount:
                        paymentMode === "direct" && numericAdvance > 0
                            ? numericAdvance
                            : null,
                })
            });
            const url = `${window.location.origin}/p/${res.token}`;
            setCreatedLink(url);
            addToast({
                title: "Link creado",
                description:
                    paymentMode === "direct"
                        ? "Enlace generado en modo Pago Directo (datos, ubicación GPS y confirmación, 0 % comisión)."
                        : "El link de reserva pre-llenado ha sido generado.",
                color: "success"
            });
        } catch (error: unknown) {
            addToast({
                title: "Error",
                description: (error as Error).message || "No se pudo crear el link",
                color: "danger"
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (createdLink) {
        const cleanDigits = clientPhone.replace(/\D/g, "");
        const waPhone = cleanDigits.length === 9 ? `51${cleanDigits}` : cleanDigits;
        const waText = encodeURIComponent(
            paymentMode === "direct"
                ? `¡Hola${clientFullname ? ` ${clientFullname}` : ""}! Aquí tienes el enlace oficial de Chivapp para que indiques la ubicación exacta en el mapa, completes tus datos y firmes nuestro contrato digital (sin cobro adicional): ${createdLink}`
                : `¡Hola${clientFullname ? ` ${clientFullname}` : ""}! Aquí tienes el enlace oficial de Chivapp con todos los datos de nuestra contrata ya listos para revisar el contrato y confirmar la reserva: ${createdLink}`
        );

        return (
            <div className="flex flex-col gap-4 py-4 text-center">
                <Icon icon="lucide:check-circle-2" className="text-success mx-auto" width={48} />
                <h3 className="text-xl font-bold">
                    {paymentMode === "direct"
                        ? "¡Enlace de datos, ubicación y firma listo!"
                        : "¡Contrata pre-llenada lista!"}
                </h3>
                <p className="text-sm text-default-500">
                    {paymentMode === "direct"
                        ? "Tu cliente abrirá el enlace para marcar el punto GPS en el mapa, completar sus datos y firmar el contrato digital (0 % comisión, sin pasarela de pago)."
                        : "Tu cliente abrirá el enlace con todos los datos que completaste ya cargados, listo para firmar y pagar."}
                </p>
                <div className="bg-content2 p-3 rounded-lg flex items-center justify-between gap-2 border border-default-200">
                    <span className="text-sm truncate select-all">{createdLink}</span>
                    <Button 
                        isIconOnly 
                        aria-label="Copiar enlace de pago"
                        size="sm" 
                        color="primary" 
                        variant="flat"
                        onPress={() => {
                            navigator.clipboard.writeText(createdLink);
                            addToast({ title: "Copiado al portapapeles", color: "success" });
                        }}
                    >
                        <Icon icon="lucide:copy" width={16} />
                    </Button>
                </div>
                {waPhone.length >= 9 && (
                    <Button
                        as="a"
                        href={`https://wa.me/${waPhone}?text=${waText}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        color="success"
                        variant="flat"
                        startContent={<Icon icon="ic:baseline-whatsapp" width={20} />}
                    >
                        Enviar link directo por WhatsApp a {clientFullname || clientPhone}
                    </Button>
                )}
                <Button color="primary" onPress={onSuccess} className="mt-2">Cerrar</Button>
            </div>
        );
    }

    const parsedPrice = parseFloat(price) || 0;
    const parsedAdvance = parseFloat(advanceAmount) || 0;
    const directRemaining = Math.max(0, parsedPrice - parsedAdvance);
    const eventTypeOptions = getEventTypeOptions(eventType);
    const bookingPreview = {
        price_agreed: parsedPrice,
        platform_fee_percent: livePlatformFeePercent
    };
    const totalToPay = contractorPayableTotal(bookingPreview) || 0;
    const feeToPay = platformFeeAmount(bookingPreview) || 0;

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 py-2">
            {/* Selector de Modalidad del Enlace */}
            <div className="flex flex-col gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-default-600">
                    Modalidad del enlace para el cliente
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                        type="button"
                        onClick={() => setPaymentMode("platform")}
                        className={`text-left rounded-xl border p-3 transition-all flex flex-col gap-1 ${
                            paymentMode === "platform"
                                ? "border-2 border-primary bg-primary/10"
                                : "border-default-200 bg-content1 hover:border-default-300"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                <Icon
                                    icon="material-symbols:shield-lock-outline"
                                    className="text-primary"
                                    width={16}
                                />
                                Cobrar con pasarela Chivapp
                            </span>
                            {paymentMode === "platform" ? (
                                <Icon
                                    icon="material-symbols:check-circle"
                                    className="text-primary"
                                    width={16}
                                />
                            ) : null}
                        </div>
                        <p className="text-[11px] text-default-500 leading-snug">
                            El cliente firma el contrato y paga con tarjeta o Yape en custodia.
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setPaymentMode("direct")}
                        className={`text-left rounded-xl border p-3 transition-all flex flex-col gap-1 ${
                            paymentMode === "direct"
                                ? "border-2 border-secondary bg-secondary/10"
                                : "border-default-200 bg-content1 hover:border-default-300"
                        }`}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                                <Icon
                                    icon="material-symbols:draw-outline"
                                    className="text-secondary"
                                    width={16}
                                />
                                Solo datos, GPS y firma (0 %)
                            </span>
                            {paymentMode === "direct" ? (
                                <Icon
                                    icon="material-symbols:check-circle"
                                    className="text-secondary"
                                    width={16}
                                />
                            ) : null}
                        </div>
                        <p className="text-[11px] text-default-500 leading-snug">
                            Si el cliente ya te pagó por fuera: solo llena ubicación GPS, datos y firma.
                        </p>
                    </button>
                </div>
            </div>
            {/* Bloque de Autocompletado por Voz o Texto (para llamadas / WhatsApp) */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <Icon icon="material-symbols:mic-rounded" className="text-primary shrink-0" width={20} />
                        <span className="text-xs font-bold uppercase tracking-wider text-primary">
                            Autocompletar con Voz o Texto (Llamadas / WhatsApp)
                        </span>
                    </div>
                    <Button
                        size="sm"
                        color={isRecording ? "danger" : "primary"}
                        variant={isRecording ? "solid" : "flat"}
                        className="shrink-0 whitespace-nowrap"
                        onPress={handleToggleVoiceRecording}
                        isDisabled={isExtracting}
                        startContent={
                            <Icon
                                icon={isRecording ? "lucide:square" : "lucide:mic"}
                                width={15}
                            />
                        }
                    >
                        {isRecording ? "Detener audio" : "Dictar por voz"}
                    </Button>
                </div>
                <Textarea
                    aria-label="Resumen de la llamada o mensaje de WhatsApp"
                    minRows={2}
                    maxRows={4}
                    placeholder='Ej: "Cerré por llamada con Carlos Pérez (987654321) un cumpleaños el 2026-12-20 a las 8pm en Av. Mariscal Cáceres 820 Huamanga por S/ 450"'
                    value={quickNote}
                    onValueChange={setQuickNote}
                    variant="bordered"
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleExtractFromText();
                        }
                    }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-default-500 min-w-0">
                        Pega el mensaje del cliente o dicta lo que acordaron por teléfono.
                    </span>
                    <Button
                        size="sm"
                        color="primary"
                        variant="solid"
                        className="shrink-0 whitespace-nowrap"
                        isLoading={isExtracting}
                        onPress={handleExtractFromText}
                        startContent={!isExtracting ? <Icon icon="lucide:sparkles" width={14} /> : undefined}
                    >
                        Extraer datos
                    </Button>
                </div>
            </div>

            <div
                className={`grid grid-cols-1 ${
                    paymentMode === "direct" ? "sm:grid-cols-2" : ""
                } gap-3`}
            >
                <Input
                    label="Precio acordado (obligatorio)"
                    labelPlacement="outside"
                    type="number"
                    min={10}
                    max={50000}
                    step="0.01"
                    description="Monto entre S/ 10.00 y S/ 50,000.00"
                    isRequired
                    value={price}
                    onValueChange={setPrice}
                    variant="bordered"
                    radius="lg"
                    startContent={<span className="text-default-400 text-sm">S/</span>}
                />
                {paymentMode === "direct" && (
                    <Input
                        label="Monto ya abonado (opcional)"
                        labelPlacement="outside"
                        type="number"
                        min={0}
                        max={parsedPrice || 50000}
                        step="0.01"
                        description="Si el cliente ya te pagó una parte o el total por fuera"
                        value={advanceAmount}
                        onValueChange={setAdvanceAmount}
                        variant="bordered"
                        radius="lg"
                        startContent={<span className="text-default-400 text-sm">S/</span>}
                    />
                )}
            </div>
            
            {parsedPrice > 0 && paymentMode === "platform" && (
                <div className="bg-default-50 border border-default-200 rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex justify-between items-center gap-3 text-sm">
                        <span className="text-default-500 min-w-0">Tu ganancia (Precio base)</span>
                        <span className="font-semibold whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(parsedPrice)}</span>
                    </div>
                    <div className="flex justify-between items-center gap-3 text-sm">
                        <span className="text-default-500 min-w-0">Tarifa de servicio</span>
                        <span className="font-semibold whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(feeToPay)}</span>
                    </div>
                    <div className="h-px w-full bg-default-200 my-1"></div>
                    <div className="flex justify-between items-center gap-3">
                        <span className="font-bold min-w-0">Total a pagar por el cliente</span>
                        <span className="font-bold text-primary whitespace-nowrap shrink-0 tabular-nums">{formatCurrency(totalToPay)}</span>
                    </div>
                    <p className="text-xs text-default-500 mt-1 leading-tight">
                        * El cliente pagará esta cantidad. Incluye la comisión de la plataforma y los cargos de procesamiento bancario.
                    </p>
                </div>
            )}

            {parsedPrice > 0 && paymentMode === "direct" && (
                <div className="bg-secondary/10 border border-secondary/25 rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-secondary">
                        <span>Resumen del acuerdo directo</span>
                        <span>0 % comisión Chivapp</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        <div>
                            <p className="text-[11px] text-default-500">Tarifa total</p>
                            <p className="text-sm font-bold text-foreground tabular-nums">
                                {formatCurrency(parsedPrice)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">Monto abonado</p>
                            <p className="text-sm font-bold text-success-text tabular-nums">
                                {formatCurrency(parsedAdvance)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">Pendiente al evento</p>
                            <p className="text-sm font-bold text-foreground tabular-nums">
                                {formatCurrency(directRemaining)}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                    label="Fecha del evento"
                    type="date"
                    min={todayPeruIso()}
                    value={eventDate}
                    onValueChange={setEventDate}
                    variant="bordered"
                    radius="lg"
                />
                <Input
                    label="Hora de inicio"
                    type="time"
                    value={startTime}
                    onValueChange={setStartTime}
                    variant="bordered"
                    radius="lg"
                />
                <Input
                    label="Hora de fin (opcional)"
                    type="time"
                    value={endTime}
                    onValueChange={setEndTime}
                    variant="bordered"
                    radius="lg"
                />
            </div>

            <div className="flex items-center justify-between pt-1">
                <button
                    type="button"
                    onClick={() => setShowExtraFields((v) => !v)}
                    className="text-xs font-semibold text-primary flex items-center gap-1.5 hover:underline"
                >
                    <Icon
                        icon={showExtraFields ? "lucide:chevron-up" : "lucide:chevron-down"}
                        width={16}
                    />
                    {showExtraFields
                        ? "Ocultar datos pre-llenados del evento y cliente"
                        : "Pre-llenar lugar, tipo de evento y datos del cliente (recomendado)"}
                </button>
            </div>

            {showExtraFields && (
                <div className="flex flex-col gap-3 rounded-xl border border-default-200 bg-default-50/50 p-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                            label="Tipo de evento"
                            placeholder="Selecciona el tipo de evento"
                            selectedKeys={eventType ? new Set([eventType]) : new Set()}
                            onSelectionChange={(keys) => {
                                if (keys === "all") return;
                                setEventType(Array.from(keys)[0]?.toString() ?? "");
                            }}
                            variant="bordered"
                            radius="lg"
                        >
                            {eventTypeOptions.map((type) => (
                                <SelectItem key={type}>{type}</SelectItem>
                            ))}
                        </Select>
                        <Input
                            label="Distrito o ciudad"
                            placeholder="Ej. Huamanga, Ayacucho"
                            value={locationCity}
                            onValueChange={setLocationCity}
                            variant="bordered"
                            radius="lg"
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-default-600">
                                Ubicación del evento (puedes pegar un enlace de WhatsApp / Maps)
                            </span>
                            <Button
                                size="sm"
                                variant="flat"
                                color="primary"
                                radius="lg"
                                className="h-7 text-xs"
                                onPress={() => setShowMapPicker((v) => !v)}
                                startContent={<Icon icon="lucide:map-pin" width={13} />}
                            >
                                {showMapPicker ? "Ocultar mapa" : "Marcar en el mapa"}
                            </Button>
                        </div>
                        <Input
                            label="Dirección exacta o link de Maps"
                            labelPlacement="outside"
                            placeholder="Ej. Av. Mariscal Cáceres 820 o pega https://maps.app.goo.gl/..."
                            value={locationAddress}
                            onPaste={(e) => {
                                const pasted = e.clipboardData?.getData("text") ?? "";
                                if (pasted && looksLikeSharedLocationText(pasted)) {
                                    e.preventDefault();
                                    setLocationAddress(pasted.trim());
                                    void handleResolvePastedLocation(pasted);
                                }
                            }}
                            onValueChange={(val) => {
                                setLocationAddress(val);
                                if (looksLikeSharedLocationText(val)) {
                                    void handleResolvePastedLocation(val);
                                    return;
                                }
                                setLocation((prev) =>
                                    prev ? { ...prev, address: val } : null,
                                );
                            }}
                            variant="bordered"
                            radius="lg"
                        />
                        {showMapPicker ? (
                            <LocationMapPickerField
                                value={location}
                                onChange={(loc) => {
                                    setLocation(loc);
                                    if (loc.address) setLocationAddress(loc.address);
                                    if (loc.city) setLocationCity(loc.city);
                                }}
                                fallbackQuery={
                                    [locationAddress.trim(), locationCity.trim()]
                                        .filter(Boolean)
                                        .join(", ") || undefined
                                }
                            />
                        ) : null}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Nombre del cliente"
                            labelPlacement="outside"
                            placeholder="Ej. Carlos Pérez"
                            value={clientFullname}
                            onValueChange={setClientFullname}
                            variant="bordered"
                            radius="lg"
                            autoComplete="name"
                        />
                        <Input
                            label="Celular / WhatsApp del cliente"
                            labelPlacement="outside"
                            type="tel"
                            inputMode="tel"
                            placeholder="Ej. 987654321"
                            value={clientPhone}
                            onValueChange={setClientPhone}
                            variant="bordered"
                            radius="lg"
                            autoComplete="tel"
                        />
                    </div>
                    <Textarea
                        label="Notas o repertorio acordado (opcional)"
                        labelPlacement="outside"
                        placeholder="Ej. 7 integrantes, traje blanco, incluir Las Mañanitas y El Rey"
                        minRows={2}
                        value={eventDescription}
                        onValueChange={setEventDescription}
                        variant="bordered"
                        radius="lg"
                    />
                </div>
            )}

            <Input
                label="Correo del cliente (opcional)"
                labelPlacement="outside"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="Ej. cliente@correo.com"
                description="Si lo indicas, el enlace quedará reservado únicamente para ese correo."
                value={clientEmail}
                onValueChange={setClientEmail}
                variant="bordered"
                radius="lg"
            />
            <div className="bg-primary/10 p-3 rounded-lg mt-1">
                <p className="text-xs text-primary-text">
                    Todo lo que dejes cargado aquí le aparecerá <strong>ya completado</strong> a tu cliente cuando abra el enlace, para que solo revise, firme el contrato digital y pague.
                </p>
            </div>
            <div className="flex justify-end gap-2 mt-1">
                <Button type="submit" color="primary" isLoading={isSubmitting}>
                    Generar link de contrata
                </Button>
            </div>
        </form>
    );
}
