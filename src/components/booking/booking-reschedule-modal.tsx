"use client";

import { useEffect, useRef, useState } from "react";
import {
    Button,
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
import EventDurationField from "@/components/booking/event-duration-field";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { checkBookingReschedule, proposeBookingReschedule } from "@/lib/bookings";
import { formatShortDate, formatTimeRange, refundReferenceNote } from "@/lib/booking-reschedule";
import { todayPeruIso } from "@/lib/date-utils";
import { addHoursToTime, hoursBetween } from "@/lib/event-duration";
import type { BookingOut } from "@/types/api";

type Role = "musician" | "contractor";
type Check = { key: string; available: boolean; reason: string | null; googleBusy: boolean; outsideHours?: boolean };

type Props = {
    booking: BookingOut;
    role: Role;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    onUpdated: (booking: BookingOut) => void;
};

/** Propone otra fecha u hora. La fecha actual sigue vigente hasta que la otra parte acepte. */
export default function BookingRescheduleModal({ booking, role, isOpen, onOpenChange, onUpdated }: Props) {
    return (
        <Modal
            closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="lg"
            scrollBehavior="inside"
            placement="center"
        >
            <ModalContent>
                {(onClose) => (
                    <RescheduleForm booking={booking} role={role} onClose={onClose} onUpdated={onUpdated} />
                )}
            </ModalContent>
        </Modal>
    );
}

function RescheduleForm({
    booking,
    role,
    onClose,
    onUpdated,
}: Pick<Props, "booking" | "role" | "onUpdated"> & { onClose: () => void }) {
    const currentStart = booking.start_time.slice(0, 5);
    const currentEnd = booking.end_time?.slice(0, 5) ?? "";
    const [date, setDate] = useState(booking.event_date);
    const [startTime, setStartTime] = useState(currentStart);
    const [endTime, setEndTime] = useState(currentEnd);
    // Se recuerda aparte: al borrar la hora para escribir otra, el campo pasa un momento por vacío.
    const [hours, setHours] = useState(() => hoursBetween(currentStart, currentEnd));
    const [notes, setNotes] = useState("");
    const [check, setCheck] = useState<Check | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isSending, setIsSending] = useState(false);
    const sendingRef = useRef(false);
    const otherParty = role === "musician" ? "el cliente" : "el músico";

    const isSame = date === booking.event_date && startTime === currentStart && endTime === currentEnd;
    const isComplete = Boolean(date && startTime);
    const key = `${date}|${startTime}|${endTime}`;
    const current = check?.key === key ? check : null;
    const isChecking = isComplete && !isSame && !current;

    useEffect(() => {
        if (!isComplete || isSame) return;
        let active = true;
        const timer = setTimeout(() => {
            checkBookingReschedule(booking.id, { event_date: date, start_time: startTime, end_time: endTime || null })
                .then((result) => {
                    if (!active) return;
                    setCheck({
                        key,
                        available: result.available,
                        reason: result.reason,
                        googleBusy: result.google_busy,
                        outsideHours: result.outside_hours,
                    });
                })
                .catch((cause) => {
                    if (!active) return;
                    setCheck({
                        key,
                        available: false,
                        reason: cause instanceof Error ? cause.message : "No pudimos revisar esa fecha.",
                        googleBusy: false,
                    });
                });
        }, 400);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [booking.id, date, startTime, endTime, isComplete, isSame, key]);

    function changeStart(value: string) {
        // La duración se conserva al mover la hora de inicio.
        setStartTime(value);
        if (value && hours != null) setEndTime(addHoursToTime(value, hours));
    }

    function changeEnd(value: string) {
        setEndTime(value);
        setHours(hoursBetween(startTime, value) ?? hours);
    }

    async function handleSend() {
        if (sendingRef.current || !current?.available) return;
        sendingRef.current = true;
        setIsSending(true);
        setError(null);
        try {
            const updated = await proposeBookingReschedule(booking.id, {
                event_date: date,
                start_time: startTime,
                end_time: endTime || null,
                notes: notes.trim() || null,
            });
            onUpdated(updated);
            addToast({
                title: "Propuesta enviada",
                description: `Le avisamos a ${otherParty}. Mientras responde, sigue vigente la fecha actual.`,
                color: "success",
            });
            onClose();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "No se pudo enviar. Inténtalo de nuevo.");
            sendingRef.current = false;
        } finally {
            setIsSending(false);
        }
    }

    return (
        <>
            <ModalHeader className="flex flex-col gap-0.5 pr-12">
                <span>Reprogramar</span>
                <span className="text-sm font-normal text-default-600">
                    Fecha actual: {formatShortDate(booking.event_date)},{" "}
                    {formatTimeRange(booking.start_time, booking.end_time)}
                </span>
            </ModalHeader>
            <ModalBody className="gap-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                        type="date"
                        label="Nueva fecha"
                        labelPlacement="outside"
                        variant="bordered"
                        radius="lg"
                        min={todayPeruIso()}
                        value={date}
                        onValueChange={setDate}
                        isRequired
                    />
                    <Input
                        type="time"
                        label="Hora de inicio"
                        labelPlacement="outside"
                        variant="bordered"
                        radius="lg"
                        value={startTime}
                        onValueChange={changeStart}
                        isRequired
                    />
                </div>
                <EventDurationField startTime={startTime} endTime={endTime} onChange={changeEnd} />

                <div role="status" aria-live="polite" className="text-sm">
                    {!isComplete ? (
                        <p className="text-default-600">Elige la fecha y la hora.</p>
                    ) : isSame ? (
                        <p className="text-default-600">Cambia la fecha, la hora o la duración para ver si está libre.</p>
                    ) : isChecking ? (
                        <p className="text-default-600">Revisando la agenda…</p>
                    ) : current?.available ? (
                        <p className="flex items-start gap-2 font-semibold text-success-text">
                            <Icon icon="material-symbols:check-circle-outline" width={20} className="shrink-0" aria-hidden="true" />
                            {role === "musician" ? "Tienes libre esa fecha." : "El músico tiene libre esa fecha."}
                        </p>
                    ) : (
                        <p className="flex items-start gap-2 font-semibold text-danger-text">
                            <Icon icon="material-symbols:event-busy" width={20} className="shrink-0" aria-hidden="true" />
                            {current?.reason ?? "Esa fecha no está disponible."}
                        </p>
                    )}
                    {current?.available && current.outsideHours ? (
                        <p role="status" className="text-sm text-warning-text">
                            Está fuera de tu horario publicado. Puedes proponerla igual.
                        </p>
                    ) : null}
                    {current?.available && current.googleBusy ? (
                        <p className="mt-1 text-warning-text">
                            Ojo: en tu Google Calendar tienes algo a esa hora.
                        </p>
                    ) : null}
                </div>

                <Textarea
                    label="Motivo (opcional)"
                    labelPlacement="outside"
                    variant="bordered"
                    radius="lg"
                    placeholder="Cuéntale por qué necesitas el cambio"
                    value={notes}
                    onValueChange={setNotes}
                    minRows={2}
                    maxLength={500}
                />

                <p className="rounded-2xl border border-warning/35 bg-warning/10 p-3 text-sm text-foreground">
                    {refundReferenceNote(booking, role)}
                </p>
                {error ? (
                    <p role="alert" className="text-sm font-semibold text-danger-text">
                        {error}
                    </p>
                ) : null}
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row">
                <Button variant="flat" radius="full" className="min-h-11" onPress={onClose} isDisabled={isSending}>
                    Volver
                </Button>
                <Button
                    color="primary"
                    radius="full"
                    className="min-h-11 font-bold"
                    isLoading={isSending}
                    isDisabled={!current?.available}
                    onPress={() => void handleSend()}
                >
                    Enviar propuesta
                </Button>
            </ModalFooter>
        </>
    );
}
