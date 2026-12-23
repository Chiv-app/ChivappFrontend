import { describe, expect, it } from "vitest";
import { advanceError, parseSoles, priceError } from "./money-input";

describe("parseSoles", () => {
    it("acepta todos los importes con céntimos entre S/ 10 y S/ 2 000", () => {
        const rejected: string[] = [];
        for (let cents = 1_000; cents <= 200_000; cents += 1) {
            const text = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
            if (priceError(text) !== null) rejected.push(text);
        }
        expect(rejected).toEqual([]);
    });

    it("entiende coma decimal, separador de miles y el símbolo", () => {
        expect(parseSoles("150,5")).toBe(150.5);
        expect(parseSoles("S/ 1,200.00")).toBe(1200);
        expect(parseSoles(" 80.10 ")).toBe(80.1);
    });

    it("rechaza lo que no es un importe", () => {
        for (const text of ["", "abc", "10.555", "-5", "1e3"]) expect(parseSoles(text)).toBeNull();
    });
});

describe("mensajes", () => {
    it("explica el problema del precio", () => {
        expect(priceError("")).toContain("Escribe el monto");
        expect(priceError("9.99")).toContain("entre S/ 10");
        expect(priceError("50000.01")).toContain("entre S/ 10");
        expect(priceError("50000")).toBeNull();
    });

    it("lo abonado es opcional y no pasa del total", () => {
        expect(advanceError("", 100)).toBeNull();
        expect(advanceError("100", 100)).toBeNull();
        expect(advanceError("100.01", 100)).toContain("mayor que el total");
    });
});
