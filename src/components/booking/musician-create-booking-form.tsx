"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Accordion, AccordionItem, Button, Checkbox, Input, Select, SelectItem, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import AgreementDictation, { type AgreementData } from "@/components/booking/agreement-dictation";
import EventDurationField from "@/components/booking/event-duration-field";
import EventPlaceField, { EMPTY_PLACE, mergePlace, placeReference, type EventPlace } from "@/components/booking/event-place-field";
import { formatCurrency, getEventTypeOptions } from "@/lib/booking-labels";
import { createMusicianBooking } from "@/lib/bookings";
import { formatPeruDate } from "@/lib/date-utils";
import { listEnsembleMembers } from "@/lib/ensemble-members";
import { addHoursToTime, formatClock, hoursBetween } from "@/lib/event-duration";
import { formatLocationReference, getMinEventDate, normalizeStartTime, searchPlaces } from "@/lib/geocoding";
import { advanceError, parseSoles, priceError } from "@/lib/money-input";
import { getMusicianProfile } from "@/lib/profiles";
import { SELECT_IN_MODAL } from "@/lib/select-in-modal";
import OutsideHoursNotice from "@/components/booking/outside-hours-notice";
import type { BookingOut, EnsembleMemberOut } from "@/types/api";

const DOCUMENT_TYPES = ["DNI", "CE", "Pasaporte", "RUC", "Otro"];
const DEFAULT_HOURS = 2;

type Field = "eventType" | "eventDate" | "startTime" | "endTime" | "place" | "phone" | "price" | "advance";

const FIELD_IDS: Record<Field, string> = {
    eventType: "contrata-tipo",
    eventDate: "contrata-fecha",
    startTime: "contrata-hora",
    endTime: "contrata-hora",
    place: "contrata-lugar",
    phone: "contrata-celular",
    price: "contrata-monto",
    advance: "contrata-abono",
};

type Props = {
    /** La contrata ya se guardó: actualiza la lista sin cerrar el formulario. */
    onCreated?: (booking: BookingOut) => void;
    onClose?: () => void;
};

/** Contrata acordada y pagada por fuera: bloquea la agenda. Todo en una pantalla; lo opcional queda plegado. */
export default function MusicianCreateBookingForm({ onCreated, onClose }: Props) {
    const [eventType, setEventType] = useState("");
    const [eventDate, setEventDate] = useState("");
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [place, setPlace] = useState<EventPlace>(EMPTY_PLACE);
    const [phone, setPhone] = useState("");
    const [price, setPrice] = useState("");

    const [fullname, setFullname] = useState("");
    const [email, setEmail] = useState("");
    const [documentType, setDocumentType] = useState("DNI");
    const [documentNumber, setDocumentNumber] = useState("");
    const [advance, setAdvance] = useState("");
    const [paymentNote, setPaymentNote] = useState("");
    const [bandNotes, setBandNotes] = useState("");
    const [openPanels, setOpenPanels] = useState<Set<string>>(new Set());

    const [members, setMembers] = useState<EnsembleMemberOut[]>([]);
    const [membersFailed, setMembersFailed] = useState(false);
    const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());

    const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [created, setCreated] = useState<BookingOut | null>(null);

    const minEventDate = useMemo(() => getMinEventDate(), []);
    const eventTypeOptions = useMemo(() => getEventTypeOptions(eventType), [eventType]);
    const total = parseSoles(price);
    const paid = parseSoles(advance) ?? 0;

    useEffect(() => {
        let cancelled = false;
        getMusicianProfile()
            .then(async (profile) => {
                if (profile.profile_type !== "group") return;
                const eligible = (await listEnsembleMembers()).filter((m) => m.status !== "inactive");
                if (cancelled) return;
                setMembers(eligible);
                setSelectedMembers(new Set(eligible.map((m) => m.id)));
            })
            .catch(() => {
                if (!cancelled) setMembersFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    function clearError(field: Field) {
        setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    }

    function changeStart(value: string) {
        // Al mover el inicio se conserva la duración elegida.
        setEndTime(value ? addHoursToTime(value, hoursBetween(startTime, endTime) ?? DEFAULT_HOURS) : "");
        setStartTime(value);
        clearError("startTime");
        clearError("endTime");
    }

    function applyAgreement(data: AgreementData): number {
        let filled = 0;
        const take = (value: string | null | undefined, set: (v: string) => void) => {
            if (!value) return;
            set(value);
            filled += 1;
        };
        take(data.price != null && data.price >= 10 ? String(data.price) : null, setPrice);
        take(data.event_type, setEventType);
        take(data.event_date, setEventDate);
        take(data.client_phone, setPhone);
        take(data.client_fullname, setFullname);
        take(data.client_email, setEmail);
        take(data.client_document_number, setDocumentNumber);
        take(data.event_description, setBandNotes);
        const start = data.start_time?.slice(0, 5);
        const end = data.end_time?.slice(0, 5);
        take(start, setStartTime);
        if (end) take(end, setEndTime);
        else if (start) setEndTime(addHoursToTime(start, DEFAULT_HOURS));
        const merged = mergePlace(place, data);
        if (merged.filled) setPlace(merged.place);
        // Si llegó algo de lo opcional, se despliega para que se pueda revisar.
        if (data.client_fullname || data.client_email || data.client_document_number || data.event_description) {
            setOpenPanels((current) => new Set(current).add("extra"));
        }
        setErrors({});
        return filled + merged.filled;
    }

    function validate(): Partial<Record<Field, string>> {
        const next: Partial<Record<Field, string>> = {};
        const hours = hoursBetween(startTime, endTime);
        if (eventType.trim().length < 2) next.eventType = "Elige el tipo de evento.";
        if (!eventDate) next.eventDate = "Elige la fecha.";
        else if (eventDate < minEventDate) next.eventDate = "La fecha ya pasó.";
        if (!startTime) next.startTime = "Elige la hora de inicio.";
        else if (endTime && hours == null) next.endTime = "La hora de fin no puede ser igual al inicio.";
        else if (endTime && endTime < startTime && ((hours ?? 0) > 12 || endTime > "08:00")) {
            next.endTime = "Revisa la hora de fin: debe ser posterior al inicio.";
        }
        if (place.address.trim().length < 3) next.place = "Escribe la dirección o marca el punto en el mapa.";
        if (phone.replace(/\D/g, "").length < 7) next.phone = "Escribe el celular del cliente.";
        const priceProblem = priceError(price);
        if (priceProblem) next.price = priceProblem;
        const advanceProblem = advanceError(advance, total);
        if (advanceProblem) next.advance = advanceProblem;
        return next;
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (isSubmitting) return;
        const problems = validate();
        setErrors(problems);
        const first = (Object.keys(FIELD_IDS) as Field[]).find((field) => problems[field]);
        if (first) {
            if (first === "advance") setOpenPanels((current) => new Set(current).add("extra"));
            requestAnimationFrame(() => document.getElementById(FIELD_IDS[first])?.focus());
            return;
        }

        setIsSubmitting(true);
        try {
            const address = place.address.trim();
            const city = place.city.trim() || null;
            let reference = placeReference(place);
            if (!reference && address.toLowerCase() !== city?.toLowerCase()) {
                const [match] = await searchPlaces([address, city].filter(Boolean).join(", ")).catch(() => []);
                if (match) reference = formatLocationReference(match.lat, match.lng);
            }
            // Texto que se guarda y se vuelve a leer (parseDirectBookingAdvance): sin separador de miles, igual que el servidor.
            const notes = [paid > 0 ? `Monto abonado: S/ ${paid.toFixed(2)}` : "", paymentNote.trim()].filter(Boolean).join(" · ");
            const booking = await createMusicianBooking({
                contractor_fullname: fullname.trim() || null,
                contractor_email: email.trim().toLowerCase() || null,
                contractor_phone: phone.trim(),
                document_type: documentNumber.trim() ? documentType || "DNI" : null,
                document_number: documentNumber.trim() || null,
                contractor_address: address,
                contractor_city: city,
                event_date: eventDate,
                start_time: normalizeStartTime(startTime),
                end_time: endTime ? normalizeStartTime(endTime) : null,
                location_address: address,
                location_city: city,
                location_reference: reference,
                event_type: eventType.trim(),
                event_description: bandNotes.trim() || null,
                price_agreed: total as number,
                musician_quote_notes: notes || null,
                already_paid: true,
                ensemble_member_ids: selectedMembers.size > 0 ? Array.from(selectedMembers) : null,
            });
            setCreated(booking);
            onCreated?.(booking);
        } catch (error) {
            addToast({
                title: "No se pudo guardar la contrata",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (created) {
        const schedule = `${formatPeruDate(eventDate)}, ${endTime ? `de ${formatClock(startTime)} a ${formatClock(endTime)}` : `a las ${formatClock(startTime)}`}`;
        const digits = phone.replace(/\D/g, "");
        const waPhone = digits.length === 9 ? `51${digits}` : digits;
        const message = [
            `¡Hola${fullname.trim() ? ` ${fullname.trim()}` : ""}! Este es el resumen de lo que acordamos:`,
            `${eventType} · ${schedule}`,
            `Lugar: ${[place.address.trim(), place.city.trim()].filter(Boolean).join(", ")}`,
            `Total: ${formatCurrency(total ?? 0)}${paid > 0 ? ` · Abonado: ${formatCurrency(paid)} · Pendiente: ${formatCurrency(Math.max(0, (total ?? 0) - paid))}` : ""}`,
        ].join("\n");
        return (
            <div className="flex flex-col items-center gap-5 py-4 text-center" role="status">
                <span className="flex size-16 items-center justify-center rounded-full bg-success/15 text-success-text">
                    <Icon icon="material-symbols:check" width={34} aria-hidden="true" />
                </span>
                <div>
                    <h3 className="text-xl font-bold">Contrata guardada</h3>
                    <p className="mt-1 text-default-600">El {schedule} quedó bloqueado en tu agenda.</p>
                    {selectedMembers.size > 0 ? (
                        <p className="mt-1 text-default-600">
                            Convocamos a {selectedMembers.size} {selectedMembers.size === 1 ? "integrante" : "integrantes"}.
                        </p>
                    ) : null}
                </div>
                <div className="flex w-full max-w-sm flex-col gap-2">
                    <Button as={Link} href={`/musician/bookings?id=${created.id}`} color="primary" radius="full" size="lg" className="font-semibold" onPress={onClose}>
                        Ver la contrata
                    </Button>
                    <Button
                        as="a"
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="flat"
                        radius="full"
                        size="lg"
                        className="font-semibold"
                        startContent={<Icon icon="mdi:whatsapp" width={20} aria-hidden="true" />}
                    >
                        Enviar resumen al cliente
                    </Button>
                    {onClose ? (
                        <Button variant="light" radius="full" onPress={onClose}>
                            Cerrar
                        </Button>
                    ) : null}
                </div>
            </div>
        );
    }

    const field = { labelPlacement: "outside", variant: "bordered", radius: "lg" } as const;
    const soles = <span className="text-sm text-default-500">S/</span>;
    const allSelected = selectedMembers.size === members.length;

    return (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
            <AgreementDictation onExtracted={applyAgreement} />

            <Select
                {...field}
                popoverProps={SELECT_IN_MODAL}
                id={FIELD_IDS.eventType}
                label="Tipo de evento"
                placeholder="Elige el tipo de evento"
                isRequired
                isInvalid={Boolean(errors.eventType)}
                errorMessage={errors.eventType}
                selectedKeys={eventType ? new Set([eventType]) : new Set()}
                onSelectionChange={(keys) => {
                    if (keys === "all") return;
                    setEventType(Array.from(keys)[0]?.toString() ?? "");
                    clearError("eventType");
                }}
            >
                {eventTypeOptions.map((type) => (
                    <SelectItem key={type}>{type}</SelectItem>
                ))}
            </Select>

            <div className="grid grid-cols-2 gap-3">
                <Input
                    {...field}
                    id={FIELD_IDS.eventDate}
                    label="Fecha"
                    type="date"
                    isRequired
                    min={minEventDate}
                    value={eventDate}
                    onValueChange={(value) => {
                        setEventDate(value);
                        clearError("eventDate");
                    }}
                    isInvalid={Boolean(errors.eventDate)}
                    errorMessage={errors.eventDate}
                />
                <Input
                    {...field}
                    id={FIELD_IDS.startTime}
                    label="Hora de inicio"
                    type="time"
                    isRequired
                    value={startTime}
                    onValueChange={changeStart}
                    isInvalid={Boolean(errors.startTime)}
                    errorMessage={errors.startTime}
                />
            </div>

            <EventDurationField
                startTime={startTime}
                endTime={endTime}
                error={errors.endTime}
                onChange={(value) => {
                    setEndTime(value);
                    clearError("endTime");
                }}
            />
            <OutsideHoursNotice eventDate={eventDate} startTime={startTime} />

            <EventPlaceField
                inputId={FIELD_IDS.place}
                value={place}
                isRequired
                error={errors.place}
                onChange={(next) => {
                    setPlace(next);
                    clearError("place");
                }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                    {...field}
                    id={FIELD_IDS.phone}
                    label="Celular del cliente"
                    type="tel"
                    inputMode="tel"
                    placeholder="Ej. 987 654 321"
                    isRequired
                    maxLength={40}
                    value={phone}
                    onValueChange={(value) => {
                        setPhone(value);
                        clearError("phone");
                    }}
                    isInvalid={Boolean(errors.phone)}
                    errorMessage={errors.phone}
                />
                <Input
                    {...field}
                    id={FIELD_IDS.price}
                    label="Monto total"
                    inputMode="decimal"
                    placeholder="0.00"
                    isRequired
                    value={price}
                    onValueChange={(value) => {
                        setPrice(value);
                        clearError("price");
                    }}
                    startContent={soles}
                    isInvalid={Boolean(errors.price)}
                    errorMessage={errors.price}
                    description="Chivapp no cobra comisión por esta contrata."
                />
            </div>

            <Accordion
                variant="bordered"
                selectionMode="multiple"
                selectedKeys={openPanels}
                onSelectionChange={(keys) => setOpenPanels(new Set(keys === "all" ? ["extra", "members"] : Array.from(keys).map(String)))}
            >
                {[
                    <AccordionItem
                        key="extra"
                        aria-label="Más datos, opcional"
                        title="Más datos (opcional)"
                        subtitle="Nombre, documento, correo, abono y notas"
                    >
                        <div className="flex flex-col gap-4 pb-3 pt-1">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <Input {...field} label="Nombre del cliente" placeholder="Ej. Carlos Pérez" maxLength={120} value={fullname} onValueChange={setFullname} />
                                <Input {...field} label="Correo" type="email" inputMode="email" placeholder="Ej. cliente@correo.com" value={email} onValueChange={setEmail} />
                                <Select
                                    {...field}
                                    popoverProps={SELECT_IN_MODAL}
                                    label="Tipo de documento"
                                    disallowEmptySelection
                                    selectedKeys={[documentType]}
                                    onSelectionChange={(keys) => setDocumentType(String(Array.from(keys)[0] ?? "DNI"))}
                                >
                                    {DOCUMENT_TYPES.map((type) => (
                                        <SelectItem key={type}>{type}</SelectItem>
                                    ))}
                                </Select>
                                <Input {...field} label="Número de documento" placeholder="Ej. 71234567" maxLength={60} value={documentNumber} onValueChange={setDocumentNumber} />
                                <Input
                                    {...field}
                                    id={FIELD_IDS.advance}
                                    label="Monto ya abonado"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    startContent={soles}
                                    value={advance}
                                    onValueChange={(value) => {
                                        setAdvance(value);
                                        clearError("advance");
                                    }}
                                    isInvalid={Boolean(errors.advance)}
                                    errorMessage={errors.advance}
                                    description={
                                        total != null && paid > 0 && paid <= total
                                            ? `Te falta cobrar ${formatCurrency(total - paid)}.`
                                            : "Lo que el cliente ya te pagó por fuera."
                                    }
                                />
                                <Input {...field} label="Medio de pago o nota" placeholder="Ej. Yape, efectivo o transferencia" maxLength={500} value={paymentNote} onValueChange={setPaymentNote} />
                            </div>
                            <Textarea
                                {...field}
                                label="Notas y repertorio para la banda"
                                placeholder="Ej. Vestimenta formal, canciones pedidas o cómo llegar"
                                minRows={2}
                                maxLength={2000}
                                value={bandNotes}
                                onValueChange={setBandNotes}
                            />
                            <p className="text-sm text-default-500">
                                Con el nombre, el documento o el correo dejamos listo el perfil del cliente para cuando quiera entrar a Chivapp.
                            </p>
                        </div>
                    </AccordionItem>,
                    ...(members.length > 0
                        ? [
                              <AccordionItem
                                  key="members"
                                  aria-label="Integrantes convocados"
                                  title={`Integrantes: ${selectedMembers.size} de ${members.length}`}
                                  subtitle={selectedMembers.size > 0 ? "Reciben la convocatoria al guardar" : "No se convocará a nadie"}
                              >
                                  <div className="flex flex-col gap-3 pb-3 pt-1">
                                      <Button
                                          type="button"
                                          size="sm"
                                          variant="flat"
                                          radius="lg"
                                          className="min-h-10 self-start"
                                          onPress={() => setSelectedMembers(allSelected ? new Set() : new Set(members.map((m) => m.id)))}
                                      >
                                          {allSelected ? "Desmarcar a todos" : "Marcar a todos"}
                                      </Button>
                                      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                          {members.map((member) => (
                                              <li key={member.id} className="flex items-center justify-between gap-2 rounded-xl border border-default-200 p-3">
                                                  <Checkbox
                                                      isSelected={selectedMembers.has(member.id)}
                                                      onValueChange={(checked) =>
                                                          setSelectedMembers((current) => {
                                                              const next = new Set(current);
                                                              if (checked) next.add(member.id);
                                                              else next.delete(member.id);
                                                              return next;
                                                          })
                                                      }
                                                  >
                                                      <span className="block text-sm font-semibold">{member.fullname}</span>
                                                      {member.specialties.length > 0 ? (
                                                          <span className="block text-xs text-default-500">{member.specialties.slice(0, 2).join(", ")}</span>
                                                      ) : null}
                                                  </Checkbox>
                                                  {member.profile_slug ? (
                                                      <a
                                                          href={`/${member.profile_slug}`}
                                                          target="_blank"
                                                          rel="noopener noreferrer"
                                                          aria-label={`Ver el perfil de ${member.fullname}`}
                                                          className="shrink-0 text-xs font-medium text-primary-text hover:underline"
                                                      >
                                                          Ver perfil
                                                      </a>
                                                  ) : null}
                                              </li>
                                          ))}
                                      </ul>
                                  </div>
                              </AccordionItem>,
                          ]
                        : []),
                ]}
            </Accordion>

            {membersFailed ? (
                <p role="status" className="text-sm text-warning-text">
                    No pudimos cargar a tus integrantes. Guarda la contrata y convócalos después desde la reserva.
                </p>
            ) : null}

            <Button type="submit" color="primary" radius="full" size="lg" fullWidth className="font-bold" isLoading={isSubmitting}>
                Guardar contrata
            </Button>
        </form>
    );
}
