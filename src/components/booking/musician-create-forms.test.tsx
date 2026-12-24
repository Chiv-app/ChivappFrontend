import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MusicianCreateBookingForm from "./musician-create-booking-form";
import MusicianCreateLinkForm from "./musician-create-link-form";

const { createBooking, getProfile, listMembers, apiFetch, autocomplete, getAvailability, getFee } = vi.hoisted(() => ({
    createBooking: vi.fn(),
    getProfile: vi.fn(),
    listMembers: vi.fn(),
    apiFetch: vi.fn(),
    autocomplete: vi.fn(),
    getAvailability: vi.fn(),
    getFee: vi.fn(),
}));

vi.mock("@/lib/bookings", () => ({ createMusicianBooking: createBooking }));
vi.mock("@/lib/availability", () => ({ getMyAvailability: getAvailability }));
vi.mock("@/lib/profiles", () => ({ getMusicianProfile: getProfile }));
vi.mock("@/lib/ensemble-members", () => ({ listEnsembleMembers: listMembers }));
vi.mock("@/lib/booking-links", () => ({ autocompleteBookingLink: autocomplete }));
vi.mock("@/lib/payments", () => ({ getPlatformPaymentInstructions: getFee }));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("@/lib/geocoding", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/geocoding")>()),
    searchPlaces: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/components/ui/location-map-picker-field", () => ({ default: () => <div /> }));
vi.mock("@heroui/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@heroui/react")>()),
    addToast: vi.fn(),
}));

const agreement = {
    price: 800.1,
    event_type: "Cumpleaños",
    event_date: "2099-01-21",
    start_time: "20:00:00",
    end_time: null,
    location_address: "Av. Grau 450",
    location_city: "Barranco",
    client_phone: "987654321",
    client_fullname: "Carlos Pérez",
};

beforeEach(() => {
    vi.clearAllMocks();
    getAvailability.mockResolvedValue([]);
    getFee.mockResolvedValue({ platform_fee_percent: 2 });
    getProfile.mockResolvedValue({ profile_type: "group" });
    listMembers.mockResolvedValue([
        { id: "m1", fullname: "Rosa Medina", status: "active", specialties: ["Voz"] },
        { id: "m2", fullname: "Luis Quispe", status: "inactive", specialties: [] },
    ]);
    autocomplete.mockResolvedValue({ ...agreement });
});

async function dictate(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Dictar o pegar el acuerdo" }));
    await user.type(screen.getByRole("textbox", { name: /Lo que acordaron/ }), "Cumpleaños de Carlos");
    await user.click(screen.getByRole("button", { name: "Llenar los campos" }));
}

describe("nueva contrata", () => {
    it("explica junto a cada campo lo que falta y no guarda", async () => {
        const user = userEvent.setup();
        render(<MusicianCreateBookingForm />);
        await user.click(screen.getByRole("button", { name: "Guardar contrata" }));
        expect(screen.getByText("Elige la fecha.")).toBeTruthy();
        expect(screen.getByText("Escribe el celular del cliente.")).toBeTruthy();
        expect(createBooking).not.toHaveBeenCalled();
    });

    it("el dictado llena la misma pantalla y guarda con 2 horas, céntimos e integrantes activos", async () => {
        createBooking.mockResolvedValue({ id: "b1" });
        const onCreated = vi.fn();
        const user = userEvent.setup();
        render(<MusicianCreateBookingForm onCreated={onCreated} />);
        await screen.findByText("Integrantes: 1 de 1");
        await dictate(user);
        expect(await screen.findByText("Termina a las 10:00 p. m.")).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Guardar contrata" }));

        await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
        expect(createBooking.mock.calls[0][0]).toMatchObject({
            price_agreed: 800.1,
            end_time: expect.stringMatching(/^22:00/),
            contractor_fullname: "Carlos Pérez",
            ensemble_member_ids: ["m1"],
            already_paid: true,
        });
        expect(await screen.findByText("Contrata guardada")).toBeTruthy();
        expect(onCreated).toHaveBeenCalledWith({ id: "b1" });
    });
});

describe("horario y comisión", () => {
    it("avisa que está fuera del horario publicado sin impedir guardar", async () => {
        // 2099-01-21 es miércoles (3); solo publicó los lunes.
        getAvailability.mockResolvedValue([{ id: "s", day_of_week: 1, start_time: "18:00", end_time: "23:00" }]);
        createBooking.mockResolvedValue({ id: "b1" });
        const user = userEvent.setup();
        render(<MusicianCreateBookingForm />);
        await dictate(user);
        expect(await screen.findByText(/fuera de tu horario publicado/)).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Guardar contrata" }));
        await waitFor(() => expect(createBooking).toHaveBeenCalledTimes(1));
    });

    it("si no se conoce la comisión lo dice en lugar de mostrar 0 %", async () => {
        getFee.mockRejectedValueOnce(new Error("sin red"));
        const user = userEvent.setup();
        render(<MusicianCreateLinkForm onCreated={vi.fn()} onClose={vi.fn()} />);
        await user.type(screen.getByRole("textbox", { name: /Monto acordado/ }), "500");
        expect(await screen.findByText(/No pudimos calcular la tarifa/)).toBeTruthy();
        await user.click(screen.getByRole("button", { name: "Reintentar" }));
        await waitFor(() => expect(screen.queryByText(/No pudimos calcular la tarifa/)).toBeNull());
        expect(getFee).toHaveBeenCalledTimes(2);
    });
});

describe("nuevo enlace de pago", () => {
    it("solo exige el monto y acepta S/ 80.10", async () => {
        apiFetch.mockResolvedValue({ token: "tok" });
        const onCreated = vi.fn();
        const user = userEvent.setup();
        render(<MusicianCreateLinkForm onCreated={onCreated} onClose={vi.fn()} />);
        await user.click(screen.getByRole("button", { name: "Crear enlace" }));
        expect(screen.getByText("Escribe el monto total acordado.")).toBeTruthy();

        await user.type(screen.getByRole("textbox", { name: /Monto acordado/ }), "80.10");
        await user.click(screen.getByRole("button", { name: "Crear enlace" }));
        expect(await screen.findByText("Enlace listo")).toBeTruthy();
        expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toMatchObject({ price: 80.1, payment_mode: "platform", end_time: null });
        expect(onCreated).toHaveBeenCalled();
    });

    it("en pago directo envía lo abonado", async () => {
        apiFetch.mockResolvedValue({ token: "tok" });
        const user = userEvent.setup();
        render(<MusicianCreateLinkForm onCreated={vi.fn()} onClose={vi.fn()} />);
        await user.click(screen.getByRole("radio", { name: /Ya me pagó/ }));
        await user.type(screen.getByRole("textbox", { name: /Monto acordado/ }), "500");
        await user.type(screen.getByRole("textbox", { name: /Ya abonado/ }), "150.55");
        await user.click(screen.getByRole("button", { name: "Crear enlace" }));
        await screen.findByText("Enlace listo");
        expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toMatchObject({ payment_mode: "direct", advance_amount: 150.55 });
    });
});
