import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import { BookingDetailPreviewContent } from "./booking-master-detail-panel";

const api = vi.hoisted(() => ({ requoteBooking: vi.fn(), closeShow: vi.fn() }));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
    usePathname: () => "/bookings",
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({ user: { id: "u1", role: "musician" }, refresh: vi.fn() }),
}));
vi.mock("@/contexts/notifications-context", () => {
    const value = { notifications: [], markReadForBooking: vi.fn() };
    return { useNotifications: () => value };
});
vi.mock("@/lib/bookings", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/bookings")>();
    const pending = () => new Promise(() => {});
    return {
        ...Object.fromEntries(Object.keys(actual).map((key) => [key, vi.fn(pending)])),
        requoteBooking: api.requoteBooking,
        closeShow: api.closeShow,
    };
});

const HOUR = 3_600_000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

const base = {
    id: "11111111-2222-3333-4444-555555555555",
    event_type: "Boda",
    event_date: "2099-01-10",
    start_time: "20:00:00",
    end_time: "22:00:00",
    event_ends_at: "2099-01-11T03:00:00Z",
    location_address: "Av. 1",
    location_city: "Lima",
    status: "payment_retained",
    price_agreed: 800,
    musician_name: "Los Andinos",
    contractor_name: "Rosa",
    payment_mode: "platform",
    money_state: "protected",
    created_at: iso(-90 * HOUR),
} as unknown as BookingOut;

const finished = {
    event_date: "2026-01-10",
    event_ends_at: iso(-2 * HOUR),
    claim_deadline_at: iso(22 * HOUR),
    money_state: "claim_window",
} as Partial<BookingOut>;

function show(role: "musician" | "contractor", over: Partial<BookingOut>, onBookingUpdated = vi.fn()) {
    render(
        <BookingDetailPreviewContent
            booking={{ ...base, ...over } as BookingOut}
            role={role}
            urgent={false}
            detailHref="/x"
            canCancel={false}
            onCancel={vi.fn()}
            onBookingUpdated={onBookingUpdated}
        />,
    );
    return onBookingUpdated;
}

describe("detalle de la reserva", () => {
    beforeEach(() => vi.clearAllMocks());

    it("antes de pagar: vigencia visible y chat deshabilitado con el porqué", () => {
        show("contractor", { status: "accepted", money_state: null, quote_expires_at: iso(20 * HOUR) });
        expect(screen.getAllByText(/Válida hasta el/).length).toBeGreaterThan(0);
        expect(screen.getByRole("button", { name: "Abrir chat de la reserva" })).toBeDisabled();
        expect(screen.getByText(/El chat se abre cuando la reserva está pagada/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Aceptar y pagar" })).toBeEnabled();
        expect(screen.queryByText(/verificada/i)).not.toBeInTheDocument();
    });

    it("cliente con el show terminado: calificar es la acción principal y ve su plazo para reclamar", () => {
        show("contractor", { ...finished, needs_client_action: true, can_claim: true });
        expect(screen.getByRole("button", { name: "Calificar y cerrar" })).toBeInTheDocument();
        expect(screen.getByText(/Puedes reclamar hasta el/)).toBeInTheDocument();
    });

    it("puede reclamar aunque el músico ya haya cerrado", () => {
        show("contractor", { ...finished, status: "completed", needs_client_action: true, can_claim: true });
        expect(screen.getByRole("button", { name: "Tuve un problema" })).toBeInTheDocument();
    });

    it("pasado el plazo explica y da el contacto de soporte", () => {
        show("contractor", {
            ...finished,
            status: "completed",
            event_ends_at: iso(-30 * HOUR),
            claim_deadline_at: iso(-6 * HOUR),
            can_claim: false,
            money_state: "payout_pending",
        });
        expect(screen.getByText(/El plazo para reclamar terminó/)).toBeInTheDocument();
        expect(screen.getAllByRole("link", { name: "soporte@chiv.app" })[0]).toHaveAttribute(
            "href",
            "mailto:soporte@chiv.app",
        );
        expect(screen.getByText("Pendiente de pago al artista")).toBeInTheDocument();
    });

    it("músico con el show terminado: una sola acción para cerrar", () => {
        show("musician", { ...finished, needs_musician_action: true });
        expect(screen.getByRole("button", { name: "Cerrar y calificar" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Iniciar/ })).not.toBeInTheDocument();
    });

    it("ofrece volver a cotizar cuando la cotización venció", async () => {
        const reopened = { ...base, status: "requested" } as BookingOut;
        api.requoteBooking.mockResolvedValue(reopened);
        const onUpdated = show("contractor", { status: "cancelled", money_state: null, can_requote: true });
        await userEvent.click(screen.getByRole("button", { name: "Volver a cotizar" }));
        expect(api.requoteBooking).toHaveBeenCalledWith(base.id);
        expect(onUpdated).toHaveBeenCalledWith(reopened);
    });
});

describe("Reprogramar", () => {
    const proposal = {
        status: "change_pending",
        pending_event_date: "2099-02-20",
        pending_start_time: "19:00:00",
        change_requested_by: "contractor",
        change_requested_at: iso(-HOUR),
        change_expires_at: iso(47 * HOUR),
    } as Partial<BookingOut>;

    it.each(["musician", "contractor"] as const)("ofrece el botón a %s cuando se puede", (role) => {
        show(role, { can_reschedule: true });
        expect(screen.getByRole("button", { name: "Reprogramar" })).toBeInTheDocument();
    });

    it("no lo ofrece cuando el servidor dice que no", () => {
        show("contractor", { can_reschedule: false });
        expect(screen.queryByRole("button", { name: "Reprogramar" })).not.toBeInTheDocument();
    });

    it("una propuesta de fecha usa su tarjeta y no la revisión de lugar y detalles", () => {
        show("musician", proposal);
        expect(screen.getByRole("button", { name: "Aceptar nueva fecha" })).toBeInTheDocument();
        expect(screen.queryByText("Revisar cambio propuesto")).not.toBeInTheDocument();
    });
});
