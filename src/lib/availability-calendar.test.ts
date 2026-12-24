import { describe, expect, it } from "vitest";
import type { AvailabilityOut } from "@/types/api";
import { findOverlappingSlot, validateBookingAgainstAvailability } from "./availability-calendar";

const slot = (day_of_week: number, start_time: string, end_time: string) =>
    ({ id: `${day_of_week}-${start_time}`, day_of_week, start_time, end_time }) as AvailabilityOut;

const check = (slots: AvailabilityOut[], eventDate: string, startTime: string) =>
    validateBookingAgainstAvailability({ slots, eventDate, startTime });

describe("horario publicado", () => {
    // 2026-08-22 es sábado (6) y 2026-08-23, domingo (0).
    const night = [slot(6, "20:00:00", "02:00:00")];

    it("una franja que pasa de medianoche cubre la madrugada siguiente", () => {
        expect(check(night, "2026-08-22", "23:30")).toBeNull();
        expect(check(night, "2026-08-23", "01:30")).toBeNull();
        expect(check(night, "2026-08-23", "02:00")).not.toBeNull();
        expect(check(night, "2026-08-22", "01:30")).not.toBeNull();
    });

    it("sin horario publicado todo está permitido", () => {
        expect(check([], "2026-08-22", "05:00")).toBeNull();
    });

    it("detecta cruces entre días y deja pegadas las franjas que solo se tocan", () => {
        expect(findOverlappingSlot(night, 0, "01:00", "03:00")).toBe(night[0]);
        expect(findOverlappingSlot(night, 0, "02:00", "04:00")).toBeUndefined();
        expect(findOverlappingSlot(night, 6, "18:00", "20:00")).toBeUndefined();
        expect(findOverlappingSlot(night, 6, "18:00", "20:30")).toBe(night[0]);
    });
});
