/**
 * "Conectar WhatsApp" con Embedded Signup de Meta.
 *
 * El SDK de Facebook abre el flujo de Meta en una ventana propia. Al terminar entrega por dos vías,
 * sin orden garantizado: el `code` (callback de FB.login) y la cuenta conectada (mensaje `WA_EMBEDDED_SIGNUP`
 * desde facebook.com). Este módulo espera las dos y devuelve ambas; el `code` se cambia por token en el servidor.
 */

const SDK_URL = "https://connect.facebook.net/en_US/sdk.js";
const GRAPH_VERSION = "v27.0"; // la que la guía de Embedded Signup indica como más reciente (2026-12)
/** Tras recibir el `code`, tiempo máximo para recibir la cuenta conectada. */
const SESSION_INFO_WAIT_MS = 15_000;
/** El flujo completo (el músico lee, acepta, escanea) puede tardar. */
const FLOW_TIMEOUT_MS = 10 * 60_000;
/** Si la ventana de Meta se cerró sin entregar el `code` en este tiempo, se da por cancelado. */
const POPUP_CLOSED_GRACE_MS = 4_000;

export type EmbeddedSignupResult = {
  code: string;
  waba_id: string;
  phone_number_id: string | null;
};

type SignupSession =
  | { kind: "finish"; waba_id: string; phone_number_id: string | null }
  | { kind: "cancel" }
  | { kind: "error"; message: string };

type FacebookSdk = {
  init: (opts: { appId: string; autoLogAppEvents?: boolean; xfbml?: boolean; version: string }) => void;
  login: (
    callback: (response: { authResponse?: { code?: string } | null; status?: string }) => void,
    options: Record<string, unknown>,
  ) => void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

/** Interpreta un mensaje de la ventana de Meta. Devuelve null si no es del flujo de Embedded Signup. */
export function parseSignupMessage(origin: string, rawData: unknown): SignupSession | null {
  let host = "";
  try {
    host = new URL(origin).hostname;
  } catch {
    return null;
  }
  if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return null;

  let data: unknown = rawData;
  if (typeof rawData === "string") {
    try {
      data = JSON.parse(rawData);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const msg = data as { type?: unknown; event?: unknown; data?: Record<string, unknown> };
  if (msg.type !== "WA_EMBEDDED_SIGNUP") return null;

  const info = msg.data ?? {};
  const event = String(msg.event ?? "");
  if (event === "CANCEL") return { kind: "cancel" };
  if (event === "ERROR") {
    return { kind: "error", message: String(info.error_message ?? "Meta no pudo completar la conexión.") };
  }
  if (event.startsWith("FINISH")) {
    // v5 entrega la cuenta en `messaging_account_ids` (mismo ID numérico que el WABA); antes venía en `waba_id`.
    const accounts = Array.isArray(info.messaging_account_ids) ? info.messaging_account_ids : [];
    const waba = String(info.waba_id ?? accounts[0] ?? "");
    if (!/^\d+$/.test(waba)) return null;
    const phone = String(info.phone_number_id ?? "");
    return { kind: "finish", waba_id: waba, phone_number_id: /^\d+$/.test(phone) ? phone : null };
  }
  return null;
}

let sdkPromise: Promise<FacebookSdk> | null = null;
/** SDK ya cargado e inicializado: permite abrir la ventana de Meta en el mismo clic, sin esperas. */
let loadedSdk: FacebookSdk | null = null;

/**
 * Carga el SDK antes de que el músico pulse el botón. Los navegadores móviles solo dejan abrir
 * la ventana de Meta si FB.login se llama dentro del clic; si el SDK se descarga en ese momento, la bloquean.
 */
export function preloadFacebookSdk(appId: string): void {
  loadFacebookSdk(appId).catch(() => {
    // Se reintenta al pulsar el botón.
  });
}

function loadFacebookSdk(appId: string): Promise<FacebookSdk> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<FacebookSdk>((resolve, reject) => {
    const ready = () => {
      if (!window.FB) {
        reject(new Error("No se pudo cargar el SDK de Facebook."));
        return;
      }
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
      loadedSdk = window.FB;
      resolve(window.FB);
    };
    if (window.FB) {
      ready();
      return;
    }
    window.fbAsyncInit = ready;
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("No se pudo cargar el SDK de Facebook. Revisa tu conexión o el bloqueador de anuncios."));
    document.head.appendChild(script);
  }).catch((err) => {
    // Permite reintentar si la carga falló (por ejemplo, sin internet).
    sdkPromise = null;
    throw err;
  });
  return sdkPromise;
}

export class EmbeddedSignupCancelled extends Error {
  constructor() {
    super("Cancelaste la conexión de WhatsApp.");
    this.name = "EmbeddedSignupCancelled";
  }
}

export async function runEmbeddedSignup(params: {
  appId: string;
  configId: string;
}): Promise<EmbeddedSignupResult> {
  // Con el SDK ya cargado no hay ningún await antes de FB.login: la ventana se abre dentro del clic.
  const loadedDuringClick = !loadedSdk;
  const fb = loadedSdk ?? (await loadFacebookSdk(params.appId));

  return new Promise<EmbeddedSignupResult>((resolve, reject) => {
    let code: string | null = null;
    let session: Extract<SignupSession, { kind: "finish" }> | null = null;
    let settled = false;
    let sessionWait: ReturnType<typeof setTimeout> | null = null;

    const flowTimeout = setTimeout(() => finish(new Error("La conexión tardó demasiado. Inténtalo de nuevo.")), FLOW_TIMEOUT_MS);

    let popupWatch: ReturnType<typeof setInterval> | null = null;
    let closedGrace: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(flowTimeout);
      if (sessionWait) clearTimeout(sessionWait);
      if (popupWatch) clearInterval(popupWatch);
      if (closedGrace) clearTimeout(closedGrace);
    };

    function finish(outcome: EmbeddedSignupResult | Error) {
      if (settled) return;
      settled = true;
      cleanup();
      if (outcome instanceof Error) reject(outcome);
      else resolve(outcome);
    }

    const tryComplete = () => {
      if (code && session) {
        finish({ code, waba_id: session.waba_id, phone_number_id: session.phone_number_id });
      } else if (code && !sessionWait) {
        sessionWait = setTimeout(
          () => finish(new Error("Meta no confirmó la cuenta de WhatsApp conectada. Inténtalo de nuevo.")),
          SESSION_INFO_WAIT_MS,
        );
      }
    };

    function onMessage(event: MessageEvent) {
      const parsed = parseSignupMessage(event.origin, event.data);
      if (!parsed) return;
      if (parsed.kind === "cancel") finish(new EmbeddedSignupCancelled());
      else if (parsed.kind === "error") finish(new Error(parsed.message));
      else {
        session = parsed;
        tryComplete();
      }
    }

    window.addEventListener("message", onMessage);

    // El SDK no siempre llama al callback si el navegador bloquea la ventana o si el músico la cierra
    // (pasa sobre todo en celular, donde se abre como pestaña). Se captura la ventana que abre FB.login
    // para vigilarla y no dejar el botón cargando.
    let popupRequested = false;
    let popup: Window | null = null;
    const originalOpen = window.open;
    window.open = function (...args: Parameters<typeof window.open>) {
      popupRequested = true;
      popup = originalOpen.apply(window, args);
      return popup;
    };
    try {
      fb.login(
        (response) => {
          const received = response.authResponse?.code;
          if (!received) {
            // Sin código: el músico cerró la ventana o no aceptó. Si ya llegó un error/cancelación, ya se resolvió.
            // Si el SDK se cargó en este mismo clic, lo más probable es que el navegador (sobre todo en celular)
            // bloqueó la ventana: ya está cargado, así que el segundo intento la abre.
            finish(
              loadedDuringClick
                ? new Error("Tu navegador no abrió la ventana de Facebook. Pulsa «Conectar WhatsApp» otra vez.")
                : new EmbeddedSignupCancelled(),
            );
            return;
          }
          code = received;
          tryComplete();
        },
        {
          config_id: params.configId,
          response_type: "code",
          override_default_response_type: true,
          // v5 (v2/v3 se retiraron el 2026-10-15): la coexistencia con la app WhatsApp Business viene activada
          // por defecto. El formato anterior (featureType + sessionInfoVersion) dejaba el flujo de número nuevo.
          extras: { version: "v5" },
        },
      );
    } finally {
      window.open = originalOpen;
    }

    // TS no ve la asignación hecha dentro del window.open sustituido.
    const opened = popup as Window | null;
    if (popupRequested && !opened) {
      finish(
        new Error(
          "Tu navegador bloqueó la ventana de Facebook. Pulsa «Conectar WhatsApp» otra vez; si sigue pasando, permite ventanas emergentes para chiv.app.",
        ),
      );
      return;
    }
    if (opened) {
      // Solo se da por cerrada si antes se vio abierta: si Meta corta la referencia, `closed` es true desde el inicio.
      let seenOpen = false;
      popupWatch = setInterval(() => {
        let closed: boolean;
        try {
          closed = opened.closed;
        } catch {
          return;
        }
        if (!closed) {
          seenOpen = true;
          return;
        }
        if (!seenOpen || closedGrace) return;
        if (popupWatch) clearInterval(popupWatch);
        popupWatch = null;
        // Al terminar bien, el código y la cuenta llegan justo al cerrarse la ventana: se les da un margen.
        closedGrace = setTimeout(() => {
          if (!code) finish(new EmbeddedSignupCancelled());
        }, POPUP_CLOSED_GRACE_MS);
      }, 500);
    }
  });
}
