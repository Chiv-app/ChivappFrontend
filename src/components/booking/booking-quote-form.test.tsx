import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import BookingQuoteForm from "./booking-quote-form";

const { quoteBooking } = vi.hoisted(() => ({ quoteBooking: vi.fn() }));
vi.mock("@/lib/bookings", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/bookings")>()),
    quoteBooking,
}));

vi.mock("@/lib/payments", () => ({
    getPlatformPaymentInstructions: vi.fn().mockResolvedValue({ platform_fee_percent: 2 }),
}));
vi.mock("@/lib/availability", () => ({ getMyAvailability: vi.fn().mockResolvedValue([]) }));

const booking = {
    id: "b1",
    status: "requested",
    event_type: "Boda",
    event_date: "2027-01-10",
    start_time: "20:00:00",
} as unknown as BookingOut;

describe("BookingQuoteForm", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        quoteBooking.mockResolvedValue({ ...booking, status: "accepted" });
    });

    it("acepta céntimos", async () => {
        render(<BookingQuoteForm booking={booking} onUpdated={vi.fn()} />);
        const input = document.getElementById("quote-price-input") as HTMLInputElement;
        await userEvent.type(input, "850.50");
        fireEvent.submit(input.closest("form") as HTMLFormElement);
        await waitFor(() => expect(quoteBooking).toHaveBeenCalled());
        expect(quoteBooking.mock.calls[0][1]).toMatchObject({ price_agreed: 850.5 });
    });

    it("explica un monto no válido junto al campo", async () => {
        render(<BookingQuoteForm booking={booking} onUpdated={vi.fn()} />);
        const input = document.getElementById("quote-price-input") as HTMLInputElement;
        await userEvent.type(input, "abc");
        fireEvent.submit(input.closest("form") as HTMLFormElement);
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(input).toHaveAttribute("aria-invalid", "true");
        expect(quoteBooking).not.toHaveBeenCalled();
    });
});
