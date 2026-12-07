import { describe, expect, it } from "vitest";
import { normalizeContactPhone, parseContactsFile } from "./contact-import";

describe("contact-import", () => {
    it("normalizes Peruvian 9-digit mobile numbers with 51 prefix", () => {
        expect(normalizeContactPhone("999 888 777")).toBe("51999888777");
        expect(normalizeContactPhone("+51 987-654-321")).toBe("51987654321");
        expect(normalizeContactPhone("123")).toBe("");
    });

    it("parses vCard (.vcf) with UTF-8 QUOTED-PRINTABLE names and multiple phones", () => {
        const vcf = [
            "BEGIN:VCARD",
            "VERSION:3.0",
            "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Mam=C3=A1",
            "TEL;TYPE=CELL:999 888 777",
            "END:VCARD",
            "BEGIN:VCARD",
            "VERSION:3.0",
            "N:Perez;Juan;;;",
            "TEL;TYPE=MOBILE:+51 912 345 678",
            "TEL;TYPE=HOME:+51 999 888 777",
            "END:VCARD",
        ].join("\r\n");

        const contacts = parseContactsFile(vcf);
        expect(contacts).toEqual([
            { phone: "51912345678", name: "Juan Perez" },
            { phone: "51999888777", name: "Mamá" },
        ]);
    });

    it("parses Google Contacts CSV with headers and multi-phone cells", () => {
        const csv = [
            "Name,Phone 1 - Value",
            '"Carlos Trompeta","987 654 321 ::: +51 911 222 333"',
            '"Ana Violín","+51 955 444 333"',
        ].join("\n");

        const contacts = parseContactsFile(csv);
        expect(contacts).toEqual([
            { phone: "51955444333", name: "Ana Violín" },
            { phone: "51987654321", name: "Carlos Trompeta" },
            { phone: "51911222333", name: "Carlos Trompeta" },
        ]);
    });

    it("parses plain text lines with name and phone", () => {
        const txt = "Pedro Bajo, 944333222\n933222111";
        const contacts = parseContactsFile(txt);
        expect(contacts).toEqual([
            { phone: "51944333222", name: "Pedro Bajo" },
            { phone: "51933222111", name: "" },
        ]);
    });
});
