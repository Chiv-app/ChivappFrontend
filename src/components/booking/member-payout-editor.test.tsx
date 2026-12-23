import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MemberPayoutEditor, { type PayoutLine } from "./member-payout-editor";

const { upsert, undo } = vi.hoisted(() => ({ upsert: vi.fn(), undo: vi.fn() }));
vi.mock("@/lib/ensemble-members", () => ({ upsertBookingMemberPayouts: upsert, undoBookingMemberPayoutPaid: undo }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<typeof import("@heroui/react")>()), addToast: vi.fn() }));

const line = (memberId: string, name: string, extra: Partial<PayoutLine> = {}): PayoutLine => ({
    memberId,
    name,
    payoutId: null,
    amount: 0,
    status: null,
    ...extra,
});

beforeEach(() => vi.clearAllMocks());

describe("reparto entre integrantes", () => {
    it("empieza con los montos vacíos y no guarda sin montos", async () => {
        const user = userEvent.setup();
        render(<MemberPayoutEditor bookingId="b" price={300} lines={[line("a", "Ana"), line("l", "Luis")]} onSaved={vi.fn()} />);
        expect((screen.getByLabelText("Monto para Ana") as HTMLInputElement).value).toBe("");
        await user.click(screen.getByRole("button", { name: "Confirmar montos" }));
        expect(screen.getByRole("alert").textContent).toContain("al menos un monto");
        expect(upsert).not.toHaveBeenCalled();
    });

    it("confirma y marca pagados solo a quienes tienen monto y casilla", async () => {
        upsert.mockResolvedValue([]);
        const onSaved = vi.fn();
        const user = userEvent.setup();
        render(<MemberPayoutEditor bookingId="b" price={300} lines={[line("a", "Ana"), line("l", "Luis"), line("r", "Rosa")]} onSaved={onSaved} />);
        await user.type(screen.getByLabelText("Monto para Ana"), "80.10");
        await user.type(screen.getByLabelText("Monto para Luis"), "100");
        await user.click(screen.getByRole("checkbox", { name: "Pagado: Luis" }));
        await user.click(screen.getByRole("button", { name: "Confirmar y marcar 1 pagado" }));
        await waitFor(() => expect(onSaved).toHaveBeenCalled());
        expect(upsert).toHaveBeenCalledWith(
            "b",
            [
                { ensemble_member_id: "a", amount: 80.1 },
                { ensemble_member_id: "l", amount: 100 },
            ],
            true,
            ["a"],
        );
    });

    it("divide sin perder céntimos y avisa si se pasa del precio", async () => {
        const user = userEvent.setup();
        render(<MemberPayoutEditor bookingId="b" price={100} lines={[line("a", "Ana"), line("l", "Luis"), line("r", "Rosa")]} onSaved={vi.fn()} />);
        await user.click(screen.getByRole("button", { name: "Dividir en partes iguales" }));
        const values = ["Ana", "Luis", "Rosa"].map((n) => (screen.getByLabelText(`Monto para ${n}`) as HTMLInputElement).value);
        expect(values).toEqual(["33.34", "33.33", "33.33"]);
        await user.type(screen.getByLabelText("Monto para Ana"), "9");
        expect((screen.getByLabelText("Monto para Ana") as HTMLInputElement).value).toBe("33.349");
        await user.clear(screen.getByLabelText("Monto para Ana"));
        await user.type(screen.getByLabelText("Monto para Ana"), "50");
        expect(screen.getByText("Te pasaste del precio del evento por")).toBeTruthy();
    });

    it("permite corregir un pago marcado por error", async () => {
        undo.mockResolvedValue({});
        const user = userEvent.setup();
        render(<MemberPayoutEditor bookingId="b" price={100} lines={[line("a", "Ana", { payoutId: "p", amount: 60, status: "paid" })]} onSaved={vi.fn()} />);
        await user.click(screen.getByRole("button", { name: "Corregir el pago de Ana" }));
        expect(undo).toHaveBeenCalledWith("b", "p");
    });
});
