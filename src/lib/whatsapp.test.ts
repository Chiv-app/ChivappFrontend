import { describe, expect, it } from "vitest";
import { whatsAppDigits } from "./whatsapp";

describe("whatsAppDigits", () => {
    it("agrega el 51 solo a los celulares guardados sin código", () => {
        expect(whatsAppDigits("999 111 222")).toBe("51999111222");
        expect(whatsAppDigits("+51 999111222")).toBe("51999111222");
        expect(whatsAppDigits("+1 415 555 0100")).toBe("14155550100");
        expect(whatsAppDigits(null)).toBe("");
    });
});
