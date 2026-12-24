"use client";

import { useEffect, useRef, useState } from "react";
import { Button, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { cancelBookingChange, checkBookingReschedule, decideBookingChange, getBooking } from "@/lib/bookings";
import {
    formatShortDate,
    formatTimeRange,
    hasOpenDateProposal,
    proposerLabel,
    refundReferenceNote,
} from "@/lib/booking-reschedule";
import { formatDeadline } from "@/lib/booking-status";
import type { BookingOut } from "@/types/api";

type Role = "musician" | "contractor";
type Action = "accept" | "reject" | "withdraw";

type Props = {
    booking: BookingOut;
    role: Role;
    onUpdated: (booking: BookingOut) => void;
};

/** Propuesta de fecha abierta: antes y después, quién la pidió, hasta cuándo, y qué puedo hacer. */
export default function BookingDateProposalCard({ booking, role, onUpdated }: Props) {
    const [action, setAction] = useState<Action | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [warning, setWarning] = useState<string | null>(null);
    const savingRef = useRef(false);
    const isOpen = hasOpenDateProposal(booking);
    const isMine = booking.change_requested_by === role;
    const date = booking.pending_event_date ?? "";
    const start = booking.pending_start_time ?? "";
    const end = booking.pending_end_time ?? null;

    // La agenda pudo ocuparse después de la propuesta: se avisa antes de aceptar.
    useEffect(() => {
        if (!isOpen || isMine) return;
        let active = true;
        checkBookingReschedule(booking.id, { event_date: date, start_time: start.slice(0, 5), end_time: end?.slice(0, 5) ?? null })
            .then((result) => {
                if (!active) return;
                setWarning(
                    !result.available
                        ? result.reason
                        : result.google_busy
                          ? "Ojo: en tu Google Calendar tienes algo a esa hora."
                          : result.outside_hours
                            ? "Ojo: está fuera de tu horario publicado."
                            : null,
                );
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [booking.id, booking.change_requested_at, isOpen, isMine, date, start, end]);

    if (!isOpen) return null;

    const before = `${formatShortDate(booking.event_date)}, ${formatTimeRange(booking.start_time, booking.end_time)}`;
    const after = `${formatShortDate(date)}, ${formatTimeRange(start, end)}`;
    const note = refundReferenceNote(booking, role);
    const other = role === "musician" ? "al cliente" : "al músico";

    const dialogs: Record<Action, { title: string; description: string; confirm: string; color: "primary" | "danger"; done: string }> = {
        accept: {
            title: "¿Aceptar la nueva fecha?",
            description: `Nueva fecha: ${after} ${note}`,
            confirm: "Aceptar nueva fecha",
            color: "primary",
            done: "Nueva fecha confirmada",
        },
        reject: {
            title: "¿Rechazar la nueva fecha?",
            description: `El show sigue para el ${before} Le avisaremos ${other}.`,
            confirm: "Rechazar",
            color: "danger",
            done: "Propuesta rechazada",
        },
        withdraw: {
            title: "¿Retirar tu propuesta?",
            description: `El show sigue para el ${before} Le avisaremos ${other}.`,
            confirm: "Retirar propuesta",
            color: "danger",
            done: "Propuesta retirada",
        },
    };
    const dialog = dialogs[action ?? "accept"];

    async function handleConfirm() {
        if (!action || savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        try {
            const updated =
                action === "withdraw"
                    ? await cancelBookingChange(booking.id)
                    : await decideBookingChange(booking.id, {
                          accept: action === "accept",
                          change_requested_at: booking.change_requested_at,
                      });
            addToast({ title: dialog.done, color: "success" });
            setAction(null);
            onUpdated(updated);
        } catch (error) {
            addToast({
                title: "No se pudo completar",
                description: error instanceof Error ? error.message : "Inténtalo de nuevo.",
                color: "danger",
            });
            setAction(null);
            // La otra parte pudo responder, retirar o cancelar: se muestra lo que quedó.
            getBooking(booking.id).then(onUpdated, () => {});
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    }

    return (
        <section
            aria-label="Propuesta de nueva fecha"
            className="flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning/10 p-4"
        >
            <div>
                <h3 className="text-base font-bold text-foreground">
                    {isMine ? "Propusiste otra fecha" : `${proposerLabel(booking.change_requested_by, role)} propone otra fecha`}
                </h3>
                {booking.change_expires_at ? (
                    <p className="text-sm text-default-700">
                        {isMine ? "Puede responder" : "Responde"} hasta el {formatDeadline(booking.change_expires_at)} Si no hay
                        respuesta, sigue la fecha actual.
                    </p>
                ) : null}
            </div>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-default-200 bg-content1 p-3">
                    <dt className="text-xs font-semibold text-default-600">Antes</dt>
                    <dd className="text-sm font-semibold text-foreground">
                        {formatShortDate(booking.event_date)}
                        <span className="block font-normal text-default-700">
                            {formatTimeRange(booking.start_time, booking.end_time)}
                        </span>
                    </dd>
                </div>
                <div className="rounded-xl border border-primary/35 bg-content1 p-3">
                    <dt className="text-xs font-semibold text-primary-text">Después</dt>
                    <dd className="text-sm font-bold text-foreground">
                        {formatShortDate(date)}
                        <span className="block font-normal text-default-700">{formatTimeRange(start, end)}</span>
                    </dd>
                </div>
            </dl>
            {booking.pending_change_notes ? (
                <p className="text-sm text-default-700">
                    <span className="font-semibold text-foreground">Motivo: </span>
                    {booking.pending_change_notes}
                </p>
            ) : null}
            {warning && !isMine ? (
                <p role="status" className="flex items-start gap-2 text-sm font-semibold text-danger-text">
                    <Icon icon="material-symbols:event-busy" width={20} className="shrink-0" aria-hidden="true" />
                    {warning}
                </p>
            ) : null}
            <p className="text-sm text-default-700">{note}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                {isMine ? (
                    <Button variant="bordered" radius="full" className="min-h-11 font-semibold" onPress={() => setAction("withdraw")}>
                        Retirar propuesta
                    </Button>
                ) : (
                    <>
                        <Button
                            variant="bordered"
                            radius="full"
                            className="order-2 min-h-11 font-semibold sm:order-1"
                            onPress={() => setAction("reject")}
                        >
                            Rechazar
                        </Button>
                        <Button
                            color="primary"
                            radius="full"
                            className="order-1 min-h-11 font-bold sm:order-2"
                            onPress={() => setAction("accept")}
                        >
                            Aceptar nueva fecha
                        </Button>
                    </>
                )}
            </div>
            <ConfirmDialog
                isOpen={action !== null}
                onClose={() => setAction(null)}
                onConfirm={handleConfirm}
                title={dialog.title}
                description={dialog.description}
                confirmLabel={dialog.confirm}
                color={dialog.color}
                isLoading={isSaving}
            />
        </section>
    );
}
