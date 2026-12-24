"use client";

import { FormEvent, useState } from "react";
import { Accordion, AccordionItem, Button, Input, Select, SelectItem, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import AgreementDictation, { type AgreementData } from "@/components/booking/agreement-dictation";
import EventDurationField from "@/components/booking/event-duration-field";
import EventPlaceField, { EMPTY_PLACE, mergePlace, placeReference, type EventPlace } from "@/components/booking/event-place-field";
import FeeUnknownNote from "@/components/booking/fee-unknown-note";
import { usePlatformFee } from "@/hooks/use-platform-fee";
import { apiFetch } from "@/lib/api";
import { formatCurrency, getEventTypeOptions } from "@/lib/booking-labels";
import type { BookingLinkOut } from "@/lib/booking-links";
import { todayPeruIso } from "@/lib/date-utils";
import { addHoursToTime, hoursBetween } from "@/lib/event-duration";
import { advanceError, parseSoles, priceError } from "@/lib/money-input";
import { SELECT_IN_MODAL } from "@/lib/select-in-modal";
import { contractorPayableTotal, platformFeeAmount } from "@/lib/platform-fee";

type PaymentMode = "platform" | "direct";

const MODES: { value: PaymentMode; icon: string; title: string; text: string }[] = [
    {
        value: "platform",
        icon: "material-symbols:shield-lock-outline",
        title: "Que pague por Chivapp",
        text: "Paga con tarjeta o Yape. Guardamos el dinero hasta que termine el show.",
    },
    {
        value: "direct",
        icon: "material-symbols:draw-outline",
        title: "Ya me pagó o me paga directo",
        text: "Solo completa sus datos, marca el lugar y acepta el contrato. Sin comisión.",
    },
];

type Props = {
    /** El enlace ya existe: actualiza la lista sin cerrar el formulario. */
    onCreated: () => void;
    onClose: () => void;
};

type Errors = { price?: string; advance?: string; endTime?: string; email?: string };

export default function MusicianCreateLinkForm({ onCreated, onClose }: Props) {
    const [paymentMode, setPaymentMode] = useState<PaymentMode>("platform");
    const [price, setPrice] = useState("");
    const [advance, setAdvance] = useState("");
    const [eventDate, setEventDate] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [eventType, setEventType] = useState("");
    const [place, setPlace] = useState<EventPlace>(EMPTY_PLACE);
    const [clientFullname, setClientFullname] = useState("");
    const [clientPhone, setClientPhone] = useState("");
    const [clientEmail, setClientEmail] = useState("");
    const [notes, setNotes] = useState("");
    const [source, setSource] = useState<"manual" | "voice_dictation">("manual");
    const [isExtraOpen, setIsExtraOpen] = useState(false);

    const [errors, setErrors] = useState<Errors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [createdLink, setCreatedLink] = useState<string | null>(null);
    const { percent: feePercent, failed: feeFailed, retry: retryFee } = usePlatformFee();

    const isDirect = paymentMode === "direct";
    const total = parseSoles(price);
    const paid = isDirect ? (parseSoles(advance) ?? 0) : 0;

    function applyAgreement(data: AgreementData): number {
        let filled = 0;
        const take = (value: string | null | undefined, set: (v: string) => void) => {
            if (!value) return;
            set(value);
            filled += 1;
        };
        take(data.price != null && data.price >= 10 ? String(data.price) : null, setPrice);
        take(data.event_date, setEventDate);
        take(data.start_time?.slice(0, 5), setStartTime);
        take(data.end_time?.slice(0, 5), setEndTime);
        const beforeExtra = filled;
        take(data.event_type, setEventType);
        take(data.client_fullname, setClientFullname);
        take(data.client_phone, setClientPhone);
        take(data.client_email, setClientEmail);
        take(data.event_description, setNotes);
        const merged = mergePlace(place, data);
        if (merged.filled) setPlace(merged.place);
        filled += merged.filled;
        if (filled > beforeExtra) setIsExtraOpen(true);
        if (filled > 0) setSource("voice_dictation");
        setErrors({});
        return filled;
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (isSubmitting) return;
        const next: Errors = {};
        const priceProblem = priceError(price);
        if (priceProblem) next.price = priceProblem;
        const advanceProblem = isDirect ? advanceError(advance, total) : null;
        if (advanceProblem) next.advance = advanceProblem;
        if (startTime && endTime && hoursBetween(startTime, endTime) == null) {
            next.endTime = "La hora de fin no puede ser igual al inicio.";
        }
        if (clientEmail.trim() && !/^\S+@\S+\.\S+$/.test(clientEmail.trim())) next.email = "Revisa el correo.";
        setErrors(next);
        if (Object.keys(next).length > 0) {
            if (next.email) setIsExtraOpen(true);
            const target = next.price ? "enlace-monto" : next.advance ? "enlace-abono" : next.endTime ? "enlace-hora" : "enlace-correo";
            requestAnimationFrame(() => document.getElementById(target)?.focus());
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await apiFetch<BookingLinkOut>("/booking-links", {
                method: "POST",
                body: JSON.stringify({
                    price: total,
                    event_date: eventDate || null,
                    start_time: startTime || null,
                    end_time: startTime && endTime ? endTime : null,
                    event_type: eventType.trim() || null,
                    location_address: place.address.trim() || null,
                    location_city: place.city.trim() || null,
                    location_reference: placeReference(place),
                    client_fullname: clientFullname.trim() || null,
                    client_phone: clientPhone.trim() || null,
                    client_email: clientEmail.trim() || null,
                    event_description: notes.trim() || null,
                    source,
                    payment_mode: paymentMode,
                    advance_amount: paid > 0 ? paid : null,
                }),
            });
            setCreatedLink(`${window.location.origin}/p/${res.token}`);
            onCreated();
        } catch (error) {
            addToast({
                title: "No se pudo crear el enlace",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSubmitting(false);
        }
    }

    async function copyLink(link: string) {
        try {
            await navigator.clipboard.writeText(link);
            addToast({ title: "Enlace copiado", color: "success" });
        } catch {
            addToast({ title: "Copia el enlace manualmente", color: "warning" });
        }
    }

    if (createdLink) {
        const digits = clientPhone.replace(/\D/g, "");
        const waPhone = digits.length === 9 ? `51${digits}` : digits;
        const greeting = `¡Hola${clientFullname.trim() ? ` ${clientFullname.trim()}` : ""}!`;
        const message = isDirect
            ? `${greeting} Entra aquí para completar tus datos, marcar el lugar en el mapa y aceptar nuestro contrato (sin cobro adicional): ${createdLink}`
            : `${greeting} Entra aquí para revisar los datos de tu evento, aceptar el contrato y confirmar la reserva: ${createdLink}`;
        return (
            <div className="flex flex-col items-center gap-5 py-4 text-center" role="status">
                <span className="flex size-16 items-center justify-center rounded-full bg-success/15 text-success-text">
                    <Icon icon="material-symbols:check" width={34} aria-hidden="true" />
                </span>
                <div>
                    <h3 className="text-xl font-bold">Enlace listo</h3>
                    <p className="mt-1 text-default-600">
                        {isDirect
                            ? "Tu cliente completa sus datos, marca el lugar y acepta el contrato. No se le cobra nada."
                            : `Tu cliente revisa los datos, acepta el contrato y paga. Tú recibes ${formatCurrency(total ?? 0)}.`}
                    </p>
                </div>
                <p className="w-full select-all break-all rounded-xl border border-default-200 bg-default-50 px-4 py-3 text-sm">{createdLink}</p>
                <div className="flex w-full max-w-sm flex-col gap-2">
                    <Button
                        as="a"
                        // Sin número, WhatsApp pide elegir el contacto.
                        href={`https://wa.me/${waPhone.length >= 9 ? waPhone : ""}?text=${encodeURIComponent(message)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        color="primary"
                        radius="full"
                        size="lg"
                        className="font-semibold"
                        startContent={<Icon icon="mdi:whatsapp" width={20} aria-hidden="true" />}
                    >
                        Enviar por WhatsApp
                    </Button>
                    <Button variant="flat" radius="full" size="lg" className="font-semibold" startContent={<Icon icon="lucide:copy" width={18} aria-hidden="true" />} onPress={() => void copyLink(createdLink)}>
                        Copiar enlace
                    </Button>
                    <Button variant="light" radius="full" onPress={onClose}>
                        Cerrar
                    </Button>
                </div>
            </div>
        );
    }

    const field = { labelPlacement: "outside", variant: "bordered", radius: "lg" } as const;
    const soles = <span className="text-sm text-default-500">S/</span>;
    const quote = { price_agreed: total ?? 0, platform_fee_percent: feePercent ?? 0 };
    const isFeeUnknown = !isDirect && feePercent == null;
    const rows: [string, number][] = isDirect
        ? [
              ["Ya abonado", paid],
              ["Pendiente al evento", Math.max(0, (total ?? 0) - paid)],
          ]
        : [
              ["Tú recibes", total ?? 0],
              ["Tarifa de servicio", platformFeeAmount(quote) || 0],
              ["Tu cliente paga", contractorPayableTotal(quote) || 0],
          ];

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <AgreementDictation onExtracted={applyAgreement} />

            <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm text-foreground">¿Cómo te paga?</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {MODES.map((mode) => (
                        <label
                            key={mode.value}
                            className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                                paymentMode === mode.value ? "border-primary bg-primary/10" : "border-default-200 bg-content1 hover:border-default-300"
                            }`}
                        >
                            <input
                                type="radio"
                                name="enlace-modalidad"
                                value={mode.value}
                                checked={paymentMode === mode.value}
                                onChange={() => setPaymentMode(mode.value)}
                                className="sr-only"
                            />
                            <Icon icon={mode.icon} width={22} className="mt-0.5 shrink-0 text-primary-text" aria-hidden="true" />
                            <span>
                                <span className="block font-semibold">{mode.title}</span>
                                <span className="block text-sm text-default-600">{mode.text}</span>
                            </span>
                        </label>
                    ))}
                </div>
            </fieldset>

            <div className={`grid grid-cols-1 gap-3 ${isDirect ? "sm:grid-cols-2" : ""}`}>
                <Input
                    {...field}
                    id="enlace-monto"
                    label="Monto acordado"
                    inputMode="decimal"
                    placeholder="0.00"
                    isRequired
                    value={price}
                    onValueChange={(value) => {
                        setPrice(value);
                        setErrors((current) => ({ ...current, price: undefined }));
                    }}
                    startContent={soles}
                    isInvalid={Boolean(errors.price)}
                    errorMessage={errors.price}
                />
                {isDirect ? (
                    <Input
                        {...field}
                        id="enlace-abono"
                        label="Ya abonado (opcional)"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={advance}
                        onValueChange={(value) => {
                            setAdvance(value);
                            setErrors((current) => ({ ...current, advance: undefined }));
                        }}
                        startContent={soles}
                        isInvalid={Boolean(errors.advance)}
                        errorMessage={errors.advance}
                    />
                ) : null}
            </div>

            {total != null && total > 0 ? (
                <dl className="flex flex-col gap-2 rounded-2xl border border-default-200 bg-default-50 p-4">
                    {(isFeeUnknown ? rows.slice(0, 1) : rows).map(([label, amount], index) => (
                        <div
                            key={label}
                            className={`flex items-center justify-between gap-3 ${index === rows.length - 1 ? "border-t border-default-200 pt-2 font-bold" : "text-sm"}`}
                        >
                            <dt>{label}</dt>
                            <dd className="whitespace-nowrap tabular-nums">{formatCurrency(amount)}</dd>
                        </div>
                    ))}
                    {isFeeUnknown ? <FeeUnknownNote failed={feeFailed} onRetry={retryFee} /> : null}
                    <p className="text-sm text-default-500">
                        {isDirect ? "Chivapp no cobra comisión." : "La tarifa de servicio la paga tu cliente e incluye los cargos bancarios."}
                    </p>
                </dl>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
                <Input {...field} label="Fecha" type="date" min={todayPeruIso()} value={eventDate} onValueChange={setEventDate} />
                <Input
                    {...field}
                    id="enlace-hora"
                    label="Hora de inicio"
                    type="time"
                    value={startTime}
                    onValueChange={(value) => {
                        const hours = hoursBetween(startTime, endTime);
                        setEndTime(value && hours != null ? addHoursToTime(value, hours) : "");
                        setStartTime(value);
                    }}
                />
            </div>

            {startTime ? (
                <EventDurationField
                    startTime={startTime}
                    endTime={endTime}
                    error={errors.endTime}
                    onChange={(value) => {
                        setEndTime(value);
                        setErrors((current) => ({ ...current, endTime: undefined }));
                    }}
                />
            ) : null}

            <Accordion variant="bordered" selectedKeys={isExtraOpen ? ["extra"] : []} onSelectionChange={(keys) => setIsExtraOpen(keys === "all" || keys.size > 0)}>
                <AccordionItem
                    key="extra"
                    aria-label="Datos del evento y del cliente, opcional"
                    title="Datos del evento y del cliente (opcional)"
                    subtitle="Mientras más llenes, menos escribe tu cliente"
                >
                    <div className="flex flex-col gap-4 pb-3 pt-1">
                        <Select
                            {...field}
                            popoverProps={SELECT_IN_MODAL}
                            label="Tipo de evento"
                            placeholder="Elige el tipo de evento"
                            selectedKeys={eventType ? new Set([eventType]) : new Set()}
                            onSelectionChange={(keys) => {
                                if (keys === "all") return;
                                setEventType(Array.from(keys)[0]?.toString() ?? "");
                            }}
                        >
                            {getEventTypeOptions(eventType).map((type) => (
                                <SelectItem key={type}>{type}</SelectItem>
                            ))}
                        </Select>
                        <EventPlaceField inputId="enlace-lugar" value={place} onChange={setPlace} />
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Input {...field} label="Nombre del cliente" placeholder="Ej. Carlos Pérez" maxLength={120} value={clientFullname} onValueChange={setClientFullname} />
                            <Input {...field} label="Celular del cliente" type="tel" inputMode="tel" placeholder="Ej. 987 654 321" maxLength={40} value={clientPhone} onValueChange={setClientPhone} />
                        </div>
                        <Input
                            {...field}
                            id="enlace-correo"
                            label="Correo del cliente"
                            type="email"
                            inputMode="email"
                            placeholder="Ej. cliente@correo.com"
                            description="Si lo escribes, solo esa persona podrá usar el enlace."
                            value={clientEmail}
                            onValueChange={(value) => {
                                setClientEmail(value);
                                setErrors((current) => ({ ...current, email: undefined }));
                            }}
                            isInvalid={Boolean(errors.email)}
                            errorMessage={errors.email}
                        />
                        <Textarea
                            {...field}
                            label="Notas o repertorio acordado"
                            placeholder="Ej. 7 integrantes, traje blanco, canciones pedidas"
                            minRows={2}
                            maxLength={2000}
                            value={notes}
                            onValueChange={setNotes}
                        />
                    </div>
                </AccordionItem>
            </Accordion>

            <p className="text-sm text-default-500">Tu cliente verá lo que llenes y completará lo que falte.</p>

            <Button type="submit" color="primary" radius="full" size="lg" fullWidth className="font-bold" isLoading={isSubmitting}>
                Crear enlace
            </Button>
        </form>
    );
}
