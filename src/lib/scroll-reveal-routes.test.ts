import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isScrollRevealRoute } from "./scroll-reveal-routes";

/** Primer tramo de cada dirección propia de la app, sin los grupos «(público)» ni los tramos variables. */
function rootSegments(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .flatMap(({ name }) => {
            if (name.startsWith("(")) return rootSegments(path.join(dir, name));
            return /^[[_@]/.test(name) ? [] : [name];
        });
}

describe("isScrollRevealRoute", () => {
    it("ninguna pantalla propia se confunde con el perfil de un músico", () => {
        const segments = rootSegments(path.resolve(process.cwd(), "src/app"));
        expect(segments).toContain("set-password");
        expect(segments.filter((segment) => isScrollRevealRoute(`/${segment}`))).toEqual([]);
    });

    it("reconoce el perfil con enlace corto y con enlace largo", () => {
        expect(isScrollRevealRoute("/trio-los-andes")).toBe(true);
        expect(isScrollRevealRoute("/musicians/trio-los-andes")).toBe(true);
    });
});
