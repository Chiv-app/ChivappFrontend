import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { getMusicianById, searchMusicians } from "@/lib/musicians";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));

afterEach(() => vi.mocked(apiFetch).mockReset());

describe("músicos sin documento aprobado", () => {
    it("aparecen en la búsqueda, sin la etiqueta «Verificado»", async () => {
        vi.mocked(apiFetch).mockResolvedValue([
            { musician_id: "m1", slug: "trio", stage_name: "Trío", city: "Lima", genres: ["Salsa"], is_verified: false },
        ]);
        const found = await searchMusicians({});
        expect(found).toHaveLength(1);
        expect(found[0].verified).toBe(false);
    });

    it("tienen su perfil público abierto", async () => {
        vi.mocked(apiFetch).mockResolvedValue({ id: "m1", slug: "trio", stage_name: "Trío", genres: ["Salsa"], is_verified: false });
        await expect(getMusicianById("trio")).resolves.toMatchObject({ slug: "trio", verified: false });
    });
});
