import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import BookingContractorActions from "./booking-contractor-actions";

const api = vi.hoisted(() => ({
    acceptQuote: vi.fn(),
    confirmDirectBooking: vi.fn(),
    getBooking: vi.fn(),
    rejectQuote: vi.fn(),
    getBookingContract: vi.fn(),
    prepared: vi.fn(),
}));

vi.mock("@/lib/bookings", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/bookings")>()),
    acceptQuote: api.acceptQuote,
    confirmDirectBooking: api.confirmDirectBooking,
    getBooking: api.getBooking,
    rejectQuote: api.rejectQuote,
}));
vi.mock("@/lib/contracts", () => ({
    getBookingContract: api.getBookingContract,
    getBookingContractPdfBlob: vi.fn(),
}));
vi.mock("@/hooks/use-cancellation-policy", async () => {
    const { DEFAULT_CANCELLATION_POLICY } = await import("@/lib/cancellation-policy");
    return { useCancellationPolicy: () => DEFAULT_CANCELLATION_POLICY };
});
vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { phone: "912345678", has_password: false }, refresh: vi.fn() }),
}));
// El cobro real se prueba en booking-mercadopago-modal.test: aquí importa qué se le entrega.
vi.mock("./booking-mercadopago-modal", () => ({
    default: (props: {
        prepare: () => Promise<unknown>;
        payLabel: string;
        initialPhone?: string;
        onSuccess: () => void;
    }) => (
        <button
            type="button"
            onClick={async () => {
                try {
                    const ready = await props.prepare();
                    api.prepared(ready);
                    if (ready) props.onSuccess();
                } catch (error) {
                    api.prepared(error);
                }
            }}
        >
            {props.payLabel} {props.initialPhone}
        </button>
    ),
}));

const booking = {
    id: "b1",
    status: "accepted",
    musician_name: "Los Andinos",
    event_type: "Boda",
    event_date: "2027-01-10",
    start_time: "20:00:00",
    price_agreed: 1000,
    platform_app_fee_amount: 50,
    platform_fee_amount: 50,
    quote_expires_at: "2026-12-25T01:00:00Z",
} as unknown as BookingOut;

describe("Aceptar cotización y pagar", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        api.getBookingContract.mockResolvedValue({ id: "c1", body_sha256: "abc", contractor_signed: false });
        api.acceptQuote.mockResolvedValue({ ...booking, status: "contract_pending" });
        api.getBooking.mockResolvedValue({ ...booking, status: "payment_retained" });
    });

    it("muestra precio, plazo y acuerdo, y no avanza sin la casilla", async () => {
        const user = userEvent.setup();
        render(<BookingContractorActions booking={booking} onUpdated={vi.fn()} />);
        expect(screen.getByText("Los Andinos te cotizó")).toBeInTheDocument();
        expect(screen.getByText(/Válida hasta el jueves 24/)).toBeInTheDocument();
        expect(screen.getByText("Ver acuerdo y cancelación")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Editar solicitud" })).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /Aceptar y pagar/ }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Marca la casilla");
        expect(api.acceptQuote).not.toHaveBeenCalled();
    });

    it("acepta con la huella del acuerdo leído y luego ofrece lo opcional", async () => {
        const user = userEvent.setup();
        const onUpdated = vi.fn();
        render(<BookingContractorActions booking={booking} onUpdated={onUpdated} onDone={vi.fn()} />);
        await user.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
        await user.click(screen.getByRole("button", { name: /Aceptar y pagar 912345678/ }));
        expect(await screen.findByText("Reserva confirmada")).toBeInTheDocument();
        expect(api.acceptQuote).toHaveBeenCalledWith("b1", { contract_body_sha256: "abc" });
        expect(api.prepared).toHaveBeenCalledWith(expect.objectContaining({ contractBodySha256: "abc" }));
        expect(screen.getByRole("button", { name: /Elegir canciones/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Crear una contraseña/ })).toBeInTheDocument();
        expect(onUpdated).toHaveBeenLastCalledWith(expect.objectContaining({ status: "payment_retained" }));
    });

    it("deja editar o rechazar aunque el acuerdo ya esté aceptado", () => {
        render(<BookingContractorActions booking={{ ...booking, status: "contract_signed" }} onUpdated={vi.fn()} />);
        expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Editar solicitud" })).toBeInTheDocument();
    });

    it("si el acuerdo no carga lo dice y permite reintentar", async () => {
        const user = userEvent.setup();
        api.getBookingContract.mockRejectedValue(new Error("sin red"));
        render(<BookingContractorActions booking={booking} onUpdated={vi.fn()} />);
        await user.click(screen.getByText("Ver acuerdo y cancelación"));
        expect(await screen.findByText(/No pudimos cargar el acuerdo/)).toBeInTheDocument();
        const calls = api.getBookingContract.mock.calls.length;
        await user.click(screen.getByRole("button", { name: "Reintentar" }));
        await waitFor(() => expect(api.getBookingContract.mock.calls.length).toBeGreaterThan(calls));
    });

    it("no cobra si el acuerdo cambió después de leerlo", async () => {
        const user = userEvent.setup();
        render(<BookingContractorActions booking={booking} onUpdated={vi.fn()} />);
        await waitFor(() => expect(api.getBookingContract).toHaveBeenCalledTimes(1));
        api.getBookingContract.mockResolvedValue({ id: "c1", body_sha256: "otro", contractor_signed: false });
        await user.click(screen.getByRole("checkbox", { name: /He leído y acepto/ }));
        await user.click(screen.getByRole("button", { name: /Aceptar y pagar/ }));
        await waitFor(() => expect(api.prepared).toHaveBeenCalled());
        expect(api.prepared.mock.calls[0][0]).toBeInstanceOf(Error);
        expect(screen.queryByText("Reserva confirmada")).not.toBeInTheDocument();
    });
});
