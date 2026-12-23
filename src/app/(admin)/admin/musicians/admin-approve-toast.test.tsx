import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import AdminMusiciansPage from "./page";

const {
    approveMusicianProfileMock,
    getAdminMusiciansMock,
    addToastMock,
} = vi.hoisted(() => ({
    approveMusicianProfileMock: vi.fn(),
    getAdminMusiciansMock: vi.fn(),
    addToastMock: vi.fn(),
}));

vi.mock("@/lib/admin", () => ({
    approveMusicianProfile: (...args: unknown[]) =>
        approveMusicianProfileMock(...args),
    getAdminMusicians: (...args: unknown[]) => getAdminMusiciansMock(...args),
    getMusicianAdminDetail: vi.fn(),
    moderateMusicianProfile: vi.fn(),
    rejectMusicianProfile: vi.fn(),
}));

vi.mock("@heroui/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@heroui/react")>();
    return { ...actual, addToast: addToastMock };
});

describe("AdminMusiciansPage (FE6-02)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getAdminMusiciansMock.mockResolvedValue([
            {
                id: "m-incomplete",
                stage_name: "Mariachi Sol",
                user_fullname: "Juan Pérez",
                user_email: "juan@example.com",
                status: "published",
                identity_status: "pending",
                bio: "",
            },
        ]);
    });

    it("shows a danger toast with missing fields when approveMusicianProfile rejects with 400", async () => {
        approveMusicianProfileMock.mockRejectedValueOnce(
            new ApiError(
                "/admin/musicians/m-incomplete/approve",
                400,
                "Este perfil no tiene un documento para revisar.",
            ),
        );

        const user = userEvent.setup();
        render(<AdminMusiciansPage />);

        const approveBtn = await screen.findByRole("button", { name: /^Verificar identidad$/i });
        await user.click(approveBtn);

        const confirmBtn = await screen.findByRole("button", {
            name: /^Verificar$/i,
        });
        await user.click(confirmBtn);

        await waitFor(() => {
            expect(approveMusicianProfileMock).toHaveBeenCalledWith("m-incomplete");
            expect(addToastMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: "No se pudo verificar",
                    description:
                        "Este perfil no tiene un documento para revisar.",
                    color: "danger",
                }),
            );
        });
    });
});
