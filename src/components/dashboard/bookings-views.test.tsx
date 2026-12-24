import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import ContractorBookingsView from "./contractor-bookings-view";
import MusicianBookingsView from "./musician-bookings-view";

const m = vi.hoisted(() => ({
    params: "",
    replace: vi.fn(),
    listBookings: vi.fn(),
    getBooking: vi.fn(),
    listOtherProfilesPending: vi.fn(),
    check: vi.fn(),
    toast: vi.fn(),
}));

vi.mock("next/navigation", () => {
    const router = { replace: m.replace, push: vi.fn() };
    return {
        useRouter: () => router,
        usePathname: () => "/x/bookings",
        useSearchParams: () => new URLSearchParams(m.params),
    };
});
vi.mock("@/lib/bookings", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/bookings")>()),
    listBookings: m.listBookings,
    getBooking: m.getBooking,
    listOtherProfilesPending: m.listOtherProfilesPending,
}));
vi.mock("@/lib/payments", () => ({ checkMercadoPagoPaymentStatus: m.check }));
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@heroui/react")>()),
    addToast: m.toast,
}));
vi.mock("@/components/booking/musician-create-booking-modal", () => ({ default: () => null }));
vi.mock("./booking-master-detail-panel", async (importOriginal) => ({
    groupBookingsByEventDate: (await importOriginal<typeof import("./booking-master-detail-panel")>())
        .groupBookingsByEventDate,
    BookingAgendaListItem: ({ booking }: { booking: BookingOut }) => <p data-testid="item">{booking.id}</p>,
    BookingDetailPreviewContent: ({
        booking,
        isPaymentInReview,
    }: {
        booking: BookingOut;
        isPaymentInReview?: boolean;
    }) => (
        <p>
            detalle {booking.id} {booking.status} {isPaymentInReview ? "pago en revisión" : ""}
        </p>
    ),
    BookingMobileSheet: () => null,
}));

const booking = (id: string, date: string, over: Partial<BookingOut> = {}) =>
    ({ id, event_date: date, start_time: "20:00:00", status: "payment_retained", ...over }) as BookingOut;

describe("listas de reservas", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.params = "";
        m.listOtherProfilesPending.mockResolvedValue([]);
        m.listBookings.mockResolvedValue([]);
    });
    afterEach(() => vi.useRealTimers());

    it("muestra lo que hay que atender primero", async () => {
        m.listBookings.mockResolvedValue([
            booking("lejana", "2099-02-01"),
            booking("cercana", "2099-01-01"),
            booking("atender", "2099-03-01", { needs_client_action: true }),
        ]);
        render(<ContractorBookingsView />);
        expect(await screen.findByRole("region", { name: "Por atender" })).toBeInTheDocument();
        expect(screen.getAllByTestId("item").map((el) => el.textContent)).toEqual(["atender", "cercana", "lejana"]);
    });

    it.each([
        ["cliente", ContractorBookingsView],
        ["músico", MusicianBookingsView],
    ])("si falla la carga no dice que no hay reservas y deja reintentar (%s)", async (_, View) => {
        m.listBookings.mockRejectedValueOnce(new Error("Tuvimos un problema"));
        render(<View />);
        expect(await screen.findByText("No se pudieron cargar tus reservas")).toBeInTheDocument();
        expect(screen.queryByText("Todas")).not.toBeInTheDocument();
        m.listBookings.mockResolvedValue([booking("b1", "2099-01-01")]);
        await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
        expect(await screen.findByTestId("item")).toHaveTextContent("b1");
    });

    it("sigue el pago pendiente hasta que se aprueba y recarga la reserva", async () => {
        m.params = "id=b1&mp_status=pending&payment_id=9";
        m.listBookings.mockResolvedValue([booking("b1", "2099-01-01", { status: "contract_pending" })]);
        m.getBooking.mockResolvedValue(booking("b1", "2099-01-01"));
        m.check.mockResolvedValue({ status: "pending", is_approved: false });
        vi.useFakeTimers({ shouldAdvanceTime: true });
        render(<ContractorBookingsView />);
        expect(await screen.findByText("Estamos verificando tu pago")).toBeInTheDocument();
        expect(await screen.findByText(/pago en revisión/)).toBeInTheDocument();
        m.check.mockResolvedValue({ status: "approved", is_approved: true });
        await act(() => vi.advanceTimersByTimeAsync(10_500));
        await waitFor(() => expect(screen.queryByText("Estamos verificando tu pago")).not.toBeInTheDocument());
        expect(await screen.findByText(/detalle b1 payment_retained/)).toBeInTheDocument();
        expect(m.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Pago confirmado" }));
    });

    it("explica el rechazo y permite reintentar", async () => {
        m.params = "id=b1&collection_status=rejected";
        m.listBookings.mockResolvedValue([booking("b1", "2099-01-01", { status: "contract_pending" })]);
        m.check.mockResolvedValue({ status: "rejected", is_approved: false });
        render(<ContractorBookingsView />);
        expect(await screen.findByText("El pago no se completó")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Intentar de nuevo" })).toBeInTheDocument();
    });

    it("al agotarse el tiempo dice que avisaremos", async () => {
        m.params = "id=b1&mp_status=in_process";
        m.listBookings.mockResolvedValue([booking("b1", "2099-01-01", { status: "contract_pending" })]);
        m.check.mockResolvedValue({ status: "pending", is_approved: false });
        vi.useFakeTimers({ shouldAdvanceTime: true });
        render(<ContractorBookingsView />);
        await screen.findByText("Estamos verificando tu pago");
        await act(() => vi.advanceTimersByTimeAsync(5 * 60_000 + 15_000));
        expect(await screen.findByText(/Te avisaremos cuando se confirme/)).toBeInTheDocument();
    });

    it("abre una reserva de otro perfil por enlace directo y avisa de sus pendientes", async () => {
        m.params = "id=otra";
        m.listBookings.mockResolvedValue([booking("mia", "2099-01-01")]);
        m.getBooking.mockResolvedValue(booking("otra", "2099-01-05"));
        m.listOtherProfilesPending.mockResolvedValue([
            { profile_id: "p2", profile_name: "Dúo Sol", pending_count: 2, booking_id: "otra" },
        ]);
        render(<MusicianBookingsView />);
        expect(await screen.findByText(/detalle otra/)).toBeInTheDocument();
        expect(screen.getAllByTestId("item").map((el) => el.textContent)).toEqual(["mia"]);
        expect(await screen.findByText(/tiene 2 reservas por atender/)).toBeInTheDocument();
        await userEvent.tab();
        expect(screen.getByRole("button", { name: "Ver con ese perfil" })).toBeInTheDocument();
    });
});
