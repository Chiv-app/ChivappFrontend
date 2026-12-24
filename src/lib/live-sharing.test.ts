import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { endSharing, getSharingBookingId, startSharing, stopSharing } from "./live-sharing";

const m = vi.hoisted(() => ({ update: vi.fn(), stop: vi.fn(), beacon: vi.fn(), clear: vi.fn(), move: (() => {}) as () => void }));

vi.mock("@/lib/booking-location", () => ({
    updateLiveLocation: m.update,
    stopLiveLocation: m.stop,
    stopLiveLocationBeacon: m.beacon,
    watchDevicePosition: (onPosition: (c: object) => void) => {
        m.move = () => onPosition({ lat: 1, lng: 2, accuracy: 3 });
        return m.clear;
    },
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ubicación compartida", () => {
    beforeEach(() => {
        endSharing();
        vi.clearAllMocks();
        m.update.mockResolvedValue({ booking_id: "b1", me: { sharing: true } });
        m.stop.mockResolvedValue({ booking_id: "b1", me: { sharing: false } });
    });

    it("sigue activa hasta que la persona la detiene", async () => {
        startSharing("b1");
        m.move();
        await flush();
        expect(m.update).toHaveBeenCalledTimes(1);
        expect(getSharingBookingId()).toBe("b1");
        await stopSharing();
        expect(m.stop).toHaveBeenCalledWith("b1");
        expect(m.clear).toHaveBeenCalled();
        expect(getSharingBookingId()).toBeNull();
    });

    it("un corte de red no la detiene; perder el acceso, sí", async () => {
        startSharing("b1");
        m.update.mockRejectedValueOnce(new ApiError("/x", 0, "sin red"));
        m.move();
        await flush();
        expect(getSharingBookingId()).toBe("b1");
        endSharing();
        startSharing("b1");
        m.update.mockRejectedValueOnce(new ApiError("/x", 403, "no"));
        m.move();
        await flush();
        expect(getSharingBookingId()).toBeNull();
    });

    it("al cerrar la página avisa al servidor", () => {
        startSharing("b1");
        window.dispatchEvent(new Event("pagehide"));
        expect(m.beacon).toHaveBeenCalledWith("b1");
        expect(getSharingBookingId()).toBeNull();
    });

    it("si el show ya se cerró, detenerla no se queda trabada", async () => {
        startSharing("b1");
        m.stop.mockRejectedValueOnce(new ApiError("/x", 400, "El show ya terminó"));
        await stopSharing();
        expect(getSharingBookingId()).toBeNull();
    });

    it("con el teléfono quieto sigue enviando la última posición", async () => {
        vi.useFakeTimers();
        try {
            startSharing("b1");
            m.move();
            await vi.advanceTimersByTimeAsync(65_000);
            expect(m.update).toHaveBeenCalledTimes(3);
            endSharing();
            await vi.advanceTimersByTimeAsync(65_000);
            expect(m.update).toHaveBeenCalledTimes(3);
        } finally {
            vi.useRealTimers();
        }
    });
});
