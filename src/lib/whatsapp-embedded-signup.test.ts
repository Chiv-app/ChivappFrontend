import { afterEach, describe, expect, it, vi } from "vitest";

import { parseSignupMessage } from "./whatsapp-embedded-signup";

const FB = "https://www.facebook.com";

const msg = (event: string, data: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event, data });

describe("parseSignupMessage", () => {
  it("v5: toma la cuenta de messaging_account_ids", () => {
    expect(
      parseSignupMessage(
        FB,
        msg("FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", {
          phone_number_id: "555",
          is_on_biz_app: true,
          messaging_account_ids: ["999"],
          business_id: "111",
        }),
      ),
    ).toEqual({ kind: "finish", waba_id: "999", phone_number_id: "555" });
  });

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

describe("runEmbeddedSignup: ventana de Meta", () => {
  const params = { appId: "1", configId: "2" };

  function fakeSdk(login: (cb: (r: { authResponse?: { code?: string } | null }) => void) => void) {
    window.FB = { init: () => {}, login: (cb) => login(cb) };
  }

  const realOpen = window.open;
  afterEach(() => {
    vi.useRealTimers();
    window.open = realOpen;
  });

  it("avisa si el navegador bloquea la ventana", async () => {
    window.open = (() => null) as typeof window.open;
    fakeSdk(() => {
      window.open("https://www.facebook.com/dialog/oauth");
    });
    const { runEmbeddedSignup } = await import("./whatsapp-embedded-signup");
    await expect(runEmbeddedSignup(params)).rejects.toThrow(/bloqueó la ventana/);
  });

  it("deja de esperar si la ventana se cierra sin terminar", async () => {
    vi.useFakeTimers();
    const popup = { closed: false } as Window;
    window.open = (() => popup) as typeof window.open;
    fakeSdk(() => {
      window.open("https://www.facebook.com/dialog/oauth");
    });
    const { runEmbeddedSignup, EmbeddedSignupCancelled } = await import("./whatsapp-embedded-signup");
    const result = runEmbeddedSignup(params);
    const assertion = expect(result).rejects.toBeInstanceOf(EmbeddedSignupCancelled);
    await vi.advanceTimersByTimeAsync(600);
    (popup as { closed: boolean }).closed = true;
    await vi.advanceTimersByTimeAsync(5_000);
    await assertion;
  });
});
