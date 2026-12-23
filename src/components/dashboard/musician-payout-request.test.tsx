import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
    MusicianPayoutHistory,
    PayoutConfirmModal,
} from "@/components/dashboard/musician-payout-request";
import {
    isDirectDebtItem,
    resolveDebtDisplayAmount,
} from "@/components/dashboard/musician-earnings-view";
import type { MusicianDebtItem, PayoutRequestOut } from "@/types/api";

const payout = (extra: Partial<PayoutRequestOut>): PayoutRequestOut => ({
    id: "p1",
    musician_id: "m1",
    amount: 300,
    status: "processed",
    created_at: "2026-12-01T10:00:00Z",
    ...extra,
});

describe("retiros del músico", () => {
    it("muestra monto y destino antes de confirmar", () => {
        const onConfirm = vi.fn();
        render(
            <PayoutConfirmModal
                isOpen
                amount={750}
                destination="Yape / Plin 999888777"
                isLoading={false}
                onClose={vi.fn()}
                onConfirm={onConfirm}
            />,
        );
        expect(screen.getByText("Yape / Plin 999888777")).toBeTruthy();
        expect(screen.getByText(/750\.00/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Pedir retiro" }));
        expect(onConfirm).toHaveBeenCalledOnce();
    });

    it("deja a la vista el último retiro con su motivo y pliega el resto", () => {
        render(
            <MusicianPayoutHistory
                items={[
                    payout({ id: "a", status: "rejected", rejection_reason: "La cuenta no existe" }),
                    payout({ id: "b", payout_reference: "OP-9" }),
                ]}
            />,
        );
        expect(screen.getByText("Rechazado")).toBeTruthy();
        expect(screen.getByText(/La cuenta no existe/)).toBeTruthy();
        expect(screen.queryByText("Operación OP-9")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /Ver los 2/ }));
        expect(screen.getByText("Operación OP-9")).toBeTruthy();
    });

    it("una cancelación con reembolso total en revisión no es cobro directo ni suma", () => {
        const item = {
            booking_id: "b1",
            price_agreed: 1000,
            retained_total: 0,
            released_total: 0,
            admin_musician_amount: null,
            complaint_status: null,
            debt_state: "refund_review",
            refund_in_review: 1000,
        } as MusicianDebtItem;
        expect(isDirectDebtItem(item)).toBe(false);
        expect(resolveDebtDisplayAmount(item)).toBe(0);
    });
});
