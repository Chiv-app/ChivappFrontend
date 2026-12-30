import { activeProfileHeaders } from "@/lib/active-profile";

export const AUTH_UNAUTHORIZED_EVENT = "chivapp:unauthorized";

function getApiUrl(): string {
    if (typeof window !== "undefined") {
        return process.env.NEXT_PUBLIC_API_URL || "/api/v1";
    }
    if (process.env.API_URL_INTERNAL) {
        return process.env.API_URL_INTERNAL.replace(/\/$/, "");
    }
    if (process.env.API_PROXY_TARGET) {
        const base = process.env.API_PROXY_TARGET.replace(/\/$/, "");
        return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
    }
    if (process.env.BACKEND_URL) {
        const base = process.env.BACKEND_URL.replace(/\/$/, "");
        return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
    }
    const publicUrl = process.env.NEXT_PUBLIC_API_URL;
    if (publicUrl && (publicUrl.startsWith("http://") || publicUrl.startsWith("https://"))) {
        return publicUrl.replace(/\/$/, "");
    }
    if (process.env.NODE_ENV === "production") {
        return "https://api.chiv.app/api/v1";
    }
    return "http://localhost:8000/api/v1";
}


export class ApiError extends Error {
    constructor(
        public endpoint: string,
        public status: number,
        message?: string,
        public fieldErrors?: Record<string, string>,
        public code?: string,
    ) {
        super(message ?? `API error: ${endpoint} (${status})`);
        this.name = "ApiError";
    }
}

const VALIDATION_FIELD_LABELS: Record<string, string> = {
    price: "Precio",
    price_agreed: "Precio acordado",
    amount: "Monto",
    duration_hours: "Duración",
    location_address: "Dirección del evento",
    location_city: "Ciudad",
    location_reference: "Referencia",
    event_type: "Tipo de evento",
    event_date: "Fecha del evento",
    start_time: "Hora de inicio",
    end_time: "Hora de fin",
    fullname: "Nombre completo",
    phone: "Teléfono",
    document_number: "Documento de identidad",
    email: "Correo electrónico",
    client_email: "Correo del cliente",
    password: "Contraseña",
    otp: "Código OTP",
    code: "Código OTP",
};

function translateValidationMessage(item: {
    type?: string;
    msg?: string;
    message?: string;
    ctx?: Record<string, unknown>;
}): string | null {
    const rawMsg = item.msg ?? item.message;
    if (!rawMsg) return null;

    if (item.type === "greater_than_equal" && item.ctx?.ge !== undefined) {
        return `debe ser mayor o igual a ${item.ctx.ge}`;
    }
    if (item.type === "less_than_equal" && item.ctx?.le !== undefined) {
        return `debe ser menor o igual a ${item.ctx.le}`;
    }
    if (item.type === "greater_than" && item.ctx?.gt !== undefined) {
        return `debe ser mayor que ${item.ctx.gt}`;
    }
    if (item.type === "less_than" && item.ctx?.lt !== undefined) {
        return `debe ser menor que ${item.ctx.lt}`;
    }
    if (item.type === "string_too_long" && item.ctx?.max_length !== undefined) {
        return `debe tener como máximo ${item.ctx.max_length} caracteres`;
    }
    if (item.type === "string_too_short" && item.ctx?.min_length !== undefined) {
        return `debe tener al menos ${item.ctx.min_length} caracteres`;
    }
    if (item.type === "decimal_max_places") {
        const places = item.ctx?.decimal_places ?? 2;
        return `debe tener como máximo ${places} decimales`;
    }
    if (item.type === "int_parsing") {
        return "debe ser un número entero";
    }
    if (
        item.type === "decimal_parsing" ||
        item.type === "float_parsing"
    ) {
        return "debe ser un número válido";
    }
    if (item.type === "string_pattern_mismatch") {
        return "tiene un formato no válido";
    }
    if (item.type === "missing") {
        return "es obligatorio";
    }
    if (
        item.type === "value_error" ||
        rawMsg.startsWith("Value error, ")
    ) {
        const cleaned = rawMsg.replace(/^Value error,\s*/i, "");
        if (/email/i.test(cleaned)) {
            return "ingresa un correo electrónico válido";
        }
        return cleaned;
    }
    if (/valid email/i.test(rawMsg)) {
        return "ingresa un correo electrónico válido";
    }
    if (/Decimal input should have no more than (\d+) decimal places/i.test(rawMsg)) {
        const match = rawMsg.match(/Decimal input should have no more than (\d+) decimal places/i);
        return `debe tener como máximo ${match?.[1] ?? "2"} decimales`;
    }
    if (/Input should be a valid integer/i.test(rawMsg)) {
        return "debe ser un número entero";
    }
    if (/Input should be a valid (decimal|number)/i.test(rawMsg)) {
        return "debe ser un número válido";
    }
    if (/String should match pattern/i.test(rawMsg)) {
        return "tiene un formato no válido";
    }
    if (/Input should be greater than or equal to (\S+)/i.test(rawMsg)) {
        const match = rawMsg.match(/Input should be greater than or equal to (\S+)/i);
        return `debe ser mayor o igual a ${match?.[1] ?? ""}`.trim();
    }
    if (/Input should be less than or equal to (\S+)/i.test(rawMsg)) {
        const match = rawMsg.match(/Input should be less than or equal to (\S+)/i);
        return `debe ser menor o igual a ${match?.[1] ?? ""}`.trim();
    }
    if (/String should have at most (\d+) characters/i.test(rawMsg)) {
        const match = rawMsg.match(/String should have at most (\d+) characters/i);
        return `debe tener como máximo ${match?.[1] ?? ""} caracteres`.trim();
    }
    if (/String should have at least (\d+) characters/i.test(rawMsg)) {
        const match = rawMsg.match(/String should have at least (\d+) characters/i);
        return `debe tener al menos ${match?.[1] ?? ""} caracteres`.trim();
    }
    if (/Field required/i.test(rawMsg)) {
        return "es obligatorio";
    }
    return rawMsg;
}

export function translateValidationItem(item: {
    type?: string;
    msg?: string;
    message?: string;
    loc?: Array<string | number>;
    ctx?: Record<string, unknown>;
}): string | null {
    const msg = translateValidationMessage(item);
    if (!msg) return null;
    const rawField = item.loc
        ?.filter((part) => part !== "body" && part !== "query" && part !== "path")
        .join(".");
    const field = rawField
        ? VALIDATION_FIELD_LABELS[rawField] ?? rawField
        : "";
    return field ? `${field}: ${msg}` : msg;
}

/** Textos técnicos que ponen el servidor o la red, no escritos para personas. */
const TECHNICAL_ERROR = /^(internal server error|not found|bad gateway|service unavailable|gateway time-?out|method not allowed|not authenticated|unauthorized|forbidden|error:? \d+)\.?$/i;

export function friendlyStatusMessage(status: number): string {
    if (status === 401) return "Tu sesión terminó. Inicia sesión de nuevo.";
    if (status === 403) return "No tienes permiso para hacer esto.";
    if (status === 404) return "No encontramos lo que buscas.";
    if (status === 413) return "El archivo pesa demasiado. Prueba con uno más liviano.";
    if (status === 429) return "Hiciste muchos intentos seguidos. Espera un minuto e inténtalo de nuevo.";
    if (status >= 500) return "Tuvimos un problema de nuestro lado. Inténtalo de nuevo en un momento.";
    return "No pudimos completar la acción. Inténtalo de nuevo.";
}

async function parseErrorMessage(res: Response): Promise<string> {
    const message = await readServerMessage(res);
    const isTechnical = !message || TECHNICAL_ERROR.test(message.trim()) || /rate limit exceeded|\d+ per \d+/i.test(message);
    return isTechnical ? friendlyStatusMessage(res.status) : message;
}

async function readServerMessage(res: Response): Promise<string | null> {
    try {
        const body = await res.json();
        if (typeof body.detail === "string") return body.detail;
        if (typeof body.error === "string") return body.error;
        if (Array.isArray(body.detail)) {
            return body.detail
                .map(translateValidationItem)
                .filter(Boolean)
                .join(". ");
        }
    } catch {
        // ignore parse errors
    }
    return null;
}

function shouldBroadcastUnauthorized(endpoint: string): boolean {
    return (
        !endpoint.startsWith("/auth/login") &&
        !endpoint.startsWith("/auth/register") &&
        !endpoint.startsWith("/auth/guest-register") &&
        !endpoint.startsWith("/auth/me") &&
        !endpoint.startsWith("/booking-links/") &&
        !endpoint.startsWith("/booking-invites/")
    );
}

let pendingRefreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (pendingRefreshPromise) return pendingRefreshPromise;
    pendingRefreshPromise = (async () => {
        try {
            const res = await fetch(`${getApiUrl()}/auth/refresh`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
            });
            return res.ok;
        } catch {
            return false;
        } finally {
            pendingRefreshPromise = null;
        }
    })();
    return pendingRefreshPromise;
}

const DEFAULT_TIMEOUT_MS = 15_000;

/** Cobrar pasa por Mercado Pago, que puede tardar unos 30 s: cortar antes invita a pagar dos veces. */
export const PAYMENT_TIMEOUT_MS = 45_000;

/** La IA lee todo el chat (y sus audios) antes de responder. El proxy espera 75 s. */
export const AI_RESUME_TIMEOUT_MS = 80_000;

type ApiFetchOptions = RequestInit & { timeoutMs?: number };

export async function apiFetchWithHeaders<T>(
    endpoint: string,
    options: ApiFetchOptions = {},
    _retried = false,
): Promise<{ data: T; headers: Headers }> {
    const { timeoutMs = DEFAULT_TIMEOUT_MS, ...init } = options;
    const signal =
        options.signal ??
        (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(timeoutMs)
            : undefined);

    let res: Response;
    try {
        res = await fetch(`${getApiUrl()}${endpoint}`, {
            ...init,
            cache: options.cache ?? "no-store",
            signal,
            credentials: "include",
            headers: {
                "Content-Type": "application/json",
                ...activeProfileHeaders(),
                ...(options.headers || {}),
            },
        });
    } catch (err) {
        if (err instanceof DOMException && err.name === "TimeoutError") {
            throw new ApiError(
                endpoint,
                408,
                "La solicitud tardó demasiado. Intenta de nuevo.",
            );
        }
        throw new ApiError(
            endpoint,
            0,
            "No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.",
        );
    }

    if (
        res.status === 401 &&
        !_retried &&
        typeof window !== "undefined" &&
        (endpoint === "/auth/me" ||
            (shouldBroadcastUnauthorized(endpoint) && !endpoint.startsWith("/auth/")))
    ) {
        const refreshed = await tryRefreshSession();
        if (refreshed) {
            return apiFetchWithHeaders<T>(endpoint, options, true);
        }
    }

    if (!res.ok) {
        let fieldErrors: Record<string, string> | undefined;
        let code: string | undefined;
        try {
            const cloned = res.clone();
            const body = (await cloned.json()) as {
                field_errors?: Record<string, string>;
                code?: string;
            };
            if (body && typeof body === "object") {
                if (body.field_errors && typeof body.field_errors === "object") {
                    fieldErrors = body.field_errors;
                }
                if (typeof body.code === "string") {
                    code = body.code;
                }
            }
        } catch {
            // ignore JSON peek failures
        }
        const message = await parseErrorMessage(res);
        if (
            res.status === 401 &&
            typeof window !== "undefined" &&
            shouldBroadcastUnauthorized(endpoint)
        ) {
            window.dispatchEvent(
                new CustomEvent(AUTH_UNAUTHORIZED_EVENT, {
                    detail: { endpoint },
                }),
            );
        }
        throw new ApiError(endpoint, res.status, message, fieldErrors, code);
    }

    if (typeof window !== "undefined") {
        const method = (options.method || "GET").toUpperCase();
        if (
            method !== "GET" &&
            method !== "HEAD" &&
            !endpoint.startsWith("/notifications") &&
            (endpoint.startsWith("/bookings") ||
                endpoint.startsWith("/payments") ||
                endpoint.startsWith("/admin") ||
                endpoint.startsWith("/profiles") ||
                endpoint.startsWith("/support") ||
                endpoint.startsWith("/booking-links"))
        ) {
            window.dispatchEvent(new CustomEvent("chivapp:notifications-refresh"));
        }
    }

    if (res.status === 204) {
        return { data: undefined as T, headers: res.headers };
    }

    const data = (await res.json()) as T;
    return { data, headers: res.headers };
}

export async function apiFetch<T>(
    endpoint: string,
    options: ApiFetchOptions = {},
): Promise<T> {
    const { data } = await apiFetchWithHeaders<T>(endpoint, options);
    return data;
}
