import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BookingRequestForm from "./booking-request-form";
import { createBooking } from "@/lib/bookings";
import {
    ONBOARDING_REDIRECT_STORAGE_KEY,
    ONBOARDING_ROLE_STORAGE_KEY,
} from "@/components/auth/register-onboarding";

// Fecha siempre futura: el formulario no acepta fechas pasadas (`min` = hoy).
const EVENT_DATE = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
})();

const mockPush = vi.fn();
const { mockApiFetch } = vi.hoisted(() => ({ mockApiFetch: vi.fn() }));
const mockRefresh = vi.fn();
const mockLogout = vi.fn();

let mockUser: {
    id: string;
    email: string;
    fullname: string;
    role: "contractor" | "musician" | "admin";
    is_verified: boolean;
} | null = null;

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mockPush }),
    usePathname: () => "/mariachi-america-ayacucho",
}));

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: mockUser,
        login: vi.fn(),
        loginWithOtp: vi.fn(),
        logout: mockLogout,
        refresh: mockRefresh,
    }),
}));

vi.mock("@/lib/availability", () => ({
    getMusicianAvailability: vi.fn().mockResolvedValue(
        [0, 1, 2, 3, 4, 5, 6].map((day) => ({
            id: `slot-${day}`,
            day_of_week: day,
            start_time: "00:00:00",
            end_time: "23:59:00",
            is_available: true,
        })),
    ),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/api")>()),
    apiFetch: mockApiFetch,
}));

vi.mock("@/lib/bookings", () => ({
    createBooking: vi.fn().mockResolvedValue({ id: "booking-123" }),
}));

vi.mock("@heroui/react", async () => {
    const actual = await vi.importActual<typeof import("@heroui/react")>(
        "@heroui/react",
    );
    return {
        ...actual,
        addToast: vi.fn(),
    };
});

describe("BookingRequestForm", () => {
    const musician = {
        id: "musician-1",
        name: "Mariachi América Ayacucho",
    };

    beforeEach(() => {
        mockUser = null;
        mockPush.mockReset();
        window.sessionStorage.clear();
    });

    it("renders Google and Facebook OAuth buttons with current-page redirect and persists draft + contractor role", async () => {
        const user = userEvent.setup();
        render(<BookingRequestForm musician={musician} />);

        const dateInput = await screen.findByLabelText(/Fecha del evento/i);
        const timeInput = screen.getByLabelText(/Hora de inicio/i);
        const cityInput = screen.getByLabelText(/Distrito o ciudad/i);

        // Verify Row 1 grid uses items-start (no justify-center misalignment)
        const row1Grid = dateInput.closest(".grid");
        expect(row1Grid?.className).toContain("items-start");

        fireEvent.change(dateInput, { target: { value: EVENT_DATE } });
        fireEvent.change(timeInput, { target: { value: "12:20" } });
        fireEvent.change(cityInput, { target: { value: "Miraflores, Lima" } });

        // Select event type
        const selectTrigger = screen.getByRole("button", { name: /Tipo de evento/i });
        await user.click(selectTrigger);
        const serenataOption = await screen.findByRole("option", { name: "Serenata" });
        await user.click(serenataOption);

        const continueBtn = screen.getByRole("button", { name: /Continuar/i });
        await user.click(continueBtn);

        const googleEl = await screen.findByText(/Usar Google/i);
        const facebookEl = screen.getByText(/Usar Facebook/i);
        const googleLink = googleEl.closest("a");
        const facebookLink = facebookEl.closest("a");

        const expectedRedirect = encodeURIComponent("/mariachi-america-ayacucho?reservar=1");
        expect(googleLink?.getAttribute("href")).toContain(
            `/auth/oauth/google/start?intent=login&redirect=${expectedRedirect}`,
        );
        expect(facebookLink?.getAttribute("href")).toContain(
            `/auth/oauth/facebook/start?intent=login&redirect=${expectedRedirect}`,
        );

        // Clicking Facebook persists draft and marks contractor auto-return
        fireEvent.click(facebookLink!);

        expect(window.sessionStorage.getItem(ONBOARDING_ROLE_STORAGE_KEY)).toBe("contractor");
        expect(window.sessionStorage.getItem(ONBOARDING_REDIRECT_STORAGE_KEY)).toBe(
            "/mariachi-america-ayacucho?reservar=1",
        );
        expect(window.sessionStorage.getItem("chivapp:oauth_skip_onboarding")).toBe("1");

        const savedDraft = JSON.parse(
            window.sessionStorage.getItem("chivapp:pending_booking_request:musician-1") || "{}",
        );
        expect(savedDraft.eventDate).toBe(EVENT_DATE);
        expect(savedDraft.startTime).toBe("12:20");
        expect(savedDraft.eventType).toBe("Serenata");
        expect(savedDraft.locationCity).toBe("Miraflores, Lima");
    });

    it("restores saved draft when contractor returns from OAuth ready to submit", async () => {
        window.sessionStorage.setItem(
            "chivapp:pending_booking_request:musician-1",
            JSON.stringify({
                eventDate: EVENT_DATE,
                startTime: "12:20",
                eventType: "Serenata",
                locationCity: "Chorrillos",
                guestsCount: "60",
                durationHours: "2",
                estimatedBudget: "900",
                eventDescription: "Sorpresa de cumpleaños",
            }),
        );
        mockUser = {
            id: "contractor-1",
            email: "cliente@test.com",
            fullname: "Juan Pérez",
            role: "contractor",
            is_verified: true,
        };

        render(<BookingRequestForm musician={musician} />);

        await waitFor(() => {
            expect((screen.getByLabelText(/Fecha del evento/i) as HTMLInputElement).value).toBe(
                EVENT_DATE,
            );
        });
        expect((screen.getByLabelText(/Hora de inicio/i) as HTMLInputElement).value).toBe("12:20");
        expect((screen.getByLabelText(/Distrito o ciudad/i) as HTMLInputElement).value).toBe(
            "Chorrillos",
        );
        expect((screen.getByLabelText(/Invitados/i) as HTMLInputElement).value).toBe("60");
        expect((screen.getByLabelText(/Duración/i) as HTMLInputElement).value).toBe("2");
        expect((screen.getByLabelText(/Presupuesto/i) as HTMLInputElement).value).toBe("900");
        expect(
            screen.getByRole("button", { name: /Pedir cotización/i }),
        ).toBeInTheDocument();
    });

    it("usa la fecha ya buscada si no hay un borrador", async () => {
        render(<BookingRequestForm musician={musician} initialDate={EVENT_DATE} />);
        expect(((await screen.findByLabelText(/Fecha del evento/i)) as HTMLInputElement).value).toBe(EVENT_DATE);
    });

    it("un invitado rechazado por agenda conserva su cuenta y puede reintentar; la duración fija el fin", async () => {
        const user = userEvent.setup();
        window.sessionStorage.setItem(
            "chivapp:pending_booking_request:musician-1",
            JSON.stringify({
                eventDate: EVENT_DATE,
                startTime: "20:00",
                eventType: "Serenata",
                locationCity: "Chorrillos",
                location: { address: "Av. 1", city: "Lima", lat: -12, lng: -77 },
                durationHours: "3",
                contactName: "Ana Ríos",
                contactPhone: "912345678",
                contactEmail: "ana@test.com",
            }),
        );
        mockApiFetch.mockResolvedValue({});
        mockRefresh.mockImplementation(async () => {
            mockUser = { id: "c", email: "ana@test.com", fullname: "Ana", role: "contractor", is_verified: true };
        });
        vi.mocked(createBooking).mockRejectedValueOnce(new Error("El artista ya tiene un show a esa hora."));

        const view = render(<BookingRequestForm musician={musician} />);
        expect(await screen.findByText(/Termina a las 11:00 p. m./)).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: /Continuar/i }));
        await user.click(await screen.findByRole("button", { name: "Pedir cotización" }));
        await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
        expect(createBooking).toHaveBeenLastCalledWith(
            expect.objectContaining({ end_time: "23:00:00", duration_hours: 3 }),
        );

        view.rerender(<BookingRequestForm musician={musician} />);
        await user.click(await screen.findByRole("button", { name: "Pedir cotización" }));
        await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/contractor/bookings/booking-123"));
        expect(mockApiFetch).toHaveBeenCalledTimes(1);
    });
});
