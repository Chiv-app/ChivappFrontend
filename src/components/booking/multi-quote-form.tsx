"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Button, Card, CardBody, Chip, Input, Select, SelectItem, Textarea } from "@heroui/react";
import { useAuth } from "@/contexts/auth-context";
import { useAuthModal } from "@/contexts/auth-modal-context";
import { ApiError, apiFetch } from "@/lib/api";
import { isEmailTakenError } from "@/lib/auth-errors";
import { CANONICAL_EVENT_TYPES } from "@/lib/booking-labels";
import { createBookingsBatch } from "@/lib/bookings";
import { parseEventDateParam, todayPeruIso } from "@/lib/date-utils";
import { addHoursToTime, formatClock } from "@/lib/event-duration";
import { getMusicianById } from "@/lib/musicians";
import {
    MULTI_QUOTE_MAX,
    MULTI_QUOTE_MIN,
    MULTI_QUOTE_NAME,
    parseMultiQuoteIds,
} from "@/lib/multi-quote";
import type { BookingBatchCreate, BookingOut } from "@/types/api";

const EVENT_TYPES = [...CANONICAL_EVENT_TYPES];
const MULTI_QUOTE_DRAFT_KEY = "chivapp:multi-quote-draft";

type Artist = { id: string; name: string };

function toOptionalNumber(value: string): number | undefined {
    const parsed = Number(value);
    return value.trim() !== "" && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export default function MultiQuoteForm() {
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { user, isLoading, refresh, logout } = useAuth();
    const { openLogin } = useAuthModal();

    const idsKey = parseMultiQuoteIds(searchParams.get("ids")).join(",");
    const hasIds = idsKey !== "";
    const [artists, setArtists] = useState<Artist[] | null>(null);
    const [unavailableCount, setUnavailableCount] = useState(0);

    const [eventType, setEventType] = useState("");
    const linkedDate = parseEventDateParam(searchParams.get("fecha"));
    const [eventDate, setEventDate] = useState(linkedDate);
    const [startTime, setStartTime] = useState("");
    const [city, setCity] = useState("");
    const [address, setAddress] = useState("");
    const [guests, setGuests] = useState("");
    const [duration, setDuration] = useState("");
    const [budget, setBudget] = useState("");
    const [description, setDescription] = useState("");
    const [contactName, setContactName] = useState("");
    const [contactEmail, setContactEmail] = useState("");
    const [contactPhone, setContactPhone] = useState("");
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState<BookingOut[] | null>(null);
    /** Hasta recuperar el borrador no se guarda nada: si no, el formulario vacío lo borraría. */
    const [draftReady, setDraftReady] = useState(false);

    // Restore draft from sessionStorage on mount
    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (cancelled) return;
            try {
                const raw = window.sessionStorage.getItem(MULTI_QUOTE_DRAFT_KEY);
                if (!raw) return;
                const draft = JSON.parse(raw) as Record<string, string>;
                if (draft.eventType) setEventType(draft.eventType);
                if (draft.eventDate) setEventDate((current) => current || draft.eventDate);
                if (draft.startTime) setStartTime(draft.startTime);
                if (draft.city) setCity(draft.city);
                if (draft.address) setAddress(draft.address);
                if (draft.guests) setGuests(draft.guests);
                if (draft.duration) setDuration(draft.duration);
                if (draft.budget) setBudget(draft.budget);
                if (draft.description) setDescription(draft.description);
                if (draft.contactName) setContactName(draft.contactName);
                if (draft.contactEmail) setContactEmail(draft.contactEmail);
                if (draft.contactPhone) setContactPhone(draft.contactPhone);
            } catch {
                // ignore storage errors
            } finally {
                setDraftReady(true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    // Persist draft to sessionStorage
    useEffect(() => {
        if (!draftReady) return;
        try {
            window.sessionStorage.setItem(
                MULTI_QUOTE_DRAFT_KEY,
                JSON.stringify({
                    eventType,
                    eventDate,
                    startTime,
                    city,
                    address,
                    guests,
                    duration,
                    budget,
                    description,
                    contactName,
                    contactEmail,
                    contactPhone,
                }),
            );
        } catch {
            // ignore storage errors
        }
    }, [
        draftReady,
        eventType,
        eventDate,
        startTime,
        city,
        address,
        guests,
        duration,
        budget,
        description,
        contactName,
        contactEmail,
        contactPhone,
    ]);

    useEffect(() => {
        if (!idsKey) return;
        let cancelled = false;
        const ids = idsKey.split(",");
        void Promise.allSettled(ids.map((id) => getMusicianById(id))).then((results) => {
            if (cancelled) return;
            const found: Artist[] = [];
            let missing = 0;
            results.forEach((result, index) => {
                if (result.status === "fulfilled") {
                    found.push({ id: ids[index], name: result.value.name });
                } else {
                    missing += 1;
                }
            });
            setArtists(found);
            setUnavailableCount(missing);
        });
        return () => {
            cancelled = true;
        };
    }, [idsKey]);

    const hours = toOptionalNumber(duration);
    const endTime = startTime && hours && hours < 24 ? addHoursToTime(startTime, hours) : "";

    const today = useMemo(() => todayPeruIso(), []);
    const redirectTarget = `${pathname}?ids=${idsKey}${linkedDate ? `&fecha=${linkedDate}` : ""}`;
    const isGuest = !user;

    const errors = {
        eventType: !eventType ? "Elige el motivo del evento" : null,
        eventDate: !eventDate
            ? "Indica la fecha"
            : eventDate < today
              ? "La fecha no puede ser anterior a hoy"
              : null,
        startTime: !startTime ? "Indica la hora de inicio" : null,
        city: !city.trim() ? "Indica el distrito o la ciudad" : null,
        contactName: isGuest && !contactName.trim() ? "Indica tu nombre completo" : null,
        contactEmail: isGuest && !contactEmail.trim() ? "Indica tu correo electrónico" : null,
        contactPhone: isGuest && !contactPhone.trim() ? "Indica tu celular de contacto" : null,
    };
    const hasErrors = Object.values(errors).some(Boolean);

    function handleRemoveArtist(id: string) {
        setArtists((current) => (current ? current.filter((a) => a.id !== id) : current));
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setAttempted(true);
        setError(null);
        if (hasErrors || !artists || artists.length < MULTI_QUOTE_MIN) return;

        setSubmitting(true);
        try {
            if (!user) {
                try {
                    await apiFetch("/auth/guest-register", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            fullname: contactName.trim(),
                            email: contactEmail.trim(),
                            phone: contactPhone.trim(),
                        }),
                    });
                    await refresh();
                } catch (err) {
                    const msg = err instanceof Error ? err.message : "";
                    if (
                        err instanceof ApiError &&
                        (err.status === 400 || err.status === 409) &&
                        isEmailTakenError(msg)
                    ) {
                        setError(
                            "Este correo ya tiene una cuenta registrada. Inicia sesión para enviar tu cotización múltiple (tus datos del evento quedan guardados).",
                        );
                        openLogin({ redirect: redirectTarget });
                        return;
                    }
                    throw err;
                }
            }

            const payload: BookingBatchCreate = {
                musician_ids: artists.map((artist) => artist.id),
                event_date: eventDate,
                start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
                location_city: city.trim(),
                location_address: address.trim() || undefined,
                event_type: eventType,
                event_description: description.trim() || undefined,
                guests_count: toOptionalNumber(guests),
                duration_hours: toOptionalNumber(duration),
                estimated_budget: toOptionalNumber(budget),
            };
            const result = await createBookingsBatch(payload);
            try {
                window.sessionStorage.removeItem(MULTI_QUOTE_DRAFT_KEY);
            } catch {
                // ignore
            }
            setCreated(result);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "No pudimos enviar tus solicitudes. Inténtalo de nuevo.",
            );
        } finally {
            setSubmitting(false);
        }
    }

    const heading = (
        <header className="mb-6 flex flex-col gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {MULTI_QUOTE_NAME}
            </h1>
            <p className="max-w-2xl text-default-600 text-pretty">
                Completa los datos de tu evento una sola vez y pide cotización a entre{" "}
                {MULTI_QUOTE_MIN} y {MULTI_QUOTE_MAX} músicos. Cada uno te responde con su
                precio y tú eliges con quién seguir; las demás solicitudes las puedes cancelar cuando quieras.
            </p>
        </header>
    );

    if (created) {
        return (
            <div className="mx-auto max-w-2xl">
                <Card className="border border-success/30 bg-success/5 shadow-soft">
                    <CardBody className="gap-4 p-6">
                        <h1 className="text-2xl font-bold text-foreground">
                            ¡Listo! Enviamos tu solicitud a {created.length} músicos
                        </h1>
                        <p className="text-default-600">
                            Cada músico te responderá con su cotización. Te avisaremos cuando
                            respondan; podrás compararlas en <strong>Mis reservas</strong> y elegir con
                            quién seguir.
                        </p>
                        <ul className="flex flex-wrap gap-2" aria-label="Músicos a los que pediste cotización">
                            {(artists ?? []).map((artist) => (
                                <li key={artist.id}>
                                    <Chip color="success" variant="flat">
                                        {artist.name}
                                    </Chip>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <Button as={Link} href="/contractor/bookings" color="primary" radius="lg" className="font-semibold">
                                Ver mis cotizaciones
                            </Button>
                            <Button as={Link} href="/musicians" variant="bordered" radius="lg">
                                Seguir explorando
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    if (!hasIds) {
        return (
            <div className="mx-auto max-w-2xl">
                {heading}
                <Card className="border border-default-200 shadow-soft">
                    <CardBody className="gap-3 p-6">
                        <p className="text-default-700">
                            Aún no elegiste músicos. En el listado pulsa «{MULTI_QUOTE_NAME}» y toca las
                            tarjetas de los músicos que te interesan.
                        </p>
                        <Button as={Link} href="/musicians" color="primary" radius="lg" className="w-fit font-semibold">
                            Elegir músicos
                        </Button>
                    </CardBody>
                </Card>
            </div>
        );
    }

    if (isLoading) {
        return <p className="text-default-500">Cargando…</p>;
    }

    if (user && user.role !== "contractor") {
        return (
            <div className="mx-auto max-w-2xl">
                {heading}
                <Card className="border border-warning/30 bg-warning/5 shadow-soft">
                    <CardBody className="gap-4 p-6">
                        <p className="text-default-700">
                            Tienes sesión iniciada como{" "}
                            <strong>{user.role === "musician" ? "músico" : "administrador"}</strong> ({user.email}).
                            La cotización múltiple es para clientes que buscan músicos.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                color="warning"
                                variant="flat"
                                radius="lg"
                                className="font-semibold"
                                onPress={() => void logout()}
                            >
                                Cambiar a cuenta de cliente
                            </Button>
                            <Button as={Link} href="/musicians" variant="bordered" radius="lg">
                                Volver al listado
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const tooFew = artists !== null && artists.length < MULTI_QUOTE_MIN;

    return (
        <div className="mx-auto max-w-2xl">
            {heading}

            <section aria-label="Músicos elegidos" className="mb-6 rounded-2xl border border-default-200 bg-content1 p-4">
                <p className="mb-2 text-sm font-semibold text-foreground">
                    Músicos elegidos {artists ? `(${artists.length})` : ""}
                </p>
                {artists === null ? (
                    <p className="text-sm text-default-500">Cargando músicos…</p>
                ) : (
                    <ul className="flex flex-wrap gap-2">
                        {artists.map((artist) => (
                            <li key={artist.id}>
                                <Chip
                                    variant="flat"
                                    color="primary"
                                    onClose={
                                        artists.length > MULTI_QUOTE_MIN
                                            ? () => handleRemoveArtist(artist.id)
                                            : undefined
                                    }
                                >
                                    {artist.name}
                                </Chip>
                            </li>
                        ))}
                    </ul>
                )}
                {unavailableCount > 0 ? (
                    <p className="mt-2 text-sm text-warning-text" role="status">
                        {unavailableCount === 1
                            ? "Uno de los músicos ya no está disponible en Chivapp y se quitó de la lista."
                            : `${unavailableCount} músicos ya no están disponibles en Chivapp y se quitaron de la lista.`}
                    </p>
                ) : null}
                {tooFew ? (
                    <p className="mt-2 text-sm text-danger-text" role="alert">
                        Necesitas al menos {MULTI_QUOTE_MIN} músicos.{" "}
                        <Link href="/musicians" className="font-semibold underline underline-offset-2">
                            Elegir más músicos
                        </Link>
                    </p>
                ) : null}
            </section>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                <Select
                    label="Tipo de evento"
                    placeholder="Selecciona el tipo de evento"
                    selectedKeys={eventType ? new Set([eventType]) : new Set<string>()}
                    onSelectionChange={(keys) => setEventType(Array.from(keys)[0]?.toString() ?? "")}
                    variant="bordered"
                    radius="lg"
                    isRequired
                    isInvalid={attempted && Boolean(errors.eventType)}
                    errorMessage={attempted ? errors.eventType : undefined}
                >
                    {EVENT_TYPES.map((type) => (
                        <SelectItem key={type}>{type}</SelectItem>
                    ))}
                </Select>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                        type="date"
                        label="Fecha del evento"
                        min={today}
                        value={eventDate}
                        onValueChange={setEventDate}
                        variant="bordered"
                        radius="lg"
                        isRequired
                        isInvalid={attempted && Boolean(errors.eventDate)}
                        errorMessage={attempted ? errors.eventDate : undefined}
                    />
                    <Input
                        type="time"
                        label="Hora de inicio"
                        value={startTime}
                        onValueChange={setStartTime}
                        variant="bordered"
                        radius="lg"
                        isRequired
                        isInvalid={attempted && Boolean(errors.startTime)}
                        errorMessage={attempted ? errors.startTime : undefined}
                    />
                </div>

                <Input
                    label="Distrito o ciudad"
                    placeholder="Ej.: Miraflores, Lima"
                    value={city}
                    onValueChange={setCity}
                    variant="bordered"
                    radius="lg"
                    isRequired
                    isInvalid={attempted && Boolean(errors.city)}
                    errorMessage={attempted ? errors.city : undefined}
                    description="La dirección exacta la puedes dar después, cuando elijas al músico."
                />

                <Input
                    label="Dirección exacta del evento (opcional)"
                    labelPlacement="outside"
                    value={address}
                    onValueChange={setAddress}
                    variant="bordered"
                    radius="lg"
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Input
                        type="number"
                        min="1"
                        label="Invitados (opcional)"
                        labelPlacement="outside"
                        value={guests}
                        onValueChange={setGuests}
                        variant="bordered"
                        radius="lg"
                    />
                    <Input
                        type="number"
                        min="0.5"
                        step="0.5"
                        label="Horas de música (opcional)"
                        labelPlacement="outside"
                        value={duration}
                        onValueChange={setDuration}
                        description={endTime ? `Termina a las ${formatClock(endTime)}` : undefined}
                        variant="bordered"
                        radius="lg"
                    />
                    <Input
                        type="number"
                        min="1"
                        label="Presupuesto S/ (opcional)"
                        labelPlacement="outside"
                        value={budget}
                        onValueChange={setBudget}
                        variant="bordered"
                        radius="lg"
                    />
                </div>

                <Textarea
                    label="Detalles del evento (opcional)"
                    labelPlacement="outside"
                    placeholder="Estilo de música, repertorio que te gustaría, tipo de lugar…"
                    value={description}
                    onValueChange={setDescription}
                    variant="bordered"
                    radius="lg"
                    minRows={3}
                    maxLength={1000}
                />

                {isGuest ? (
                    <Card className="border border-primary/25 bg-primary/5 shadow-none">
                        <CardBody className="gap-3 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-bold text-foreground">
                                    Tus datos para recibir las cotizaciones
                                </p>
                                <button
                                    type="button"
                                    onClick={() => openLogin({ redirect: redirectTarget })}
                                    className="text-xs font-semibold text-primary-text hover:underline"
                                >
                                    ¿Ya tienes cuenta? Iniciar sesión
                                </button>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <Input
                                    label="Nombre completo"
                                    placeholder="Tu nombre y apellido"
                                    value={contactName}
                                    onValueChange={setContactName}
                                    variant="bordered"
                                    radius="lg"
                                    isRequired
                                    isInvalid={attempted && Boolean(errors.contactName)}
                                    errorMessage={attempted ? errors.contactName : undefined}
                                />
                                <Input
                                    type="tel"
                                    inputMode="tel"
                                    label="Celular / WhatsApp"
                                    placeholder="999 888 777"
                                    value={contactPhone}
                                    onValueChange={setContactPhone}
                                    variant="bordered"
                                    radius="lg"
                                    isRequired
                                    isInvalid={attempted && Boolean(errors.contactPhone)}
                                    errorMessage={attempted ? errors.contactPhone : undefined}
                                />
                            </div>
                            <Input
                                type="email"
                                label="Correo electrónico"
                                placeholder="correo@ejemplo.com"
                                value={contactEmail}
                                onValueChange={setContactEmail}
                                variant="bordered"
                                radius="lg"
                                isRequired
                                isInvalid={attempted && Boolean(errors.contactEmail)}
                                errorMessage={attempted ? errors.contactEmail : undefined}
                            />
                        </CardBody>
                    </Card>
                ) : null}

                {error ? (
                    <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger-text">
                        {error}
                    </div>
                ) : null}

                <p className="text-xs text-default-600">
                    No pagas nada por pedir cotización. Si algún músico no está disponible para esa fecha, puedes quitarlo arriba y enviar al resto.
                </p>

                <Button
                    type="submit"
                    color="primary"
                    radius="lg"
                    size="lg"
                    className="font-semibold"
                    isLoading={submitting}
                    isDisabled={tooFew || artists === null}
                >
                    Pedir cotización a {artists?.length ?? "varios"} músicos
                </Button>
            </form>
        </div>
    );
}
