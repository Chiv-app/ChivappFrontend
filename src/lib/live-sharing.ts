import { ApiError } from "@/lib/api";
import {
    stopLiveLocation,
    stopLiveLocationBeacon,
    updateLiveLocation,
    watchDevicePosition,
} from "@/lib/booking-location";
import type { LiveLocationSessionOut } from "@/types/api";

/**
 * Ubicación que se está compartiendo ahora. Vive fuera de las pantallas: cerrar el mapa o ir a otra sección no
 * la corta, y el aviso fijo permite detenerla desde cualquier parte. Se corta al cerrar la pestaña o la sesión.
 */
type Sharing = { bookingId: string; stopWatch: () => void };

const SEND_EVERY_MS = 10_000;
/** El servidor da por terminado lo que lleva 90 s sin noticias; un teléfono quieto no emite posiciones nuevas. */
const KEEP_ALIVE_MS = 30_000;

/** Sin acceso, sin sesión o con el show cerrado, el servidor ya no comparte nada. */
function hasEndedOnServer(error: unknown): boolean {
    return error instanceof ApiError && [400, 401, 403, 404, 409].includes(error.status);
}

let active: Sharing | null = null;
const listeners = new Set<() => void>();
const sessionListeners = new Set<(session: LiveLocationSessionOut) => void>();

function emit() {
    listeners.forEach((listener) => listener());
}

function handlePageHide() {
    if (!active) return;
    stopLiveLocationBeacon(active.bookingId);
    endSharing();
}

/** Deja de leer el GPS sin avisar al servidor (ya lo sabe o la sesión terminó). */
export function endSharing(bookingId?: string) {
    if (!active || (bookingId && active.bookingId !== bookingId)) return;
    active.stopWatch();
    active = null;
    window.removeEventListener("pagehide", handlePageHide);
    emit();
}

export function startSharing(bookingId: string) {
    if (active?.bookingId === bookingId) return;
    if (active) {
        // Solo se comparte en un show a la vez.
        stopLiveLocationBeacon(active.bookingId);
        endSharing();
    }
    let lastSentAt = 0;
    let lastCoords: Parameters<typeof updateLiveLocation>[1] | null = null;
    const send = (coords: Parameters<typeof updateLiveLocation>[1]) => {
        lastSentAt = Date.now();
        updateLiveLocation(bookingId, coords)
            .then((session) => {
                if (!session.me.sharing) endSharing(bookingId);
                sessionListeners.forEach((listener) => listener(session));
            })
            .catch((error) => {
                // Un corte de red se reintenta con la siguiente posición.
                if (hasEndedOnServer(error)) endSharing(bookingId);
            });
    };
    const stopDeviceWatch = watchDevicePosition(
        (coords) => {
            lastCoords = coords;
            if (Date.now() - lastSentAt >= SEND_EVERY_MS) send(coords);
        },
        () => undefined,
    );
    const keepAlive = window.setInterval(() => {
        if (lastCoords && Date.now() - lastSentAt >= SEND_EVERY_MS) send(lastCoords);
    }, KEEP_ALIVE_MS);
    const stopWatch = () => {
        window.clearInterval(keepAlive);
        stopDeviceWatch();
    };
    active = { bookingId, stopWatch };
    window.addEventListener("pagehide", handlePageHide);
    emit();
}

export async function stopSharing(): Promise<void> {
    if (!active) return;
    const { bookingId } = active;
    let session: LiveLocationSessionOut;
    try {
        session = await stopLiveLocation(bookingId);
    } catch (error) {
        if (!hasEndedOnServer(error)) throw error;
        endSharing(bookingId);
        return;
    }
    endSharing(bookingId);
    sessionListeners.forEach((listener) => listener(session));
}

export function getSharingBookingId(): string | null {
    return active?.bookingId ?? null;
}

export function subscribeSharing(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Cambios de la sesión hechos fuera del mapa (posición enviada, detenida desde el aviso fijo). */
export function subscribeSharingSession(listener: (session: LiveLocationSessionOut) => void): () => void {
    sessionListeners.add(listener);
    return () => sessionListeners.delete(listener);
}
