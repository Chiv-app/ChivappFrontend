import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useConfirm } from "./use-confirm";

function Harness({ onDone }: { onDone: (accepted: boolean) => void }) {
    const { confirm, confirmDialog } = useConfirm();
    return (
        <>
            <button
                type="button"
                onClick={() =>
                    void confirm({ title: "¿Borrar?", description: "No se recupera.", confirmLabel: "Borrar" }).then(onDone)
                }
            >
                abrir
            </button>
            {confirmDialog}
        </>
    );
}

describe("useConfirm", () => {
    it("solo continúa cuando la persona acepta", async () => {
        const onDone = vi.fn();
        render(<Harness onDone={onDone} />);

        await userEvent.click(screen.getByText("abrir"));
        await userEvent.click(await screen.findByRole("button", { name: "Volver" }));
        await waitFor(() => expect(onDone).toHaveBeenLastCalledWith(false));

        await waitFor(() => expect(screen.queryByText("¿Borrar?")).not.toBeInTheDocument());
        await userEvent.click(screen.getByText("abrir"));
        await userEvent.click(await screen.findByRole("button", { name: "Borrar" }));
        await waitFor(() => expect(onDone).toHaveBeenLastCalledWith(true));
    });

    it("cerrar la pantalla cuenta como «no»", async () => {
        const onDone = vi.fn();
        const { unmount } = render(<Harness onDone={onDone} />);
        await userEvent.click(screen.getByText("abrir"));
        unmount();
        await waitFor(() => expect(onDone).toHaveBeenCalledWith(false));
    });
});
