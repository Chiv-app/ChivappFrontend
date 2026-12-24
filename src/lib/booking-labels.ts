import type { BookingStatus } from "@/types/api";
import { formatClock } from "@/lib/event-duration";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
    requested: "Solicitud enviada",
    accepted: "Tienes una cotización para revisar",
    contract_pending: "Listo para pagar",
    contract_signed: "Listo para pagar",
    payment_retained: "Reserva confirmada",
    change_pending: "Cambio por confirmar",
    in_progress: "Evento en curso",
    payment_released: "Pagado al músico",
    completed: "Evento finalizado",
    cancelled: "Cancelada",
};

export const MUSICIAN_BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
    requested: "Nueva solicitud",
    accepted: "Cotización enviada",
    contract_pending: "Esperando el pago del cliente",
    contract_signed: "Esperando el pago del cliente",
    payment_retained: "Reserva confirmada",
    change_pending: "Cambio por confirmar",
    in_progress: "Show en curso",
    payment_released: "Cobro pagado",
    completed: "Evento finalizado",
    cancelled: "Cancelada",
};

export function getBookingStatusLabel(
    status: BookingStatus,
    role?: "contractor" | "musician" | "admin",
): string {
    if (role === "musician" && MUSICIAN_BOOKING_STATUS_LABELS[status]) {
        return MUSICIAN_BOOKING_STATUS_LABELS[status];
    }
    return BOOKING_STATUS_LABELS[status] || status;
}

export const BOOKING_STATUS_HINTS: Record<BookingStatus, string> = {
    requested: "Espera la cotización del músico. Si tarda, puedes pedir cotización a otros músicos.",
    accepted: "El músico envió su cotización: revisa el precio, acepta el acuerdo y paga para confirmar tu fecha.",
    contract_pending: "Aceptaste la cotización. Falta el pago para confirmar tu fecha.",
    contract_signed: "Ya aceptaste el acuerdo. Falta el pago para confirmar tu fecha.",
    payment_retained:
        "Tu fecha está confirmada. Chatea con el músico y mira por dónde viene el día del evento.",
    change_pending:
        "Hay una solicitud de cambio de datos del evento pendiente de respuesta.",
    in_progress:
        "El show está en marcha. Cuando termine, cuéntanos cómo te fue.",
    payment_released: "El pago ya fue entregado al músico.",
    completed: "El show terminó y la reserva está cerrada.",
    cancelled: "Esta reserva fue cancelada.",
};

export const MUSICIAN_BOOKING_STATUS_HINTS: Record<BookingStatus, string> = {
    requested: "Envía tu cotización o descarta la solicitud.",
    accepted: "Esperando respuesta del cliente a tu cotización.",
    contract_pending: "El cliente aceptó tu cotización. Falta que pague para confirmar la fecha.",
    contract_signed: "El cliente ya aceptó el acuerdo. Falta que pague para confirmar la fecha.",
    payment_retained:
        "Reserva confirmada: recibes el 100 % de tu tarifa. Coordina los detalles por el chat.",
    change_pending:
        "Revisa y acepta o rechaza el cambio propuesto en el evento.",
    in_progress:
        "El show está en marcha. Cuando termine, ciérralo y califica al cliente.",
    payment_released: "El pago del evento fue enviado a tu cuenta configurada.",
    completed: "El show terminó. Recibes el 100 % de tu tarifa.",
    cancelled: "Esta reserva fue cancelada.",
};

export function getBookingStatusHint(
    status: BookingStatus,
    role?: "contractor" | "musician" | "admin",
): string {
    if (role === "musician" && MUSICIAN_BOOKING_STATUS_HINTS[status]) {
        return MUSICIAN_BOOKING_STATUS_HINTS[status]!;
    }
    return BOOKING_STATUS_HINTS[status] || "";
}

export const BOOKING_STATUS_COLORS: Record<
    BookingStatus,
    "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
    requested: "warning",
    accepted: "primary",
    contract_pending: "secondary",
    contract_signed: "secondary",
    payment_retained: "success",
    change_pending: "warning",
    in_progress: "primary",
    payment_released: "success",
    completed: "success",
    cancelled: "danger",
};

/** Visual groups for cards/headers — clearer than per-status chip color alone. */
export type BookingStatusTone =
    | "progress"
    | "action"
    | "confirmed"
    | "done"
    | "cancelled";

export function getBookingStatusTone(status: BookingStatus): BookingStatusTone {
    switch (status) {
        case "cancelled":
            return "cancelled";
        case "completed":
        case "payment_released":
            return "done";
        case "payment_retained":
            return "confirmed";
        case "change_pending":
            return "action";
        default:
            return "progress";
    }
}

export const BOOKING_STATUS_TONE_CARD: Record<BookingStatusTone, string> = {
    progress: "border-primary/25 bg-primary/5",
    action: "border-warning/40 bg-warning/5",
    confirmed: "border-success/30 bg-success/5",
    done: "border-success/40 bg-success/10",
    cancelled: "border-danger/40 bg-danger/5",
};

export const BOOKING_STATUS_TONE_ACCENT_BAR: Record<BookingStatusTone, string> = {
    progress: "bg-primary",
    action: "bg-warning",
    confirmed: "bg-success",
    done: "bg-success",
    cancelled: "bg-danger",
};

export const BOOKING_STATUS_TONE_ICON: Record<BookingStatusTone, string> = {
    progress: "text-primary",
    action: "text-warning",
    confirmed: "text-success",
    done: "text-success",
    cancelled: "text-danger",
};

export const BOOKING_STATUS_TONE_ICON_BOX: Record<BookingStatusTone, string> = {
    progress: "bg-primary/10 text-primary-text",
    action: "bg-warning/15 text-warning-text",
    confirmed: "bg-success/10 text-success-text",
    done: "bg-success/15 text-success-text",
    cancelled: "bg-danger/10 text-danger-text",
};

export function getBookingStatusChipVariant(
    status: BookingStatus,
): "flat" | "solid" {
    const tone = getBookingStatusTone(status);
    return tone === "done" || tone === "cancelled" ? "solid" : "flat";
}

export const CONFIRMED_BOOKING_STATUSES: BookingStatus[] = [
    "payment_retained",
    "change_pending",
    "in_progress",
    "payment_released",
    "completed",
];

export function isConfirmedBookingStatus(status: BookingStatus): boolean {
    return CONFIRMED_BOOKING_STATUSES.includes(status);
}

/** Estados en los que un participante puede cancelar (espejo de CANCELLABLE_STATUSES del backend). */
export const CANCELLABLE_BOOKING_STATUSES: BookingStatus[] = [
    "requested",
    "accepted",
    "contract_pending",
    "contract_signed",
    "payment_retained",
    "change_pending",
];

export function isCancellableBookingStatus(status: BookingStatus): boolean {
    return CANCELLABLE_BOOKING_STATUSES.includes(status);
}

export const CANCELLATION_REFUND_STATUS_LABELS: Record<string, string> = {
    pending_approval: "Reembolso en revisión",
    processing: "En proceso",
    completed: "Reembolsado a tu medio de pago",
    failed: "Pendiente: lo está revisando el equipo de Chivapp",
    rejected: "Sin reembolso",
};

/** Convierte montos Decimal serializados (string o number) a number. */
export function toAmount(value: number | string | null | undefined): number {
    if (value == null) return 0;
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

export function formatBookingDate(date: string): string {
    return new Date(`${date}T12:00:00-05:00`).toLocaleDateString("es-PE", {
        timeZone: "America/Lima",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

export function formatBookingTime(time: string): string {
    return formatClock(time);
}

export function formatCurrency(amount: number | string | null | undefined): string {
    return `S/ ${toAmount(amount).toLocaleString("es-PE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

/** Precio de referencia de un perfil («Desde S/ 1,200»): sin céntimos cuando son cero. */
export function formatRate(amount: number | string | null | undefined): string {
    const value = toAmount(amount);
    return `S/ ${value.toLocaleString("es-PE", {
        minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
        maximumFractionDigits: 2,
    })}`;
}

export function formatQuotedAt(date: string | null): string | null {
    if (!date) return null;
    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(date) ? date : `${date}Z`;
    return new Date(normalized).toLocaleString("es-PE", {
        timeZone: "America/Lima",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
}

export function getEventDateTime(eventDate: string, startTime: string): Date {
    return new Date(`${eventDate}T${startTime.slice(0, 8)}-05:00`);
}

export function isEventUpcoming(eventDate: string, startTime: string): boolean {
    return getEventDateTime(eventDate, startTime).getTime() > Date.now();
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
    initiated: "Iniciado",
    retained: "Pago protegido",
    released: "Pagado al músico",
    failed: "Fallido",
    refunded: "Reembolsado",
    rejected: "Rechazado",
};

export const PAYMENT_TYPE_LABELS: Record<string, string> = {
    full: "Pago total",
    // Legacy: pagos antiguos registrados como "advance" equivalen al pago total.
    advance: "Pago total",
    refund: "Reembolso",
};

export const CANONICAL_EVENT_TYPES = [
    "Cumpleaños",
    "Boda",
    "Serenata",
    "Quinceañero",
    "Aniversario",
    "Evento corporativo",
    "Bautizo / Comunión",
    "Fiesta infantil",
    "Inauguración",
    "Restaurante / Bar",
    "Otro",
] as const;

export function getEventTypeOptions(currentValue?: string | null): string[] {
    const trimmed = (currentValue ?? "").trim();
    if (!trimmed) return [...CANONICAL_EVENT_TYPES];
    const exists = CANONICAL_EVENT_TYPES.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase(),
    );
    return exists ? [...CANONICAL_EVENT_TYPES] : [trimmed, ...CANONICAL_EVENT_TYPES];
}

