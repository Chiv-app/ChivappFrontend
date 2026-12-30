import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROFILE_VERIFICATION_INVALIDATED_EVENT } from "@/lib/profiles";
import type {
  AssistantConversationOut,
  MusicianAssistantConfigOut,
  MusicianAssistantConfigUpdate,
  MusicianWhatsAppChannelOut,
} from "@/lib/assistant";
import MusicianAssistantView from "./musician-assistant-view";

const api = vi.hoisted(() => ({
  getAssistantConfig: vi.fn(),
  updateAssistantConfig: vi.fn(),
  getWhatsAppChannel: vi.fn(),
  updateWhatsAppChannel: vi.fn(),
  listAssistantConversations: vi.fn(),
  getAssistantConversation: vi.fn(),
  getAssistantInboxUpdates: vi.fn(),
  bulkAssistantConversations: vi.fn(),
  listAssistantPending: vi.fn(),
  listAssistantKnowledge: vi.fn(),
  createAssistantKnowledge: vi.fn(),
  updateAssistantKnowledge: vi.fn(),
  getAssistantReadiness: vi.fn(),
  getAssistantUsage: vi.fn(),
  previewAssistantQuote: vi.fn(),
  previewAssistantCompare: vi.fn(),
  updateAssistantConversationStatus: vi.fn(),
  resumeAssistantConversation: vi.fn(),
}));
const nav = vi.hoisted(() => ({ query: "", push: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/lib/assistant", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/assistant")>()),
  ...api,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/musician/assistant",
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));
vi.mock("@/components/ui/coverage-radius-map", () => ({ default: () => <div>Mapa</div> }));
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast: toast,
}));

const config: MusicianAssistantConfigOut = {
  id: "p-1",
  profile_id: "p-1",
  profile_stage_name: "Los Test",
  enabled: true,
  greeting_message: "Hola",
  packages: [{ id: "k1", name: "Show", members_count: 4, duration_hours: 1, price: 450, description: null }],
  additional_hour_price: 200,
  zone_surcharges: [{ zone: "Surco", surcharge: 0, distance_km: null }],
  per_km_rate: 2,
  night_surcharge_amount: 50,
  night_surcharge_start_hour: 0,
  special_date_surcharge_percent: 0,
  max_discount_amount: 0,
  max_discount_percent: 0,
  custom_instructions: null,
  tone: "cercano",
  voice_examples: [],
  updated_at: "2026-12-23T10:00:00Z",
};
const channel = {
  phone_number_id: "1",
  display_phone: "+51 999 888 777",
  is_active: true,
  auto_pause_on_human_reply: true,
  ignore_ensemble_members: false,
  ignored_phones: ["999000111"],
  ignored_contact_labels: { "999000111": "Mamá" },
  needs_reconnect: false,
  embedded_signup_available: true,
} as unknown as MusicianWhatsAppChannelOut;
const chat = {
  id: "c-1",
  profile_id: "p-1",
  channel: "whatsapp",
  status: "link_sent",
  client_name: "Rosa",
  client_phone: "988777666",
  extracted_data: {},
  messages: [{ id: "m", sender: "client", text: "¿Precio?", created_at: "2026-12-23T10:00:00Z" }],
  can_reply: true,
  last_message_at: "2026-12-23T10:00:00Z",
  created_at: "2026-12-23T10:00:00Z",
} as AssistantConversationOut;

let version = 0;
beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toast.mockReset();
  nav.push.mockReset();
  nav.query = "";
  version = 0;
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/musician/assistant");
  let saved = config;
  api.getAssistantConfig.mockImplementation(async () => saved);
  api.updateAssistantConfig.mockImplementation(async (payload: MusicianAssistantConfigUpdate) => {
    const { base_updated_at: _base, ...rest } = payload;
    void _base;
    version += 1;
    saved = { ...saved, ...rest, updated_at: `v${version}` } as MusicianAssistantConfigOut;
    return saved;
  });
  api.getWhatsAppChannel.mockResolvedValue(channel);
  api.listAssistantConversations.mockResolvedValue([chat]);
  api.getAssistantConversation.mockResolvedValue(chat);
  api.getAssistantInboxUpdates.mockResolvedValue({
    conversations: [],
    counts: { inbox: 1, unread: 0, needs: 0, archived: 0, blocked: 0, simulator: 0 },
    server_time: "2026-12-23T10:00:00Z",
  });
  api.bulkAssistantConversations.mockImplementation(async (ids: string[]) => ({ ids, busy: 0 }));
  api.listAssistantPending.mockResolvedValue([]);
  api.listAssistantKnowledge.mockResolvedValue([]);
  api.getAssistantReadiness.mockResolvedValue({ score: 50, items: [] });
  api.getAssistantUsage.mockResolvedValue({ ai_calls_used: 0, ai_calls_limit: 300, audio_used: 0, audio_limit: 60 });
  api.previewAssistantQuote.mockResolvedValue({ total: 450, package_name: "Show", summary: "", lines: [], out_of_coverage: false });
  api.previewAssistantCompare.mockResolvedValue([]);
});

const goSection = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) =>
  user.click(within(screen.getByRole("navigation", { name: "Secciones" })).getByRole("button", { name }));

async function openStudio(tab = "training") {
  nav.query = `tab=${tab}`;
  const user = userEvent.setup();
  const view = render(<MusicianAssistantView />);
  await screen.findByText("Entrena tu asistente");
  return { user, ...view };
}

describe("Carga del asistente (I4)", () => {
  it("si falla la configuración muestra «Reintentar» y ningún formulario para guardar encima", async () => {
    nav.query = "tab=training";
    api.getAssistantConfig.mockRejectedValueOnce(new Error("Sin conexión"));
    const user = userEvent.setup();
    render(<MusicianAssistantView />);

    expect(await screen.findByText("No pudimos cargar tu asistente")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Guardar/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByLabelText("Nombre del paquete")).toHaveValue("Show");
    expect(api.updateAssistantConfig).not.toHaveBeenCalled();
  });

  it("si solo falla WhatsApp, el resto sigue y esa pestaña ofrece reintentar", async () => {
    nav.query = "tab=whatsapp";
    api.getWhatsAppChannel.mockRejectedValueOnce(new Error("Sin conexión"));
    render(<MusicianAssistantView />);
    expect(await screen.findByText("No pudimos cargar tu WhatsApp")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Conectar WhatsApp" })).not.toBeInTheDocument();
  });
});

describe("Guardado único de «Entrenar la IA»", () => {
  it("guarda juntas las secciones cambiadas, sin tocar las demás", async () => {
    const { user } = await openStudio();
    const price = screen.getByLabelText("Precio en soles");
    await user.clear(price);
    await user.type(price, "500");
    await goSection(user, /Cómo habla/);
    await user.click(screen.getByRole("button", { name: /Formal/ }));
    await goSection(user, /Lo que sabe/);
    await user.type(await screen.findByLabelText("¿Pueden pedir canciones especiales?"), "Sí, hasta 3.");
    api.createAssistantKnowledge.mockResolvedValue({
      id: "k-1",
      question: "¿Pueden pedir canciones especiales?",
      answer: "Sí, hasta 3.",
      source: "entrevista",
    });

    expect(screen.getByText("Tienes cambios sin guardar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar y probar" }));

    expect(await screen.findByText("Todo está guardado.")).toBeInTheDocument();
    expect(api.updateAssistantConfig).toHaveBeenCalledTimes(1);
    const payload = api.updateAssistantConfig.mock.calls[0][0];
    expect(payload).toMatchObject({
      base_updated_at: config.updated_at,
      tone: "formal",
      // La medianoche no se convierte en las 23.
      night_surcharge_start_hour: 0,
    });
    expect(payload.packages[0].price).toBe(500);
    expect(payload).not.toHaveProperty("zone_surcharges");
    expect(payload).not.toHaveProperty("enabled");
    expect(api.createAssistantKnowledge).toHaveBeenCalledWith(
      { question: "¿Pueden pedir canciones especiales?", answer: "Sí, hasta 3.", source: "entrevista" },
      "p-1",
    );
  });

  it("si una parte falla dice cuál, guarda el resto y conserva lo escrito", async () => {
    const { user } = await openStudio();
    await user.clear(screen.getByLabelText("Nombre del paquete"));
    await goSection(user, /Cómo habla/);
    await user.click(screen.getByRole("button", { name: /Breve/ }));
    await goSection(user, /Lo que sabe/);
    await user.type(await screen.findByLabelText("Pregunta del cliente"), "¿Piden anticipo?");
    await user.type(screen.getByLabelText("Tu respuesta"), "La mitad.");
    api.createAssistantKnowledge.mockRejectedValue(new Error("Eso lo define tu contrato."));

    await user.click(screen.getByRole("button", { name: "Guardar y probar" }));

    const alert = (await screen.findByText(/No se guardó esta parte/)).closest("[role=alert]") as HTMLElement;
    expect(within(alert).getByText(/necesita un nombre/)).toBeInTheDocument();
    expect(within(alert).getByText(/Eso lo define tu contrato/)).toBeInTheDocument();
    expect(api.updateAssistantConfig).toHaveBeenCalledTimes(1);
    expect(api.updateAssistantConfig.mock.calls[0][0]).toMatchObject({ tone: "breve" });
    expect(api.updateAssistantConfig.mock.calls[0][0]).not.toHaveProperty("packages");
    expect(screen.getByLabelText("Tu respuesta")).toHaveValue("La mitad.");
    expect(screen.getByText(/en Precios y Lo que sabe/)).toBeInTheDocument();
  });

  it("un 422 del servidor en una sección no frena a las otras", async () => {
    const { user } = await openStudio("voice");
    await user.click(screen.getByRole("button", { name: /Breve/ }));
    await goSection(user, /Zonas/);
    const zone = screen.getByLabelText("Distrito o ciudad");
    await user.type(zone, " alto");
    const normal = api.updateAssistantConfig.getMockImplementation()!;
    api.updateAssistantConfig.mockImplementation(async (payload: MusicianAssistantConfigUpdate) => {
      if (payload.zone_surcharges) throw Object.assign(new Error("Zona no válida"), { status: 422 });
      return normal(payload);
    });

    await user.click(screen.getByRole("button", { name: "Guardar y probar" }));

    expect(await screen.findByText(/Zona no válida/)).toBeInTheDocument();
    expect(api.updateAssistantConfig).toHaveBeenCalledTimes(3);
    expect(screen.getByText(/en Zonas\./)).toBeInTheDocument();
    expect(screen.getByLabelText("Distrito o ciudad")).toHaveValue("Surco alto");
  });

  it("si otra pestaña guardó antes, trae lo último y conserva los cambios", async () => {
    const { user } = await openStudio("voice");
    await user.click(screen.getByRole("button", { name: /Formal/ }));
    api.updateAssistantConfig.mockRejectedValueOnce(
      Object.assign(new Error("Tu entrenamiento cambió en otra pestaña."), { status: 409 }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar y probar" }));
    api.getAssistantConfig.mockResolvedValueOnce({ ...config, greeting_message: "Buenas", updated_at: "otra" });
    await user.click(await screen.findByRole("button", { name: "Traer lo último y conservar mis cambios" }));

    await waitFor(() => expect(screen.getByLabelText("Tu saludo")).toHaveValue("Buenas"));
    expect(screen.getByRole("button", { name: /Formal/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Guardar y probar" }));
    await screen.findByText("Todo está guardado.");
    expect(api.updateAssistantConfig.mock.calls.at(-1)?.[0]).toMatchObject({ base_updated_at: "otra", tone: "formal" });
  });

  it("encender o apagar la IA no guarda lo que está a medio editar", async () => {
    const { user } = await openStudio("voice");
    await user.type(screen.getByLabelText("Tu saludo"), " a medias");
    await user.click(screen.getByRole("switch", { name: "Respondiendo" }));

    await waitFor(() => expect(api.updateAssistantConfig).toHaveBeenCalledWith({ enabled: false }, "p-1"));
    expect(screen.getByLabelText("Tu saludo")).toHaveValue("Hola a medias");
    expect(screen.getByText("Tienes cambios sin guardar")).toBeInTheDocument();
  });
});

describe("No perder cambios al salir", () => {
  it("un enlace interno espera la decisión y se puede guardar antes de salir", async () => {
    const { user } = await openStudio("voice");
    const link = document.createElement("a");
    link.href = "/musician/bookings";
    link.textContent = "Reservas";
    document.body.appendChild(link);
    try {
      await user.type(screen.getByLabelText("Tu saludo"), "!");
      await user.click(link);
      expect(await screen.findByText("Guardar y salir")).toBeInTheDocument();
      expect(nav.push).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Guardar y salir" }));
      await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/musician/bookings"));
      expect(api.updateAssistantConfig).toHaveBeenCalledTimes(1);
    } finally {
      link.remove();
    }
  });

  it("al volver a la pantalla recupera lo que no se guardó", async () => {
    const { user, unmount } = await openStudio("voice");
    await user.type(screen.getByLabelText("Tu saludo"), " de nuevo");
    unmount();
    render(<MusicianAssistantView />);
    expect(await screen.findByLabelText("Tu saludo")).toHaveValue("Hola de nuevo");
    expect(screen.getByText(/Recuperamos los cambios/)).toBeInTheDocument();
  });

  it("al cambiar de perfil no mezcla ni pierde el borrador", async () => {
    const { user } = await openStudio("voice");
    await user.type(screen.getByLabelText("Tu saludo"), " uno");
    const other = { ...config, id: "p-2", profile_id: "p-2", greeting_message: "Otro perfil" };
    api.getAssistantConfig.mockResolvedValueOnce(other);
    window.dispatchEvent(new Event(PROFILE_VERIFICATION_INVALIDATED_EVENT));
    await waitFor(() => expect(screen.getByLabelText("Tu saludo")).toHaveValue("Otro perfil"));

    window.dispatchEvent(new Event(PROFILE_VERIFICATION_INVALIDATED_EVENT));
    await waitFor(() => expect(screen.getByLabelText("Tu saludo")).toHaveValue("Hola uno"));
  });
});

describe("Chats y WhatsApp", () => {
  it("abre el chat del aviso y pausa la IA aunque ya se envió el enlace (I3)", async () => {
    nav.query = "id=c-1";
    api.updateAssistantConversationStatus.mockResolvedValue({ ...chat, status: "paused_by_musician" });
    const user = userEvent.setup();
    render(<MusicianAssistantView />);

    await user.click(await screen.findByRole("button", { name: "Pausar IA aquí" }));

    expect(api.updateAssistantConversationStatus).toHaveBeenCalledWith("c-1", "paused_by_musician");
    expect(await screen.findByRole("button", { name: "Reactivar IA" })).toBeInTheDocument();
  });

  it("si la IA no pudo retomar el chat lo explica y muestra cómo quedó", async () => {
    nav.query = "id=c-1";
    const waiting = {
      ...chat,
      status: "bot_active",
      can_reply: true,
      unanswered: true,
      messages: [{ id: "m", sender: "client", text: "¿Sigues?", media_type: "text", created_at: chat.created_at }],
    } as AssistantConversationOut;
    api.getAssistantConversation.mockResolvedValue(waiting);
    api.listAssistantConversations.mockResolvedValue([waiting]);
    api.resumeAssistantConversation.mockImplementation(async () => {
      api.getAssistantConversation.mockResolvedValue({ ...waiting, status: "paused_by_musician" });
      throw new Error("Escribiste mientras tu asistente preparaba la respuesta: no envió nada.");
    });
    const user = userEvent.setup();
    render(<MusicianAssistantView />);
    await user.click(await screen.findByRole("button", { name: "Que la IA responda" }));
    expect(api.resumeAssistantConversation).toHaveBeenCalledWith("c-1");
    expect(await screen.findByRole("button", { name: "Reactivar IA" })).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "La IA no respondió" }));
  });

  it("muestra los bloqueados con su nombre junto al ajuste de integrantes (I2)", async () => {
    nav.query = "tab=whatsapp";
    api.updateWhatsAppChannel.mockResolvedValue({ ...channel, ignored_phones: [], ignored_contact_labels: {} });
    const user = userEvent.setup();
    render(<MusicianAssistantView />);

    expect(await screen.findByText("Personas bloqueadas (1)")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /No responder a mis integrantes/ })).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Quitar de bloqueados a Mamá" }));
    expect(api.updateWhatsAppChannel).toHaveBeenCalledWith({ ignored_phones: [], ignored_contact_labels: {} });
  });

  it("si Meta retiró el acceso ofrece «Reconectar» desde cualquier pestaña (I5)", async () => {
    api.getWhatsAppChannel.mockResolvedValue({ ...channel, needs_reconnect: true, last_error_message: "Tu acceso venció." });
    render(<MusicianAssistantView />);
    expect(await screen.findByRole("button", { name: "Reconectar" })).toBeInTheDocument();
    expect(screen.getByText(/Tu acceso venció/)).toBeInTheDocument();
  });
});

describe("Bandeja de conversaciones", () => {
  const row = (overrides: Partial<AssistantConversationOut>) => ({ ...chat, ...overrides }) as AssistantConversationOut;
  const open = async (rows: AssistantConversationOut[], query = "tab=conversations") => {
    nav.query = query;
    api.listAssistantConversations.mockImplementation(async ({ view }: { view?: string } = {}) =>
      rows.filter((c) => (view === "simulator" ? c.channel === "simulator" : c.channel === "whatsapp")),
    );
    api.getAssistantConversation.mockImplementation(async (id: string) => rows.find((c) => c.id === id) ?? chat);
    const user = userEvent.setup();
    render(<MusicianAssistantView />);
    await screen.findByLabelText("Buscar por nombre, número o @usuario");
    return user;
  };
  const filter = (name: RegExp) =>
    within(screen.getByRole("group", { name: "Filtrar conversaciones" })).getByRole("button", { name });

  it("separa clientes, bloqueados y pruebas, y busca por nombre", async () => {
    const user = await open([
      row({}),
      row({ id: "c-2", client_name: "Mamá", is_blocked: true }),
      row({ id: "c-3", client_name: "Luis", client_phone: "911222333" }),
      row({ id: "s-1", client_name: "Prueba", channel: "simulator" }),
    ]);
    expect(screen.getByRole("button", { name: /Rosa/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mamá/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Prueba")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Buscar por nombre, número o @usuario"), "lui");
    expect(screen.queryByRole("button", { name: /Rosa/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Luis/ })).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Buscar por nombre, número o @usuario"));
    await user.click(filter(/Bloqueadas/));
    expect(await screen.findByRole("button", { name: /Mamá/ })).toBeInTheDocument();
  });

  it("al abrir un chat sin leer lo marca como leído", async () => {
    const user = await open([row({ is_unread: true })]);
    expect(api.bulkAssistantConversations).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Rosa/ }));
    await waitFor(() => expect(api.bulkAssistantConversations).toHaveBeenCalledWith(["c-1"], "read"));
    expect(screen.queryByText("Sin leer", { selector: ".sr-only" })).not.toBeInTheDocument();
  });

  it("eliminar pide confirmación, aclara que no borra WhatsApp y quita el chat", async () => {
    const user = await open([row({})], "id=c-1");
    await user.click(await screen.findByRole("button", { name: "Más acciones del chat" }));
    await user.click(await screen.findByRole("menuitem", { name: "Eliminar chat" }));
    expect(await screen.findByText(/no de tu WhatsApp/)).toBeInTheDocument();
    expect(api.bulkAssistantConversations).not.toHaveBeenCalledWith(["c-1"], "delete");
    await user.click(screen.getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(api.bulkAssistantConversations).toHaveBeenCalledWith(["c-1"], "delete"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Rosa/, hidden: true })).not.toBeInTheDocument());
  });

  it("archiva varios chats a la vez y ofrece deshacer", async () => {
    const user = await open([row({}), row({ id: "c-3", client_name: "Luis" })]);
    await user.click(screen.getByRole("button", { name: "Elegir" }));
    await user.click(screen.getByRole("checkbox", { name: /Rosa/ }));
    await user.click(screen.getByRole("checkbox", { name: /Luis/ }));
    await user.click(screen.getByRole("button", { name: "Archivar elegidos" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Rosa/ })).not.toBeInTheDocument());
    expect(api.bulkAssistantConversations.mock.calls[0][1]).toBe("archive");
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "2 chats archivados", endContent: expect.anything() }));
  });

  it("bloquea a varias personas a la vez, con confirmación", async () => {
    const user = await open([row({}), row({ id: "c-3", client_name: null, client_phone: null, client_username: "luis.r", has_contact: true })]);
    await user.click(screen.getByRole("button", { name: "Elegir" }));
    await user.click(screen.getByRole("checkbox", { name: /Rosa/ }));
    await user.click(screen.getByRole("checkbox", { name: /@luis\.r/ }));
    await user.click(screen.getByRole("button", { name: /Bloquear elegidos/ }));
    expect(await screen.findByText(/¿Bloquear a 2 personas\?/)).toBeInTheDocument();
    expect(api.bulkAssistantConversations).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(api.bulkAssistantConversations).toHaveBeenCalledWith(["c-1", "c-3"], "block"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Rosa/, hidden: true })).not.toBeInTheDocument());
  });

  it("conserva lo escrito al cambiar de chat", async () => {
    const user = await open([row({}), row({ id: "c-3", client_name: "Luis" })], "id=c-1");
    await user.type(await screen.findByLabelText("Responder al cliente"), "Hola Rosa");
    await user.click(screen.getByRole("button", { name: /Luis/ }));
    expect(screen.getByLabelText("Responder al cliente")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: /Rosa/ }));
    expect(screen.getByLabelText("Responder al cliente")).toHaveValue("Hola Rosa");
  });

  it("el estado general dice la verdad cuando WhatsApp no está conectado o el perfil no está publicado", async () => {
    api.getWhatsAppChannel.mockResolvedValue({ ...channel, phone_number_id: null });
    await open([row({})]);
    expect(screen.getByText("Falta conectar WhatsApp")).toBeInTheDocument();
  });
});
