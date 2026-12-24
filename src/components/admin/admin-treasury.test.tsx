import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminPayableMusician, AdminTodoItem } from "@/types/api";

const api = vi.hoisted(() => ({
    getAdminPayables: vi.fn(),
    getAdminRefunds: vi.fn(),
    getAdminTodo: vi.fn(),
    registerMusicianPayout: vi.fn(),
    requestMusicianPayoutAccount: vi.fn(),
    verifyAdminBookingPayment: vi.fn(),
    markAdminCancellationRefundSent: vi.fn(),
    refundAdminPayment: vi.fn(),
    sendAdminRefundTransfer: vi.fn(),
    cancelAdminBooking: vi.fn(),
    getAdminSettlementsExportUrl: () => "/export",
}));
vi.mock("@/lib/admin", () => api);
const addToast = vi.hoisted(() => vi.fn());
vi.mock("@heroui/react", async (original) => ({
    ...(await original<typeof import("@heroui/react")>()),
    addToast,
}));

import AdminCancelBookingModal from "@/components/admin/admin-cancel-booking-modal";
import AdminPayoutQueue from "@/components/admin/admin-payout-queue";
import AdminRefundQueue from "@/components/admin/admin-refund-queue";
import AdminTodoList from "@/components/admin/admin-todo-list";

const show = (id: string, amount: number, extra = {}) => ({
    booking_id: id,
    event_type: "Boda",
    event_date: "2026-12-12",
    location_city: "Lima",
    contractor_name: "Luz",
    amount,
    gross: amount,
    held_reason: null,
    held_detail: null,
    available_at: null,
    ...extra,
});

const row = (extra: Partial<AdminPayableMusician> = {}): AdminPayableMusician => ({
    musician_id: "m1",
    musician_name: "Trío Los Andes",
    musician_email: "trio@example.com",
    musician_phone: null,
    shows: [show("b1", 800), show("b2", 749.51)],
    held: [show("b3", 899.38, { held_reason: "complaint", held_detail: "Llegó tarde" })],
    gross_amount: 1549.51,
    chargeback_debt: 0,
    net_amount: 1549.51,
    destination: "Yape / Plin 987654321",
    payout_info: { payout_method: "yape_plin", payout_phone: "987654321" },
    account_requested_at: null,
    pending_request: null,
    ...extra,
});

const todoItem = (extra: Partial<AdminTodoItem>): AdminTodoItem => ({
    id: "x",
    kind: "payment_verify",
    title: "Pago por verificar",
    subtitle: "Boda · Ana",
    amount: 900,
    since: new Date(Date.now() - 2 * 3600_000).toISOString(),
    href: "/admin/bookings/b1",
    booking_id: "b1",
    payment_id: null,
    musician_id: null,
    refund_kind: null,
    has_destination: null,
    account_requested_at: null,
    ...extra,
});

beforeEach(() => {
    vi.clearAllMocks();
});

describe("Por pagar", () => {
    it("paga todos los shows de un músico con un número de operación", async () => {
        api.getAdminPayables.mockResolvedValue([row()]);
        api.registerMusicianPayout.mockResolvedValue({
            booking_ids: ["b1", "b2"],
            already_registered: false,
        });
        const onOpenComplaint = vi.fn();
        render(<AdminPayoutQueue onOpenComplaint={onOpenComplaint} />);

        expect(await screen.findByText("Yape / Plin 987654321")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Ver reclamo" }));
        expect(onOpenComplaint).toHaveBeenCalledWith("b3");

        fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));
        const save = await screen.findByRole("button", { name: "Marcar como pagado" });
        expect((save as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(screen.getByLabelText(/Número de operación/), {
            target: { value: "00451239" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Marcar como pagado" }));
        await waitFor(() =>
            expect(api.registerMusicianPayout).toHaveBeenCalledWith(
                "m1",
                expect.objectContaining({
                    booking_ids: ["b1", "b2"],
                    expected_amount: 1549.51,
                    reference: "00451239",
                }),
            ),
        );
    });

    it("sin cuenta de cobro solo permite pedirla", async () => {
        api.getAdminPayables.mockResolvedValue([row({ destination: null, held: [] })]);
        api.requestMusicianPayoutAccount.mockResolvedValue({
            requested_at: new Date().toISOString(),
            sent_now: true,
        });
        render(<AdminPayoutQueue onOpenComplaint={vi.fn()} />);
        fireEvent.click(await screen.findByRole("button", { name: "Pedir cuenta" }));
        await waitFor(() => expect(api.requestMusicianPayoutAccount).toHaveBeenCalledWith("m1"));
        expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
    });
});

describe("Por hacer", () => {
    it("verifica un pago en la misma fila", async () => {
        api.getAdminTodo.mockResolvedValue({
            total: 1,
            counts: { payment_verify: 1 },
            items: [todoItem({})],
        });
        api.verifyAdminBookingPayment.mockResolvedValue({ result: "confirmed", message: "Listo" });
        render(<AdminTodoList />);
        expect(await screen.findByText("hace 2 horas")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Verificar pago" }));
        await waitFor(() => expect(api.verifyAdminBookingPayment).toHaveBeenCalledWith("b1"));
        await waitFor(() => expect(api.getAdminTodo).toHaveBeenCalledTimes(2));
    });

    it("enlaza cada pendiente que no se resuelve en la fila", async () => {
        api.getAdminTodo.mockResolvedValue({
            total: 1,
            counts: { support_ticket: 1 },
            items: [
                todoItem({
                    kind: "support_ticket",
                    title: "Mensaje de soporte",
                    amount: null,
                    href: "/admin/support?ticket=t1",
                }),
            ],
        });
        render(<AdminTodoList />);
        const link = await screen.findByText("Responder");
        expect(link.closest("a")?.getAttribute("href")).toBe("/admin/support?ticket=t1");
    });

    it("dice que falló la carga en vez de mostrar que no hay pendientes", async () => {
        api.getAdminTodo.mockRejectedValue(new Error("sin conexión"));
        render(<AdminTodoList />);
        expect(await screen.findByText(/No se pudieron cargar los pendientes/)).toBeTruthy();
        expect(screen.queryByText(/Todo al día/)).toBeNull();
    });
});

describe("Reembolsos", () => {
    it("un reembolso por cancelación se registra con su número de operación", async () => {
        api.getAdminRefunds.mockResolvedValue([
            {
                id: "cancellation_transfer:b9",
                kind: "cancellation_transfer",
                booking_id: "b9",
                payment_id: null,
                event_type: "Boda",
                event_date: "2027-01-10",
                contractor_name: "Luz",
                contractor_email: "luz@example.com",
                contractor_phone: null,
                musician_name: "Trío",
                amount: 450,
                detail: null,
                since: new Date().toISOString(),
            },
        ]);
        api.markAdminCancellationRefundSent.mockResolvedValue({});
        render(<AdminRefundQueue />);
        fireEvent.click(await screen.findByRole("button", { name: "Registrar envío" }));
        fireEvent.change(await screen.findByLabelText(/Número de operación/), {
            target: { value: "OP-1" },
        });
        const dialog = screen.getByRole("dialog");
        const save = Array.from(dialog.querySelectorAll("button")).find(
            (b) => b.textContent === "Registrar envío",
        )!;
        fireEvent.click(save);
        await waitFor(() =>
            expect(api.markAdminCancellationRefundSent).toHaveBeenCalledWith("b9", {
                reference: "OP-1",
                notes: null,
            }),
        );
    });

    it("al cancelar dice que el administrador transfiere", () => {
        render(
            <AdminCancelBookingModal
                bookingId="b1"
                isOpen
                onOpenChange={vi.fn()}
                onCancelled={vi.fn()}
            />,
        );
        expect(screen.getByText(/tú lo transfieres/)).toBeTruthy();
        expect(screen.queryByText(/automáticamente/)).toBeNull();
    });
});
