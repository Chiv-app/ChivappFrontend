import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RegisterOnboarding from "./register-onboarding";

const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockRegister = vi.fn();
const mockOpenLogin = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        replace: mockReplace,
        refresh: mockRefresh,
    }),
    useSearchParams: () => mockSearchParams,
}));

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: null,
        isLoading: false,
        register: mockRegister,
    }),
}));

vi.mock("@/contexts/auth-modal-context", () => ({
    useAuthModal: () => ({
        openLogin: mockOpenLogin,
    }),
}));

vi.mock("@/components/musician/musician-express-onboarding", () => ({
    default: () => <div data-testid="musician-express-step">Musician Express Step 3</div>,
}));

vi.mock("@/components/contractor/contractor-express-onboarding", () => ({
    default: () => <div data-testid="contractor-express-step">Contractor Express Step 3</div>,
}));

vi.mock("framer-motion", async () => {
    const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
    return {
        ...actual,
        useReducedMotion: () => true,
    };
});

describe("RegisterOnboarding", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockSearchParams = new URLSearchParams();
        window.sessionStorage.clear();
    });

    it("starts on Step 1 (role selection) and transitions to Step 2 without asking fullname/phone", async () => {
        const user = userEvent.setup();
        render(<RegisterOnboarding />);

        expect(screen.getByRole("heading", { name: "¿Cómo usarás Chivapp?" })).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: /Busco músicos para mi evento/i }));

        expect(screen.getByRole("heading", { name: "Crea tu cuenta" })).toBeInTheDocument();
        expect(screen.queryByLabelText(/Nombre completo/i)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/Número de celular/i)).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Cambiar rol/i })).toBeInTheDocument();
    });

    it("jumps straight to Step 2 when ?role=musician is provided and transitions inline to Step 3 after signup", async () => {
        mockSearchParams = new URLSearchParams("role=musician");
        mockRegister.mockResolvedValueOnce({
            id: "u1",
            email: "musico@chiv.app",
            role: "musician",
            is_verified: false,
            is_ensemble_member: false,
        });

        const user = userEvent.setup();
        render(<RegisterOnboarding />);

        expect(screen.getByRole("heading", { name: "Crea tu cuenta" })).toBeInTheDocument();
        expect(screen.getByText("Músico / Agrupación")).toBeInTheDocument();

        await user.type(screen.getByLabelText(/Correo electrónico/i), "musico@chiv.app");
        await user.type(screen.getByLabelText(/^Contraseña/i), "Chivapp2026!");
        await user.type(screen.getByLabelText(/Confirmar contraseña/i), "Chivapp2026!");
        await user.click(screen.getByRole("checkbox"));
        await user.click(screen.getByRole("button", { name: /Crear cuenta y continuar/i }));

        await waitFor(() => {
            expect(mockRegister).toHaveBeenCalledWith({
                email: "musico@chiv.app",
                password: "Chivapp2026!",
                role: "musician",
                accepted_terms: true,
            });
        });

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/register?step=profile&role=musician",
                { scroll: false },
            );
        });
    });

    it("asks for the emailed code when the address already has guest bookings", async () => {
        const { ApiError } = await import("@/lib/api");
        mockSearchParams = new URLSearchParams("role=contractor&email=ana@example.com");
        mockRegister
            .mockRejectedValueOnce(
                new ApiError("/auth/register", 409, "Escribe el código que te enviamos", undefined, "email_code_required"),
            )
            .mockResolvedValueOnce({ role: "contractor", is_verified: false, is_ensemble_member: false });
        const user = userEvent.setup();
        render(<RegisterOnboarding />);

        await user.type(screen.getByPlaceholderText("Mínimo 8 caracteres"), "Chivapp2026!");
        await user.type(screen.getByPlaceholderText("Repite tu contraseña"), "Chivapp2026!");
        await user.click(screen.getByRole("checkbox"));
        await user.click(screen.getByRole("button", { name: /crear cuenta y continuar/i }));

        await user.type(await screen.findByPlaceholderText("6 dígitos"), "123456");
        await user.click(screen.getByRole("button", { name: /crear cuenta y continuar/i }));
        await waitFor(() =>
            expect(mockRegister).toHaveBeenLastCalledWith(
                expect.objectContaining({ email: "ana@example.com", otp: "123456" }),
            ),
        );
    });
});
