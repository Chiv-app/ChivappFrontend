import type { AvailabilityOut } from "@/types/api";
import { formatClock } from "@/lib/event-duration";

/** 0 = Domingo … 6 = Sábado (JS Date.getDay / musician wizard). */
export const AVAILABILITY_DAY_LABELS = [
    "Domingo",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
] as const;

export function parseTimeToMinutes(value: string): number {
    const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
    return hours * 60 + minutes;
}

export function formatTimeLabel(value: string): string {
    return formatClock(value);
}

/** YYYY-MM-DD → day_of_week stored in availability. */
export function dateStringToDayOfWeek(dateStr: string): number {
    const [year, month, day] = dateStr.split("-").map(Number);
    return new Date(year, month - 1, day).getDay();
}

export function getAvailableDaySet(slots: AvailabilityOut[]): Set<number> {
    return new Set(slots.map((slot) => slot.day_of_week));
}

export function getSlotsForDate(
    slots: AvailabilityOut[],
    dateStr: string,
): AvailabilityOut[] {
    const dow = dateStringToDayOfWeek(dateStr);
    return slots.filter((slot) => slot.day_of_week === dow);
}

const DAY = 24 * 60;

/** Franja en minutos desde la medianoche de su día. «20:00–02:00» termina al día siguiente. */
function slotMinutes(start: string, end: string): [number, number] {
    const from = parseTimeToMinutes(start);
    const to = parseTimeToMinutes(end);
    return [from, to > from ? to : to + DAY];
}

/** Si alguna franja cubre esa hora, contando las que empezaron la noche anterior. */
function isWithinHours(slots: AvailabilityOut[], dateStr: string, startTime: string): boolean {
    const day = dateStringToDayOfWeek(dateStr);
    const minute = parseTimeToMinutes(startTime);
    return slots.some((slot) => {
        const [from, to] = slotMinutes(slot.start_time, slot.end_time);
        if (slot.day_of_week === day) return minute >= from && minute < to;
        return slot.day_of_week === (day + 6) % 7 && minute + DAY < to;
    });
}

/** Busca un horario que se cruce con el propuesto, también si alguno pasa de medianoche. */
export function findOverlappingSlot(
    slots: AvailabilityOut[],
    dayOfWeek: number,
    startTime: string,
    endTime: string,
    excludeId?: string,
): AvailabilityOut | undefined {
    const [from, to] = slotMinutes(startTime, endTime).map((m) => m + dayOfWeek * DAY);
    return slots.find((slot) => {
        if (slot.id === excludeId) return false;
        const [a, b] = slotMinutes(slot.start_time, slot.end_time).map((m) => m + slot.day_of_week * DAY);
        return [-7 * DAY, 0, 7 * DAY].some((shift) => from < b + shift && a + shift < to);
    });
}

export function formatAvailabilitySummary(slots: AvailabilityOut[]): string {
    if (slots.length === 0) return "Sin horarios publicados";

    const byDay = new Map<number, string[]>();
    for (const slot of slots) {
        const windows = byDay.get(slot.day_of_week) ?? [];
        windows.push(
            `${formatTimeLabel(slot.start_time)} – ${formatTimeLabel(slot.end_time)}`,
        );
        byDay.set(slot.day_of_week, windows);
    }

    return [...byDay.entries()]
        .sort(([a], [b]) => a - b)
        .map(
            ([day, windows]) =>
                `${AVAILABILITY_DAY_LABELS[day]} ${windows.join(", ")}`,
        )
        .join(" · ");
}

export function validateBookingAgainstAvailability(input: {
    eventDate: string;
    startTime: string;
    slots: AvailabilityOut[];
}): string | null {
    if (input.slots.length === 0) {
        return null;
    }
    if (!input.eventDate) return null;

    if (input.startTime && isWithinHours(input.slots, input.eventDate, input.startTime)) return null;

    const daySlots = getSlotsForDate(input.slots, input.eventDate);
    if (daySlots.length === 0) {
        const days = [...getAvailableDaySet(input.slots)]
            .sort((a, b) => a - b)
            .map((d) => AVAILABILITY_DAY_LABELS[d]);
        return `El músico no está disponible ese día. Días disponibles: ${days.join(", ")}.`;
    }

    if (!input.startTime) return null;
    const windows = daySlots
        .map((s) => `${formatTimeLabel(s.start_time)} – ${formatTimeLabel(s.end_time)}`)
        .join(", ");
    return `La hora debe estar dentro de la disponibilidad: ${windows}.`;
}
