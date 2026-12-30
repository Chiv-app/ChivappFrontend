import { useState } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AssistantConversationOut,
  AssistantMessageItem,
  AssistantKnowledgeEntry,
  MusicianAssistantConfigOut,
  MusicianWhatsAppChannelOut,
} from "@/lib/assistant";
import AssistantMessageTools from "./message-trace";
import AssistantPendingTab from "./pending-tab";
import AssistantVersionsTab from "./versions-tab";
import AssistantFlowTab from "./flow-tab";
import AssistantKnowledgeTab from "./knowledge-tab";
import BlockedList, { type BlockedContacts } from "./blocked-list";
import { ConversationDetail } from "./conversation-detail";
import { conversationAiState } from "./conversation-status";
import {
  EMPTY_KNOWLEDGE,
  draftFromConfig,
  type KnowledgeDraft,
  type TrainingDraft,
} from "./training-draft";

const api = vi.hoisted(() => ({
  createAssistantKnowledge: vi.fn(),
  listAssistantKnowledge: vi.fn(),
  updateAssistantKnowledge: vi.fn(),
  deleteAssistantKnowledge: vi.fn(),
  answerAssistantPending: vi.fn(),
  dismissAssistantPending: vi.fn(),
  listAssistantVersions: vi.fn(),
  restoreAssistantVersion: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/lib/assistant", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/assistant")>();
  return { ...actual, ...api };
});

vi.mock("@/lib/cancellation-policy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cancellation-policy")>();
  return { ...actual, fetchCancellationPolicy: vi.fn().mockResolvedValue(actual.DEFAULT_CANCELLATION_POLICY) };
});

vi.mock("@heroui/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@heroui/react")>();
  return { ...actual, addToast: toast };
});

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toast.mockReset();
});

const PROFILE = "11111111-1111-4111-8111-111111111111";
const CONTRACT_DETAIL =
  "El pago y la cancelación los define tu contrato; el asistente ya responde desde ahí.";

function assistantMessage(overrides: Partial<AssistantMessageItem> = {}): AssistantMessageItem {
  return {
    id: "m2",
    sender: "assistant",
    text: "Tenemos libre ese día. Son S/ 450.00.",
    created_at: "2026-11-16T10:00:00Z",
    trace: {
      engine: "agent",
      tools: ["check_availability", "quote"],
      knowledge: [
        { source: "contract", ref: "payment", score: 0.9 },
        { source: "faq", ref: "22222222-2222-4222-8222-222222222222", score: 0.7 },
      ],
      rounds: 2,
      ms: 900,
    },
    ...overrides,
  };
}

describe("«¿Por qué respondió esto?» y «Enseñarle esta respuesta»", () => {
  it("no muestra nada si el mensaje no trae trace (motor por reglas)", () => {
    const { container } = render(
      <AssistantMessageTools
        message={assistantMessage({ trace: null })}
        previousClientText="Hola"
        profileId={PROFILE}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("explica las herramientas y las fuentes con etiquetas legibles", async () => {
    const user = userEvent.setup();
    render(
      <AssistantMessageTools
        message={assistantMessage()}
        previousClientText="¿Tocan el sábado?"
        profileId={PROFILE}
      />,
    );

    await user.click(screen.getByRole("button", { name: "¿Por qué respondió esto?" }));

    expect(screen.getByText("Revisó tu agenda")).toBeInTheDocument();
    expect(screen.getByText("Calculó el precio con tus reglas")).toBeInTheDocument();
    expect(screen.getByText("Tu contrato")).toBeInTheDocument();
    expect(screen.getByText("Respuesta que le enseñaste")).toBeInTheDocument();
    // Un identificador interno no se muestra al músico.
    expect(screen.queryByText(/22222222/)).not.toBeInTheDocument();
  });

  it("enseña la respuesta usando el mensaje anterior del cliente como pregunta", async () => {
    const user = userEvent.setup();
    api.createAssistantKnowledge.mockResolvedValue({ id: "k-1" });
    render(
      <AssistantMessageTools
        message={assistantMessage()}
        previousClientText="¿Tocan el sábado?"
        profileId={PROFILE}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Enseñarle esta respuesta" }));
    await user.click(screen.getByRole("button", { name: "Guardar respuesta" }));

    await waitFor(() =>
      expect(api.createAssistantKnowledge).toHaveBeenCalledWith(
        {
          question: "¿Tocan el sábado?",
          answer: "Tenemos libre ese día. Son S/ 450.00.",
          source: "conversacion",
        },
        PROFILE,
      ),
    );
  });

  it("muestra el motivo del 422 tal cual", async () => {
    const user = userEvent.setup();
    api.createAssistantKnowledge.mockRejectedValue(new Error(CONTRACT_DETAIL));
    render(
      <AssistantMessageTools
        message={assistantMessage()}
        previousClientText="¿Piden anticipo?"
        profileId={null}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Enseñarle esta respuesta" }));
    await user.click(screen.getByRole("button", { name: "Guardar respuesta" }));

    expect(await screen.findByText(CONTRACT_DETAIL)).toBeInTheDocument();
  });
});

describe("Pendientes", () => {
  const conversation = {
    id: "c-1",
    profile_id: PROFILE,
    channel: "whatsapp",
    status: "needs_musician",
    escalation_reason: "Evento fuera de tus zonas de cobertura",
    client_name: "Diego Paredes",
    extracted_data: {},
    messages: [{ id: "m1", sender: "client", text: "¿Tocan en Huancayo?", created_at: "2026-11-16T10:00:00Z" }],
    last_message_at: "2026-11-16T10:00:00Z",
    created_at: "2026-11-16T10:00:00Z",
  } as AssistantConversationOut;
  const pending = {
    id: "q-1",
    question: "¿Pueden tocar en la playa?",
    context: "Queremos algo en la playa",
    asked_count: 3,
    status: "open",
  };

  it("muestra un estado vacío amable", () => {
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[]}
        onPendingResolved={vi.fn()}
        onOpenConversation={vi.fn()}
      />,
    );
    expect(screen.getByText("No tienes nada pendiente")).toBeInTheDocument();
  });

  it("abre la conversación elegida", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[conversation]}
        pending={[]}
        onPendingResolved={vi.fn()}
        onOpenConversation={onOpen}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Abrir conversación" }));
    expect(onOpen).toHaveBeenCalledWith("c-1");
  });

  it("guarda y enseña la respuesta de una duda", async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    api.answerAssistantPending.mockResolvedValue({ id: "k-1" });
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[pending]}
        onPendingResolved={onResolved}
        onOpenConversation={vi.fn()}
      />,
    );

    expect(screen.getByText("Preguntaron 3 veces")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Tu respuesta"), "Sí, con sonido propio.");
    await user.click(screen.getByRole("button", { name: "Solo enseñar" }));

    await waitFor(() =>
      expect(api.answerAssistantPending).toHaveBeenCalledWith("q-1", "Sí, con sonido propio.", PROFILE, {
        replyToClient: false,
      }),
    );
    expect(onResolved).toHaveBeenCalledWith("q-1");
  });

  it("responde al cliente y enseña en un solo paso, con acceso al chat", async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    const onOpen = vi.fn();
    api.answerAssistantPending.mockResolvedValue({ id: "k-1", clients_sent: 1, clients_failed: 0 });
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[
          {
            ...pending,
            clients: [{ conversation_id: "c-9", client_name: "Rosa", channel: "whatsapp", can_reply: true }],
          },
        ]}
        onPendingResolved={onResolved}
        onOpenConversation={onOpen}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Ver chat de Rosa" }));
    expect(onOpen).toHaveBeenCalledWith("c-9");
    await user.type(screen.getByLabelText("Tu respuesta"), "Sí, con sonido propio.");
    await user.click(screen.getByRole("button", { name: "Responder al cliente y enseñar" }));

    await waitFor(() =>
      expect(api.answerAssistantPending).toHaveBeenCalledWith("q-1", "Sí, con sonido propio.", PROFILE, {
        replyToClient: true,
      }),
    );
    expect(onResolved).toHaveBeenCalledWith("q-1");
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Respuesta enviada y aprendida" }));
  });

  it("con las 24 horas vencidas lo explica y solo deja enseñar", () => {
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[
          {
            ...pending,
            clients: [{ conversation_id: "c-9", client_name: "Rosa", channel: "whatsapp", can_reply: false }],
          },
        ]}
        onPendingResolved={vi.fn()}
        onOpenConversation={vi.fn()}
      />,
    );

    expect(screen.getByText(/hasta 24 horas después/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Responder al cliente y enseñar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Solo enseñar" })).toBeInTheDocument();
  });

  it("muestra el motivo del 422 y no quita la duda", async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    api.answerAssistantPending.mockRejectedValue(new Error(CONTRACT_DETAIL));
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[pending]}
        onPendingResolved={onResolved}
        onOpenConversation={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("Tu respuesta"), "La mitad por adelantado.");
    await user.click(screen.getByRole("button", { name: "Solo enseñar" }));

    expect(await screen.findByText(CONTRACT_DETAIL)).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();
  });

  it("descarta una duda que no hay que responder", async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    api.dismissAssistantPending.mockResolvedValue(undefined);
    render(
      <AssistantPendingTab
        profileId={PROFILE}
        conversations={[]}
        pending={[pending]}
        onPendingResolved={onResolved}
        onOpenConversation={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "No es algo que deba responder" }));

    await waitFor(() => expect(api.dismissAssistantPending).toHaveBeenCalledWith("q-1", PROFILE));
    expect(onResolved).toHaveBeenCalledWith("q-1");
  });
});

describe("Versiones", () => {
  const versions = [
    { number: 3, label: "Ajustaste precios", created_at: "2026-11-10T10:00:00Z", package_count: 2, tone: "cercano", is_current: true },
    { number: 2, label: "Primera versión", created_at: "2026-11-01T10:00:00Z", package_count: 1, tone: "formal", is_current: false },
  ];

  it("marca la versión en uso y pide confirmación dentro de la página antes de restaurar", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm");
    const onRestored = vi.fn().mockResolvedValue(undefined);
    api.listAssistantVersions.mockResolvedValue(versions);
    api.restoreAssistantVersion.mockResolvedValue({ number: 4 });
    render(<AssistantVersionsTab profileId={PROFILE} onRestored={onRestored} />);

    expect(await screen.findByText("En uso")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Restaurar" })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Restaurar" }));
    expect(api.restoreAssistantVersion).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sí, restaurar" }));

    await waitFor(() => expect(api.restoreAssistantVersion).toHaveBeenCalledWith(2, PROFILE));
    expect(onRestored).toHaveBeenCalledWith(2);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});

describe("Cómo atiende", () => {
  const config = {
    id: PROFILE,
    profile_id: PROFILE,
    enabled: true,
    packages: [],
    zone_surcharges: [],
    night_surcharge_amount: 0,
    night_surcharge_start_hour: 23,
    special_date_surcharge_percent: 0,
    max_discount_amount: 0,
    max_discount_percent: 0,
    escalation_rules: { big_event_on: false, big_event_guests: 100, special_date_on: false, unknown_question_on: true },
    updated_at: "",
  } as MusicianAssistantConfigOut;
  const channel = {
    is_active: true,
    ignore_ensemble_members: false,
    auto_pause_on_human_reply: true,
    ignored_phones: ["999000111"],
  } as unknown as MusicianWhatsAppChannelOut;

  function Harness({ onChannelChange = vi.fn().mockResolvedValue(undefined), onDraft = vi.fn() }) {
    const [draft, setDraft] = useState<TrainingDraft>(() => draftFromConfig(config));
    return (
      <AssistantFlowTab
        draft={draft}
        onChange={(patch) => {
          onDraft(patch);
          setDraft((d) => ({ ...d, ...patch }));
        }}
        channel={channel}
        onChannelChange={onChannelChange}
        onGoTo={vi.fn()}
      />
    );
  }

  it("un interruptor de protección usa el mismo cliente del canal de WhatsApp", async () => {
    const user = userEvent.setup();
    const onChannelChange = vi.fn().mockResolvedValue(undefined);
    render(<Harness onChannelChange={onChannelChange} />);

    await user.click(screen.getByRole("switch", { name: /Pausar cuando envío un mensaje/ }));

    expect(onChannelChange).toHaveBeenCalledWith({ auto_pause_on_human_reply: false });
  });

  it("ya no existe el filtro de chats personales", () => {
    render(<Harness />);
    expect(screen.queryByText(/personales|familia/i)).not.toBeInTheDocument();
  });

  it("«fuera de cobertura» está siempre activo y bloqueado", () => {
    render(<Harness />);
    const locked = screen.getByRole("switch", { name: /fuera de tus zonas de cobertura/ });
    expect(locked).toBeChecked();
    expect(locked).toBeDisabled();
  });

  it("los avisos van al borrador común y avisan si los invitados están fuera de rango", async () => {
    const user = userEvent.setup();
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);

    await user.click(screen.getByRole("switch", { name: /Evento grande/ }));
    expect(onDraft).toHaveBeenCalledWith({
      escalation_rules: expect.objectContaining({ big_event_on: true }),
    });
    const guests = screen.getByLabelText("Número de invitados que activa el aviso");
    await user.clear(guests);
    await user.type(guests, "5");
    expect(screen.getByText("Entre 10 y 5000")).toBeInTheDocument();
  });
});

describe("Lo que sabe", () => {
  function Harness({
    entries = [],
    errors = {},
    onDraft = () => undefined,
  }: {
    entries?: AssistantKnowledgeEntry[];
    errors?: Record<string, string>;
    onDraft?: (draft: KnowledgeDraft) => void;
  }) {
    const [knowledge, setKnowledge] = useState<KnowledgeDraft>(EMPTY_KNOWLEDGE);
    return (
      <AssistantKnowledgeTab
        training={{
          profileId: PROFILE,
          knowledge,
          setKnowledge: (update) =>
            setKnowledge((k) => {
              const next = update(k);
              onDraft(next);
              return next;
            }),
          entries,
          entriesError: null,
          opErrors: errors,
          removeEntry: vi.fn(),
          reloadEntries: vi.fn(),
        }}
      />
    );
  }

  it("muestra junto al formulario el motivo por el que no se guardó", () => {
    render(<Harness errors={{ form: CONTRACT_DETAIL }} />);
    expect(screen.getByText(CONTRACT_DETAIL)).toBeInTheDocument();
  });

  it("la entrevista conserva lo escrito al avanzar y no guarda por su cuenta", async () => {
    const user = userEvent.setup();
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);

    expect(screen.getByText("Pregunta 1 de 4")).toBeInTheDocument();
    await user.type(screen.getByLabelText("¿Pueden pedir canciones especiales?"), "Sí, hasta 3.");
    await user.click(screen.getByRole("button", { name: "Siguiente pregunta" }));
    expect(screen.getByText("Pregunta 2 de 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pregunta anterior" }));

    expect(screen.getByLabelText("¿Pueden pedir canciones especiales?")).toHaveValue("Sí, hasta 3.");
    expect(api.createAssistantKnowledge).not.toHaveBeenCalled();
    expect(onDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({
        interview: { "¿Pueden pedir canciones especiales?": "Sí, hasta 3." },
      }),
    );
  });

  it("«Saltar» pasa a la siguiente pregunta", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Saltar" }));
    expect(screen.getByText("Pregunta 2 de 4")).toBeInTheDocument();
  });

  it("una plantilla propone respuestas que se pueden desmarcar y no se repiten", async () => {
    const user = userEvent.setup();
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);

    await user.click(screen.getByRole("button", { name: "DJ" }));
    await user.click(screen.getByRole("button", { name: "DJ" }));

    expect(screen.getByText("4 por guardar")).toBeInTheDocument();
    await user.click(screen.getAllByRole("checkbox")[0]);
    expect(screen.getByText("3 por guardar")).toBeInTheDocument();
  });
});

describe("Personas bloqueadas", () => {
  function Harness({ initial, onSave }: { initial: BlockedContacts; onSave: (b: BlockedContacts) => void }) {
    const [blocked, setBlocked] = useState(initial);
    return (
      <BlockedList
        blocked={blocked}
        onSave={async (next) => {
          onSave(next);
          setBlocked(next);
          return true;
        }}
      />
    );
  }

  it("agrega un número con nombre, sin el 51, y lo quita", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness initial={{ phones: [], labels: {} }} onSave={onSave} />);
    expect(screen.getByText(/tu asistente responde a todos/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Número o @usuario"), "+51 999 000 111");
    await user.type(screen.getByLabelText("Nombre (opcional)"), "Mamá");
    await user.click(screen.getByRole("button", { name: "Bloquear" }));

    expect(onSave).toHaveBeenLastCalledWith({ phones: ["999000111"], labels: { "999000111": "Mamá" } });
    const list = await screen.findByRole("list", { name: "Personas bloqueadas" });
    expect(within(list).getByText("Mamá")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Quitar de bloqueados a Mamá" }));
    expect(onSave).toHaveBeenLastCalledWith({ phones: [], labels: {} });
  });

  it("agrega por @usuario y nunca enseña el identificador de Meta", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <Harness
        initial={{ phones: ["PE.13491208655302741918", "PE.555"], labels: { "PE.555": "Ana (@ana.lopez)" } }}
        onSave={onSave}
      />,
    );
    expect(screen.getByText("Cliente de WhatsApp")).toBeInTheDocument();
    expect(screen.getByText("Ana (@ana.lopez)")).toBeInTheDocument();
    expect(screen.queryByText(/PE\./)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Número o @usuario"), "@Maria.Lopez");
    await user.click(screen.getByRole("button", { name: "Bloquear" }));
    expect(onSave.mock.lastCall?.[0].phones).toContain("@maria.lopez");
  });

  it("no guarda un número inválido", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness initial={{ phones: [], labels: {} }} onSave={onSave} />);
    await user.type(screen.getByLabelText("Número o @usuario"), "123");
    await user.click(screen.getByRole("button", { name: "Bloquear" }));
    expect(screen.getByText(/Escribe un número válido/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("Estado de la IA en cada chat", () => {
  const chat = (overrides: Partial<AssistantConversationOut> = {}) =>
    ({
      id: "c-1",
      channel: "whatsapp",
      status: "bot_active",
      client_name: "Rosa",
      client_phone: "999000111",
      extracted_data: {},
      messages: [],
      can_reply: true,
      last_message_at: "2026-12-23T10:00:00Z",
      created_at: "2026-12-23T10:00:00Z",
      ...overrides,
    }) as AssistantConversationOut;
  const now = Date.parse("2026-12-23T10:00:00Z");
  const detail = (conv: AssistantConversationOut, extra: { busyId?: string; resumingId?: string } = {}) => {
    const actions = {
      busyId: null,
      onToggleAi: vi.fn().mockResolvedValue(undefined),
      onBlock: vi.fn().mockResolvedValue(undefined),
      onUnblock: vi.fn().mockResolvedValue(undefined),
      onReply: vi.fn().mockResolvedValue(false),
      onResumeAi: vi.fn().mockResolvedValue(undefined),
      ...extra,
    };
    render(<ConversationDetail conv={conv} aiOff={false} fallbackProfileName="Los Test" actions={actions} />);
    return actions;
  };

  it.each([
    [{ status: "bot_active" }, "IA activa", true],
    [{ status: "link_sent" }, "IA activa", true],
    [{ status: "needs_musician" }, "Te necesita", false],
    [{ status: "paused_by_musician" }, "IA en pausa", false],
    [{ status: "paused_by_musician", paused_until: "2026-12-23T09:59:00Z" }, "IA activa", true],
    [{ status: "ignored_personal", is_blocked: true }, "Bloqueado", false],
    [{ status: "ignored_personal", is_blocked: false }, "Integrante", false],
  ])("%o se muestra como «%s»", (overrides, label, active) => {
    const state = conversationAiState(chat(overrides), false, now);
    expect(state.label).toBe(label);
    expect(state.active).toBe(active);
  });

  it("la pausa temporal dice hasta qué hora y el interruptor general se refleja", () => {
    const paused = chat({ status: "paused_by_musician", paused_until: "2026-12-23T10:10:00Z" });
    expect(conversationAiState(paused, false, now).label).toMatch(/^En pausa hasta las/);
    expect(conversationAiState(chat(), true, now).label).toBe("IA apagada");
  });

  it("con el enlace enviado el botón pausa; tras derivar, reactiva", async () => {
    const user = userEvent.setup();
    const actions = detail(chat({ status: "link_sent" }));
    await user.click(screen.getByRole("button", { name: "Pausar IA aquí" }));
    expect(actions.onToggleAi).toHaveBeenCalled();
  });

  it("con la IA apagada en general lo explica y deja encenderla desde el chat", async () => {
    const user = userEvent.setup();
    const onTurnOnAi = vi.fn();
    const actions = { busyId: null, onToggleAi: vi.fn(), onBlock: vi.fn(), onUnblock: vi.fn(), onReply: vi.fn(), onTurnOnAi };
    render(<ConversationDetail conv={chat()} aiOff fallbackProfileName="Los Test" actions={actions} />);
    expect(screen.getByText(/apagada para todos tus chats/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pausar IA|Reactivar IA/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Encender IA" }));
    expect(onTurnOnAi).toHaveBeenCalled();
  });

  it("bloquear y eliminar se leen también con el mouse encima", async () => {
    const user = userEvent.setup();
    detail(chat());
    await user.click(screen.getByRole("button", { name: "Más acciones del chat" }));
    const block = await screen.findByRole("menuitem", { name: "Bloquear" });
    // Sin el fondo rojo sólido de HeroUI: el texto rojo encima no se leía.
    expect(block.className).toContain("data-[hover=true]:bg-danger/10");
    expect(block.className.split(" ")).not.toContain("data-[hover=true]:bg-danger");
  });

  it("un chat derivado ofrece «Reactivar IA» y explica que calla", () => {
    detail(chat({ status: "needs_musician", unanswered: true }));
    expect(screen.getByRole("button", { name: "Reactivar IA" })).toBeInTheDocument();
    expect(screen.getByText(/no escribirá más aquí/)).toBeInTheDocument();
    expect(screen.getByText(/está sin responder/)).toBeInTheDocument();
  });

  const said = (...senders: ("client" | "assistant" | "musician")[]) =>
    senders.map((sender, i) => ({
      id: `m-${i}`,
      sender,
      text: `Mensaje ${i}`,
      media_type: "text" as const,
      created_at: "2026-12-23T10:00:00Z",
    }));

  it("al reactivar se elige si la IA responde ahora o espera", async () => {
    const user = userEvent.setup();
    const paused = chat({ status: "paused_by_musician", messages: said("assistant", "musician", "client") });
    const actions = detail(paused);
    await user.click(screen.getByRole("button", { name: "Reactivar IA" }));
    await user.click(await screen.findByRole("menuitem", { name: /Que responda ahora/ }));
    expect(actions.onResumeAi).toHaveBeenCalledWith(paused);
    expect(actions.onToggleAi).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Reactivar IA" }));
    await user.click(await screen.findByRole("menuitem", { name: /Esperar al próximo mensaje/ }));
    expect(actions.onToggleAi).toHaveBeenCalledWith(paused);
  });

  it.each([
    ["lo último que recibió el cliente fue de la IA", { messages: said("client", "assistant") }],
    ["WhatsApp ya no deja escribirle", { messages: said("client"), can_reply: false }],
  ])("si %s, solo reactiva", async (_case, overrides) => {
    const user = userEvent.setup();
    const actions = detail(chat({ status: "paused_by_musician", ...overrides }));
    await user.click(screen.getByRole("button", { name: "Reactivar IA" }));
    expect(actions.onToggleAi).toHaveBeenCalled();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });

  it("con la IA activa y un mensaje sin responder, un botón la hace responder", async () => {
    const user = userEvent.setup();
    const actions = detail(chat({ unanswered: true, messages: said("client") }));
    await user.click(screen.getByRole("button", { name: "Que la IA responda" }));
    expect(actions.onResumeAi).toHaveBeenCalled();
  });

  it("si lo último lo escribió el músico, puede pedirle que siga desde el menú", async () => {
    const user = userEvent.setup();
    const actions = detail(chat({ messages: said("client", "musician") }));
    await user.click(screen.getByRole("button", { name: "Más acciones del chat" }));
    await user.click(await screen.findByRole("menuitem", { name: "Que la IA siga la conversación" }));
    expect(actions.onResumeAi).toHaveBeenCalled();
  });

  it("mientras prepara la respuesta lo dice y no deja pedirla otra vez", () => {
    detail(chat({ unanswered: true, messages: said("client") }), { busyId: "c-1", resumingId: "c-1" });
    expect(screen.getByText(/está leyendo la conversación/)).toHaveAttribute("role", "status");
    expect(screen.queryByRole("button", { name: "Que la IA responda" })).not.toBeInTheDocument();
  });

  it("muestra las fotos y videos que envió la IA y cuál no salió", () => {
    const [message] = said("assistant");
    detail(
      chat({
        messages: [
          {
            ...message,
            attachments: [
              { type: "image", url: "/uploads/a.jpg" },
              { type: "image", url: "/uploads/b.webp", delivery: "failed" },
              { type: "video", url: "https://youtu.be/dQw4w9WgXcQ", title: "Cielito lindo" },
            ],
          },
        ],
      }),
    );
    const list = screen.getByRole("list", { name: "Fotos y videos enviados" });
    expect(list.querySelectorAll("img")).toHaveLength(3);
    expect(screen.getByRole("link", { name: /^Foto 2, no se envió/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Cielito lindo/ })).toHaveAttribute("href", "https://youtu.be/dQw4w9WgXcQ");
  });

  it("bloquea y desbloquea desde el chat", async () => {
    const user = userEvent.setup();
    const actions = detail(chat({ is_blocked: true, status: "ignored_personal" }));
    expect(screen.queryByRole("button", { name: /Reactivar IA|Pausar IA/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Desbloquear" }));
    expect(actions.onUnblock).toHaveBeenCalled();
  });

  it("a quien no muestra su número también se le responde y se le puede bloquear", async () => {
    const user = userEvent.setup();
    const actions = detail(chat({ client_phone: null, client_username: "rosa.p", has_contact: true }));
    expect(screen.getByText(/@rosa\.p · No muestra su número/)).toBeInTheDocument();
    expect(screen.getByLabelText("Responder al cliente")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "WhatsApp" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Más acciones del chat" }));
    await user.click(await screen.findByRole("menuitem", { name: "Bloquear" }));
    expect(actions.onBlock).toHaveBeenCalled();
  });

  it("si el envío falla no se pierde lo escrito; con 24 horas vencidas no deja escribir", async () => {
    const user = userEvent.setup();
    const actions = detail(chat());
    await user.type(screen.getByLabelText("Responder al cliente"), "Hola Rosa");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(actions.onReply).toHaveBeenCalled();
    expect(screen.getByLabelText("Responder al cliente")).toHaveValue("Hola Rosa");
  });

  it("con las 24 horas vencidas lo dice y no muestra el campo", () => {
    detail(chat({ can_reply: false }));
    expect(screen.getByText(/más de 24 horas/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Responder al cliente")).not.toBeInTheDocument();
  });

  it("marca los mensajes que WhatsApp no entregó", () => {
    detail(
      chat({
        messages: [
          { id: "m1", sender: "assistant", text: "Hola", created_at: "2026-12-23T10:00:00Z", delivery: "failed" },
        ],
      }),
    );
    expect(screen.getByText("No se entregó al cliente")).toBeInTheDocument();
  });
});
