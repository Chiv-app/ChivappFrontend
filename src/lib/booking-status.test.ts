import { describe, expect, it } from "vitest";
import {
    bookingBucket,
    chatClosedReason,
    formatDeadline,
    groupBookingsBySection,
    moneyStateSummary,
    quoteValidity,
    sortBookings,
} from "./booking-status";
import type { BookingOut } from "@/types/api";

const NOW = Date.parse("2026-12-23T17:00:00Z"); // 12:00 en Lima

function booking(id: string, date: string, over: Partial<BookingOut> = {}): BookingOut {
    return {
        id,
        event_date: date,
        start_time: "20:00:00",
        event_ends_at: `${date}T22:00:00-05:00`,
        status: "payment_retained",
        ...over,
    } as BookingOut;
}

describe("sortBookings", () => {
    const list = [
        booking("cancelada", "2026-12-30", { status: "cancelled" }),
        booking("pasada-vieja", "2026-10-01", { status: "completed" }),
        booking("lejana", "2027-02-01"),
        booking("pasada", "2026-12-01", { status: "completed" }),
        booking("cercana", "2026-12-24"),
        booking("atender", "2027-03-01", { needs_client_action: true }),
        booking("sin-cerrar", "2026-12-20"),
    ];

    it("pone por atender, próximas, pasadas y canceladas", () => {
        expect(sortBookings(list, "contractor", NOW).map((b) => b.id)).toEqual([
            "atender",
            "cercana",
            "lejana",
            "sin-cerrar",
            "pasada",
            "pasada-vieja",
            "cancelada",
        ]);
    });

    it("agrupa en las mismas secciones y omite las vacías", () => {
        const sections = groupBookingsBySection(sortBookings(list, "musician", NOW), "musician", NOW);
        expect(sections.map((s) => s.label)).toEqual(["Próximas", "Pasadas", "Canceladas"]);
    });
});

describe("estado que ve cada parte", () => {
    it("usa el cálculo del servidor para «Por atender», también en una reserva cerrada", () => {
        const closed = booking("a", "2026-12-22", { status: "completed", needs_client_action: true });
        expect(bookingBucket(closed, "contractor")).toBe("action");
        expect(bookingBucket(closed, "musician")).toBe("completed");
    });

    it("dice la verdad del dinero según quien mira", () => {
        const at = (money_state: BookingOut["money_state"]) => booking("a", "2026-12-22", { money_state });
        expect(moneyStateSummary(at("in_review"), "contractor")?.label).toMatch(/en revisión/);
        expect(moneyStateSummary(at("payout_pending"), "contractor")?.label).toBe("Pendiente de pago al artista");
        expect(moneyStateSummary(at("paid_to_artist"), "contractor")?.label).toBe("Pagado al artista");
        expect(moneyStateSummary(at("paid_to_artist"), "musician")?.label).toBe("Pagado a tu cuenta");
        expect(moneyStateSummary(at(null), "contractor")).toBeNull();
    });

    it("muestra la vigencia solo mientras la cotización espera respuesta", () => {
        const expires = { quote_expires_at: "2026-12-25T01:00:00Z" };
        const text = quoteValidity(booking("a", "2026-12-30", { status: "accepted", ...expires }));
        expect(text).toMatch(/^Válida hasta el jueves 24 dic/);
        expect(text).toMatch(/8:00/);
        expect(quoteValidity(booking("a", "2026-12-30", expires))).toBeNull();
        expect(formatDeadline("2026-12-25T01:00:00Z")).toMatch(/jueves 24/);
    });

    it("explica por qué el chat está cerrado antes de pagar", () => {
        expect(chatClosedReason(booking("a", "2026-12-30", { status: "accepted" }))).toMatch(/pagada/);
        expect(chatClosedReason(booking("a", "2026-12-30"))).toBeNull();
    });
});
