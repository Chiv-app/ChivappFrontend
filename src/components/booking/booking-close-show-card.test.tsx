import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookingOut } from "@/types/api";
import BookingCloseShowCard from "./booking-close-show-card";

const { closeShow, reportShowProblem } = vi.hoisted(() => ({ closeShow: vi.fn(), reportShowProblem: vi.fn() }));
vi.mock("@/lib/bookings", () => ({ closeShow, reportShowProblem }));

const booking = { id: "b1", price_agreed: 800, status: "payment_retained" } as unknown as BookingOut;

function setup() {
    const onUpdated = vi.fn();
    render(
        <BookingCloseShowCard
            booking={booking}
            clientName="Rosa"
            onUpdated={onUpdated}
            onShareAchievement={vi.fn()}
            onSplitWithTeam={vi.fn()}
        />,
    );
    return { onUpdated, user: userEvent.setup() };
}

describe("BookingCloseShowCard", () => {
    beforeEach(() => vi.clearAllMocks());

    it("cierra y califica en una sola acción", async () => {
        closeShow.mockResolvedValue({ ...booking, status: "completed" });
        const { user, onUpdated } = setup();
        await user.click(screen.getByRole("radio", { name: /4 de 5/ }));
        await user.click(screen.getByRole("button", { name: "Cerrar y calificar" }));
        expect(closeShow).toHaveBeenCalledWith("b1", { rating: 4, comment: undefined });
        expect(await screen.findByText("Show cerrado")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Repartir entre integrantes" })).toBeInTheDocument();
        expect(onUpdated).toHaveBeenCalledOnce();
    });

    it("pide qué pasó y el detalle antes de enviar a revisión", async () => {
        reportShowProblem.mockResolvedValue({ ...booking, status: "completed" });
        const { user } = setup();
        await user.click(screen.getByRole("button", { name: "Tuve un problema" }));
        await user.click(screen.getByRole("button", { name: "Enviar a revisión" }));
        expect(screen.getByRole("alert")).toHaveTextContent("Elige qué pasó");
        await user.click(screen.getByRole("radio", { name: "El show no se realizó" }));
        await user.type(screen.getByLabelText("Cuéntanos"), "Nadie nos abrió la puerta");
        await user.click(screen.getByRole("button", { name: "Enviar a revisión" }));
        expect(reportShowProblem).toHaveBeenCalledWith("b1", {
            kind: "not_performed",
            details: "Nadie nos abrió la puerta",
        });
        expect(await screen.findByText("Enviado a revisión")).toBeInTheDocument();
    });

    it("deja reintentar si el servidor falla", async () => {
        closeShow.mockRejectedValue(new Error("Sin conexión"));
        const { user } = setup();
        await user.click(screen.getByRole("button", { name: "Cerrar y calificar" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
        expect(screen.getByRole("button", { name: "Cerrar y calificar" })).toBeEnabled();
    });
});
