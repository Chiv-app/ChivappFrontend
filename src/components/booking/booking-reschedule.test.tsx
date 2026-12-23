import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import BookingDateHistory from "./booking-date-history";
import BookingDateProposalCard from "./booking-date-proposal-card";
import BookingRescheduleModal from "./booking-reschedule-modal";

const api = vi.hoisted(() => ({
    checkBookingReschedule: vi.fn(),
    proposeBookingReschedule: vi.fn(),
    decideBookingChange: vi.fn(),
    cancelBookingChange: vi.fn(),
    getBooking: vi.fn(),
}));
vi.mock("@/lib/bookings", () => api);

const booking = {
    id: "b1",
    event_date: "2099-01-10",
    start_time: "20:00:00",
    end_time: "22:30:00",
    status: "payment_retained",
    can_reschedule: true,
    date_changes: [],
} as unknown as BookingOut;

const proposal = {
    ...booking,
    status: "change_pending",
    pending_event_date: "2099-02-20",
    pending_start_time: "19:00:00",
    pending_end_time: "21:30:00",
    pending_change_notes: "Cambió el local",
    change_requested_by: "contractor",
    change_requested_at: "2098-12-01T10:00:00.123456",
    change_expires_at: "2098-12-03T10:00:00Z",
} as BookingOut;

beforeEach(() => {
    for (const fn of Object.values(api)) fn.mockReset();
    api.checkBookingReschedule.mockResolvedValue({ available: true, reason: null, google_busy: false });
    api.getBooking.mockResolvedValue(booking);
});

describe("Proponer otra fecha", () => {
    function open(role: "musician" | "contractor" = "contractor") {
        const onUpdated = vi.fn();
        render(<BookingRescheduleModal booking={booking} role={role} isOpen onOpenChange={vi.fn()} onUpdated={onUpdated} />);
        return onUpdated;
    }

    async function setTime(value: string) {
        const input = screen.getByLabelText(/Hora de inicio/);
        await userEvent.clear(input);
        await userEvent.type(input, value);
    }

    it("conserva la duración, revisa la agenda y envía una sola vez", async () => {
        api.proposeBookingReschedule.mockResolvedValue(proposal);
        const onUpdated = open();
        const send = screen.getByRole("button", { name: "Enviar propuesta" });
        expect(send).toBeDisabled();
        expect(screen.getByText(/fecha original: .*10 ene/)).toBeInTheDocument();

        await setTime("18:00");
        expect(await screen.findByText("El artista tiene libre esa fecha.")).toBeInTheDocument();
        await userEvent.dblClick(send);
        await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(proposal));
        expect(api.proposeBookingReschedule).toHaveBeenCalledTimes(1);
        expect(api.proposeBookingReschedule).toHaveBeenCalledWith("b1", {
            event_date: "2099-01-10",
            start_time: "18:00",
            end_time: "20:30",
            notes: null,
        });
    });

    it("no deja enviar una fecha ocupada y dice por qué", async () => {
        api.checkBookingReschedule.mockResolvedValue({
            available: false,
            reason: "El músico ya tiene una reserva activa en ese horario.",
            google_busy: false,
        });
        open("musician");
        await setTime("18:00");
        expect(await screen.findByText(/ya tiene una reserva activa/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Enviar propuesta" })).toBeDisabled();
    });
});

describe("Responder la propuesta", () => {
    it("quien la recibe ve antes, después, plazo y fecha original, y acepta con confirmación", async () => {
        const onUpdated = vi.fn();
        api.decideBookingChange.mockResolvedValue(booking);
        render(<BookingDateProposalCard booking={proposal} role="musician" onUpdated={onUpdated} />);
        expect(screen.getByText("El cliente propone otra fecha")).toBeInTheDocument();
        expect(screen.getByText(/Responde hasta el/)).toBeInTheDocument();
        expect(screen.getByText("Cambió el local")).toBeInTheDocument();
        expect(screen.getByText(/fecha original: .*10 ene/)).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Aceptar nueva fecha" }));
        const dialog = await screen.findByRole("dialog");
        expect(dialog).toHaveTextContent(/se cuentan con la fecha original/);
        expect(api.decideBookingChange).not.toHaveBeenCalled();
        await userEvent.click(screen.getAllByRole("button", { name: "Aceptar nueva fecha" }).at(-1)!);
        await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(booking));
        expect(api.decideBookingChange).toHaveBeenCalledWith("b1", {
            accept: true,
            change_requested_at: "2098-12-01T10:00:00.123456",
        });
    });

    it("quien la envió solo puede retirarla; si ya la respondieron, se actualiza", async () => {
        const onUpdated = vi.fn();
        api.cancelBookingChange.mockRejectedValue(new Error("Esta propuesta ya fue aceptada"));
        render(<BookingDateProposalCard booking={proposal} role="contractor" onUpdated={onUpdated} />);
        expect(screen.queryByRole("button", { name: "Aceptar nueva fecha" })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Retirar propuesta" }));
        await screen.findByRole("dialog");
        await userEvent.click(screen.getAllByRole("button", { name: "Retirar propuesta" }).at(-1)!);
        await waitFor(() => expect(onUpdated).toHaveBeenCalledWith(booking));
    });

    it("avisa si la fecha se ocupó después de la propuesta", async () => {
        api.checkBookingReschedule.mockResolvedValue({ available: false, reason: "Ya no está libre.", google_busy: false });
        render(<BookingDateProposalCard booking={proposal} role="musician" onUpdated={vi.fn()} />);
        expect(await screen.findByText("Ya no está libre.")).toBeInTheDocument();
    });
});

it("el historial muestra la fecha original y cada cambio", () => {
    const { rerender, container } = render(<BookingDateHistory booking={booking} role="contractor" />);
    expect(container).toBeEmptyDOMElement();
    rerender(
        <BookingDateHistory
            role="contractor"
            booking={{
                ...booking,
                event_date: "2099-02-20",
                original_event_date: "2099-01-10",
                date_changes: [
                    {
                        requested_by: "musician",
                        requested_at: "2098-12-01T10:00:00+00:00",
                        decided_at: "2098-12-02T10:00:00+00:00",
                        outcome: "accepted",
                        notes: null,
                        from_date: "2099-01-10",
                        from_start: "20:00:00",
                        from_end: null,
                        to_date: "2099-02-20",
                        to_start: "20:00:00",
                        to_end: null,
                    },
                ],
            }}
        />,
    );
    expect(screen.getByText(/Fecha original: .*10 ene/)).toBeInTheDocument();
    expect(screen.getByText(/Aceptado/)).toBeInTheDocument();
    expect(screen.getByText(/Lo propuso: el artista/)).toBeInTheDocument();
});
