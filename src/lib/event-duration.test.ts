import { describe, expect, it } from "vitest";
import { addHoursToTime, formatClock, hoursBetween } from "./event-duration";

describe("duración del evento", () => {
    it("calcula la hora de fin, también pasada la medianoche", () => {
        expect(addHoursToTime("20:00", 2)).toBe("22:00");
        expect(addHoursToTime("23:30", 1.5)).toBe("01:00");
        expect(addHoursToTime("", 2)).toBe("");
    });

    it("calcula las horas entre inicio y fin", () => {
        expect(hoursBetween("20:00", "22:00")).toBe(2);
        expect(hoursBetween("22:00", "01:00")).toBe(3);
        expect(hoursBetween("20:00", "20:00")).toBeNull();
    });

    it("muestra la hora como se dice en Perú", () => {
        expect(formatClock("20:05")).toBe("8:05 p. m.");
        expect(formatClock("00:00:00")).toBe("12:00 a. m.");
    });
});
