import { describe, expect, it } from "vitest";
import type { AssistantConversationOut } from "@/lib/assistant";
import { boldParts, clientLabel, conversationToText, dayLabel, plainText } from "./conversation-text";

describe("texto de los chats", () => {
  it("convierte las negritas de WhatsApp y deja los asteriscos sueltos", () => {
    expect(boldParts("Son *S/ 450.00* hoy")).toEqual([
      { text: "Son ", bold: false },
      { text: "S/ 450.00", bold: true },
      { text: " hoy", bold: false },
    ]);
    expect(plainText("**Hola** 2 * 3 * 4")).toBe("Hola 2 * 3 * 4");
  });

  it("agrupa por día en hora de Perú", () => {
    const now = new Date("2026-12-23T15:00:00Z");
    expect(dayLabel("2026-12-23T06:00:00", now)).toBe("Hoy");
    // 03:00 UTC del 23 todavía es 22 en Lima.
    expect(dayLabel("2026-12-23T03:00:00", now)).toBe("Ayer");
    expect(dayLabel("2026-12-14T15:00:00", now)).toMatch(/14 de diciembre/);
  });

  it("sin nombre usa el número o el @usuario", () => {
    const chat = (o: Partial<AssistantConversationOut>) => ({ channel: "whatsapp", messages: [], ...o }) as unknown as AssistantConversationOut;
    expect(clientLabel(chat({ client_name: "Cliente WhatsApp", client_username: "tio.beto" }))).toBe("@tio.beto");
    expect(clientLabel(chat({ client_name: "Beto", client_username: "tio.beto" }))).toBe("Beto");
    expect(clientLabel(chat({ client_name: "Cliente WhatsApp" }))).toBe("Cliente WhatsApp");
  });

  it("exporta quién dijo cada cosa", () => {
    const text = conversationToText({
      client_name: "Rosa",
      client_phone: "988777666",
      messages: [
        { id: "1", sender: "client", text: "Hola", created_at: "2026-12-23T15:00:00Z" },
        { id: "2", sender: "musician", text: "*Hola*", created_at: "2026-12-23T15:01:00Z", delivery: "failed" },
      ],
    } as unknown as AssistantConversationOut);
    expect(text).toMatch(/^Chat con Rosa \(988777666\)/);
    expect(text).toMatch(/Rosa: Hola\n.*Tú: Hola \(no se entregó\)$/);
  });
});
