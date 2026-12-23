const TIME = /^(\d{1,2}):(\d{2})/;

function toMinutes(time: string): number | null {
    const match = TIME.exec(time.trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** «20:00» + 2 h = «22:00». Pasada la medianoche sigue desde las 00:00. */
export function addHoursToTime(startTime: string, hours: number): string {
    const start = toMinutes(startTime);
    if (start == null) return "";
    const total = (start + Math.round(hours * 60)) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Horas entre el inicio y el fin; si el fin es menor, termina al día siguiente. */
export function hoursBetween(startTime: string, endTime: string): number | null {
    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    if (start == null || end == null || start === end) return null;
    return ((end - start + 24 * 60) % (24 * 60)) / 60;
}

/** «20:00» → «8:00 p. m.» */
export function formatClock(time: string): string {
    const minutes = toMinutes(time);
    if (minutes == null) return "";
    const hour = Math.floor(minutes / 60);
    return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "a. m." : "p. m."}`;
}
