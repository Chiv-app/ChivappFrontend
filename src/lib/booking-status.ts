import { getPeruEventDate, parseUtcDate, PERU_LOCALE, PERU_TIMEZONE } from "@/lib/date-utils";
import { CONFIRMED_BOOKING_STATUSES } from "@/lib/booking-labels";
import type { BookingOut } from "@/types/api";

export type BookingRole = "musician" | "contractor";
export type BookingBucket = "action" | "active" | "completed" | "cancelled";

export const SUPPORT_EMAIL = "soporte@chiv.app";

/** «Por atender»: lo decide el servidor; Resumen, Mis reservas y el detalle leen esto. */
export function needsAttention(booking: BookingOut, role: BookingRole): boolean {
    return Boolean(role === "musician" ? booking.needs_musician_action : booking.needs_client_action);
}

export function isShowFinished(booking: BookingOut, now = Date.now()): boolean {
    return Boolean(booking.event_ends_at) && parseUtcDate(booking.event_ends_at as string).getTime() <= now;
}

export function bookingBucket(booking: BookingOut, role: BookingRole): BookingBucket {
    if (needsAttention(booking, role)) return "action";
    if (booking.status === "completed") return "completed";
    if (booking.status === "cancelled") return "cancelled";
    return "active";
}

const SECTIONS = [
    { key: "action", label: "Por atender" },
    { key: "upcoming", label: "Próximas" },
    { key: "past", label: "Pasadas" },
    { key: "cancelled", label: "Canceladas" },
] as const;

export type BookingSectionKey = (typeof SECTIONS)[number]["key"];

function sectionKey(booking: BookingOut, role: BookingRole, now: number): BookingSectionKey {
    if (needsAttention(booking, role)) return "action";
    if (booking.status === "cancelled") return "cancelled";
    return booking.status === "completed" || isShowFinished(booking, now) ? "past" : "upcoming";
}

/** Por atender, próximas (la más cercana primero), pasadas y canceladas: el mismo orden del servidor. */
export function sortBookings(bookings: BookingOut[], role: BookingRole, now = Date.now()): BookingOut[] {
    const keyed = bookings.map((booking) => {
        const rank = SECTIONS.findIndex((section) => section.key === sectionKey(booking, role, now));
        const start = getPeruEventDate(booking.event_date, booking.start_time).getTime();
        return { booking, rank, order: rank < 2 ? start : -start };
    });
    return keyed.sort((a, b) => a.rank - b.rank || a.order - b.order).map((item) => item.booking);
}

export function groupBookingsBySection(bookings: BookingOut[], role: BookingRole, now = Date.now()) {
    return SECTIONS.map((section) => ({
        ...section,
        items: bookings.filter((booking) => sectionKey(booking, role, now) === section.key),
    })).filter((section) => section.items.length > 0);
}

/** «jueves 24 dic., 8:00 p. m.» en hora de Perú. */
export function formatDeadline(value: string): string {
    const date = parseUtcDate(value);
    const day = date.toLocaleDateString(PERU_LOCALE, {
        timeZone: PERU_TIMEZONE,
        weekday: "long",
        day: "numeric",
        month: "short",
    });
    const time = date.toLocaleTimeString(PERU_LOCALE, {
        timeZone: PERU_TIMEZONE,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
    return `${day.replace(",", "")}, ${time}`;
}

/** Texto de vigencia de la cotización, o null si no hay una pendiente. */
export function quoteValidity(booking: BookingOut): string | null {
    const pending = ["accepted", "contract_pending", "contract_signed"].includes(booking.status);
    return pending && booking.quote_expires_at ? `Válida hasta el ${formatDeadline(booking.quote_expires_at)}` : null;
}

const PARTY_FIELDS = [
    "musician_name",
    "musician_image_url",
    "musician_phone",
    "contractor_name",
    "contractor_image_url",
    "contractor_phone",
    "contractor_is_guest",
    "viewer_role",
    "member_invite_status",
] as const satisfies readonly (keyof BookingOut)[];

/** Las acciones responden sin los datos de la otra parte: se conservan los que ya estaban en pantalla. */
export function mergeBookingUpdate(previous: BookingOut, updated: BookingOut): BookingOut {
    const kept = Object.fromEntries(
        PARTY_FIELDS.filter((key) => previous[key] != null).map((key) => [key, updated[key] || previous[key]]),
    );
    return { ...updated, ...kept };
}

/** Solicitud que nunca se cotizó y cuya fecha ya pasó. */
export function isMissedRequest(booking: BookingOut): boolean {
    return booking.status === "requested" && isShowFinished(booking);
}

/** Por qué el chat todavía no se puede usar, o null si está abierto. */
export function chatClosedReason(booking: BookingOut): string | null {
    return CONFIRMED_BOOKING_STATUSES.includes(booking.status)
        ? null
        : "El chat se abre cuando la reserva está pagada y confirmada.";
}

/** Dónde está el dinero hoy, según quien mira. Null si aún no hay un pago. */
export function moneyStateSummary(
    booking: BookingOut,
    role: BookingRole,
): { label: string; toneClass: string } | null {
    const ok = "text-success-text";
    const waiting = "text-warning-text";
    switch (booking.money_state) {
        case "protected":
            return { label: "Pago protegido hasta que termine el show", toneClass: ok };
        case "claim_window":
            return {
                label:
                    role === "musician"
                        ? "Pago protegido mientras el cliente confirma"
                        : "Pago protegido hasta que confirmes o venza tu plazo",
                toneClass: ok,
            };
        case "in_review":
            return { label: "Pago retenido: el caso está en revisión", toneClass: waiting };
        case "payout_pending":
            return {
                label: role === "musician" ? "Pendiente de pago a tu cuenta" : "Pendiente de pago al artista",
                toneClass: waiting,
            };
        case "paid_to_artist":
            return { label: role === "musician" ? "Pagado a tu cuenta" : "Pagado al artista", toneClass: ok };
        case "refund_pending":
            return {
                label: role === "musician" ? "Devolución al cliente en trámite" : "Tu devolución está en trámite",
                toneClass: waiting,
            };
        case "refunded":
            return { label: role === "musician" ? "Devuelto al cliente" : "Dinero devuelto", toneClass: ok };
        default:
            return null;
    }
}
