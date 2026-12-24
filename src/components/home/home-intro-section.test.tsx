import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getMusicians = vi.hoisted(() => vi.fn());
vi.mock("@/lib/musicians", () => ({ getMusicians }));

import HomeIntroSection from "./home-intro-section";

describe("HomeIntroSection", () => {
    beforeEach(() => {
        getMusicians.mockReset();
        vi.stubGlobal(
            "IntersectionObserver",
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            },
        );
    });
    afterEach(() => vi.unstubAllGlobals());

    it("si falla la conexión no dice que no hay músicos y deja reintentar", async () => {
        getMusicians.mockRejectedValue(new Error("sin red"));
        render(<HomeIntroSection musicians={[]} />);
        expect(await screen.findByText("No pudimos cargar los músicos", {}, { timeout: 4000 })).toBeInTheDocument();
        expect(screen.queryByText("Aún no hay músicos publicados")).not.toBeInTheDocument();

        getMusicians.mockResolvedValue([]);
        await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
        expect(await screen.findByText("Aún no hay músicos publicados")).toBeInTheDocument();
    });
});
