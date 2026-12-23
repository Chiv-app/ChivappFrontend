import { formatClock } from "@/lib/event-duration";
import { formatPeruDate } from "@/lib/date-utils";
import type { BookingDateChangeOut, BookingOut } from "@/types/api";

type Role = "musician" | "contractor";

export function formatShortDate(date: string): string {
    return formatPeruDate(date, {
        timeZone: "America/Lima",
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/** «6:00 p. m. a 8:00 p. m.» */
export function formatTimeRange(start: string, end?: string | null): string {
    return end ? `${formatClock(start)} a ${formatClock(end)}` : formatClock(start);
}

export function hasOpenDateProposal(booking: BookingOut): boolean {
    return booking.status === "change_pending" && Boolean(booking.pending_event_date);
}

/** La fecha de la primera contratación: con ella se cuentan los días del reembolso. */
export function refundReferenceDate(booking: BookingOut): string {
    return booking.original_event_date || booking.event_date;
}

export function refundReferenceNote(booking: BookingOut, role: Role): string {
    const who = role === "contractor" ? "cancelas" : "el cliente cancela";
    return `El pago se mantiene igual: no se cobra ni se devuelve nada. Si después ${who}, los días de anticipación para el reembolso se cuentan con la fecha original: ${formatShortDate(refundReferenceDate(booking))}. Pasada esa fecha ya no hay reembolso.`;
}

export function proposerLabel(requestedBy: string | null | undefined, role: Role): string {
    if (requestedBy === role) return "Tú";
    return requestedBy === "musician" ? "El artista" : "El cliente";
}

const OUTCOME_LABEL: Record<BookingDateChangeOut["outcome"], string> = {
    accepted: "Aceptado",
    rejected: "Rechazado",
    withdrawn: "Retirado",
    expired: "Venció sin respuesta",
    cancelled: "Se canceló la reserva",
};

export function outcomeLabel(outcome: BookingDateChangeOut["outcome"]): string {
    return OUTCOME_LABEL[outcome] ?? outcome;
}
