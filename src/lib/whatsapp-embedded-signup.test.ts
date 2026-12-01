import { describe, expect, it } from "vitest";

import { parseSignupMessage } from "./whatsapp-embedded-signup";

const FB = "https://www.facebook.com";

const msg = (event: string, data: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event, data });

describe("parseSignupMessage", () => {
  it("la coexistencia entrega solo la cuenta (WABA)", () => {
    expect(
      parseSignupMessage(FB, msg("FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", { waba_id: "222333" })),
    ).toEqual({ kind: "finish", waba_id: "222333", phone_number_id: null });
  });

  it("el cierre normal trae también el número", () => {
    expect(parseSignupMessage(FB, msg("FINISH", { waba_id: "222333", phone_number_id: "109876" }))).toEqual({
      kind: "finish",
      waba_id: "222333",
      phone_number_id: "109876",
    });
  });

  it("cancelar y errores se distinguen", () => {
    expect(parseSignupMessage(FB, msg("CANCEL", { current_step: "PHONE_NUMBER_SETUP" }))).toEqual({ kind: "cancel" });
    expect(parseSignupMessage(FB, msg("ERROR", { error_message: "Algo falló" }))).toEqual({
      kind: "error",
      message: "Algo falló",
    });
  });

  it("ignora mensajes que no vienen de facebook.com", () => {
    expect(parseSignupMessage("https://facebook.com.evil.test", msg("FINISH", { waba_id: "1234" }))).toBeNull();
    expect(parseSignupMessage("https://evil.test", msg("FINISH", { waba_id: "1234" }))).toBeNull();
    expect(parseSignupMessage("null", msg("FINISH", { waba_id: "1234" }))).toBeNull();
  });

  it("ignora mensajes de otro tipo o con datos inválidos", () => {
    expect(parseSignupMessage(FB, JSON.stringify({ type: "OTRA_COSA", event: "FINISH" }))).toBeNull();
    expect(parseSignupMessage(FB, "no es json")).toBeNull();
    expect(parseSignupMessage(FB, msg("FINISH", { waba_id: "../../me" }))).toBeNull();
  });
});
