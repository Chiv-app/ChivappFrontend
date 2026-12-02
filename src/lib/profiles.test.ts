import { describe, expect, it } from "vitest";
import { getPostLoginPath, resolveAuthRedirect } from "@/lib/profiles";

describe("getPostLoginPath", () => {
    it("un músico sin aprobar va a la guía de alta", () => {
        expect(getPostLoginPath("musician", false)).toBe("/musician/onboarding");
    });

    it("un músico aprobado vuelve al inicio", () => {
        expect(getPostLoginPath("musician", true)).toBe("/");
    });

    it("un integrante sin completar también pasa por la guía (si ya completó, la guía lo lleva a sus reservas)", () => {
        expect(getPostLoginPath("musician", false, true)).toBe("/musician/onboarding");
    });

    it("un contratista sin verificar va a su onboarding; verificado vuelve al inicio; admin va a /admin", () => {
        expect(getPostLoginPath("contractor", false)).toBe("/contractor/onboarding");
        expect(getPostLoginPath("contractor", true)).toBe("/");
        expect(getPostLoginPath("admin", false)).toBe("/admin");
    });
});

describe("resolveAuthRedirect para músicos sin aprobar", () => {
    it("sin destino pedido, lleva a la guía", () => {
        expect(resolveAuthRedirect("musician", null, false)).toBe("/musician/onboarding");
        expect(resolveAuthRedirect("musician", "/", false)).toBe("/musician/onboarding");
    });

    it("un integrante sin destino pedido entra a la guía para retomar o validar", () => {
        expect(resolveAuthRedirect("musician", null, false, true)).toBe("/musician/onboarding");
    });

    it("un contratista sin verificar entra a su guía si no tiene otro destino", () => {
        expect(resolveAuthRedirect("contractor", null, false)).toBe("/contractor/onboarding");
        expect(resolveAuthRedirect("contractor", "/", false)).toBe("/contractor/onboarding");
    });

    it("respeta un destino pedido del panel (el panel decide si lo deja pasar)", () => {
        expect(resolveAuthRedirect("musician", "/musician/bookings", false)).toBe("/musician/bookings");
    });

    it("un destino inseguro cae en la guía, no en el sitio externo", () => {
        expect(resolveAuthRedirect("musician", "https://evil.com", false)).toBe("/musician/onboarding");
        expect(resolveAuthRedirect("musician", "//evil.com", false)).toBe("/musician/onboarding");
    });

    it("un músico aprobado sigue como antes", () => {
        expect(resolveAuthRedirect("musician", null, true)).toBe("/");
        expect(resolveAuthRedirect("musician", "/musician/earnings", true)).toBe("/musician/earnings");
    });
});
