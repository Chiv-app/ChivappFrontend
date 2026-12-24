import { describe, expect, it } from "vitest";
import { formatBookingTime, formatCurrency, formatRate } from "@/lib/booking-labels";
import { formatTimeLabel } from "@/lib/availability-calendar";
import { formatPeruDateTime, formatPeruTime } from "@/lib/date-utils";
import { toMusicianCardFromSearch } from "@/lib/mappers/musician";
import type { MusicianSearchResult } from "@/types/api";

describe("horas y montos", () => {
    it("la hora se lee igual en toda la app", () => {
        for (const format of [formatBookingTime, formatTimeLabel, formatPeruTime]) {
            expect(format("20:00:00")).toBe("8:00 p. m.");
        }
        expect(formatPeruTime("2026-12-24T01:30:00Z")).toMatch(/8:30\sp\.\sm\./);
        expect(formatPeruDateTime("2026-12-24T01:30:00Z")).toMatch(/8:30\sp\.\sm\./);
    });

    it("las reservas llevan céntimos y las tarifas de perfil no", () => {
        expect(formatCurrency(1200)).toBe("S/ 1,200.00");
        expect(formatRate(1200)).toBe("S/ 1,200");
        expect(formatRate("350.5")).toBe("S/ 350.50");
    });

    it("quien cobra por hora no se muestra como precio por evento", () => {
        const base = { musician_id: "1", user_id: "1", stage_name: "Ana", city: "Lima", zone: null, genres: [], instruments: [], rating_avg: null, rating_count: 0 };
        const label = (extra: Partial<MusicianSearchResult>) =>
            toMusicianCardFromSearch({ ...base, price_per_event: null, ...extra } as MusicianSearchResult).priceLabel;
        expect(label({ availability_type: "hourly", price_per_hour: 200 })).toBe("Desde S/ 200/h");
        expect(label({ availability_type: "per_event", price_per_event: 1500 })).toBe("Desde S/ 1,500/evento");
        expect(label({})).toBe("Consultar tarifa");
    });
});
