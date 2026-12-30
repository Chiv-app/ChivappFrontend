import { AI_RESUME_TIMEOUT_MS, apiFetch } from "./api";

export type AssistantTone = "cercano" | "formal" | "breve";

export type AssistantEscalationRules = {
  big_event_on: boolean;
  /** Entre 10 y 5000 invitados. */
  big_event_guests: number;
  special_date_on: boolean;
  unknown_question_on: boolean;
};

export type AssistantSpecialDateAction = "quote" | "handoff" | "closed";
export type AssistantSurchargeKind = "general" | "none" | "percent" | "amount";

/** Fecha especial: una conocida (`holiday`) que el músico ajustó, o un día o rango suyo. */
export type AssistantSpecialDate = {
  id: string;
  name: string;
  holiday?: string | null;
  /** "AAAA-MM-DD" */
  start_date?: string | null;
  end_date?: string | null;
  yearly: boolean;
  action: AssistantSpecialDateAction;
  surcharge_kind: AssistantSurchargeKind;
  surcharge_value: number;
  note?: string | null;
};

export type AssistantPathAction = "auto" | "message" | "link" | "call" | "callback" | "handoff";
export type AssistantPathStepKey = "start" | "price" | "discount" | "booking" | "call";
export type AssistantPathStep = {
  action: AssistantPathAction;
  message?: string | null;
  url?: string | null;
};
export type AssistantPathCase = AssistantPathStep & { id: string; when: string };

/** Qué hace el asistente en cada momento de la conversación. */
export type AssistantReplyPath = {
  steps: Record<AssistantPathStepKey, AssistantPathStep>;
  cases: AssistantPathCase[];
  phone?: string | null;
  /** "HH:MM" */
  call_from: string;
  call_to: string;
};

export type AssistantNegotiationRules = {
  stepped_discount: boolean;
  offer_extra_before_discount: boolean;
  extra_offer_text: string;
  weekday_only_discount: boolean;
  require_same_day_booking: boolean;
};

export type AssistantCoverageRing = {
  radius_km: number;
  surcharge: number;
  label?: string | null;
};

export type AssistantPackageItem = {
  id: string;
  name: string;
  members_count: number;
  duration_hours: number;
  price: number;
  description?: string | null;
};

export type AssistantZoneSurchargeItem = {
  zone: string;
  surcharge: number;
  distance_km?: number | null;
};

export type MusicianAssistantConfigOut = {
  id: string;
  profile_id: string;
  profile_stage_name?: string | null;
  profile_type?: string | null;
  profile_city?: string | null;
  /** false: el perfil no está publicado y el asistente no atiende a clientes. */
  profile_published?: boolean;
  enabled: boolean;
  greeting_message?: string | null;
  packages: AssistantPackageItem[];
  additional_hour_price?: number | null;
  zone_surcharges: AssistantZoneSurchargeItem[];
  per_km_rate?: number | null;
  night_surcharge_amount: number;
  night_surcharge_start_hour: number;
  special_date_surcharge_percent: number;
  max_discount_amount: number;
  max_discount_percent: number;
  custom_instructions?: string | null;
  /** Cómo suena al redactar. Opcional: un servidor anterior no lo manda. */
  tone?: AssistantTone;
  /** Mensajes del propio músico que el asistente imita (máx. 10, cada uno de hasta 300 caracteres). */
  voice_examples?: string[];
  /** Cuándo el asistente se detiene y te pasa la conversación. */
  escalation_rules?: AssistantEscalationRules;
  negotiation_rules?: AssistantNegotiationRules;
  coverage_center_lat?: number | null;
  coverage_center_lng?: number | null;
  coverage_rings?: AssistantCoverageRing[];
  special_dates?: AssistantSpecialDate[];
  reply_path?: AssistantReplyPath;
  /** Teléfono de su cuenta, para proponérselo; no se comparte hasta que lo guarde en su camino. */
  contact_phone?: string | null;
  updated_at: string;
};

export type MusicianAssistantConfigUpdate = {
  enabled?: boolean;
  greeting_message?: string | null;
  packages?: AssistantPackageItem[];
  additional_hour_price?: number | null;
  zone_surcharges?: AssistantZoneSurchargeItem[];
  per_km_rate?: number | null;
  night_surcharge_amount?: number;
  night_surcharge_start_hour?: number;
  special_date_surcharge_percent?: number;
  max_discount_amount?: number;
  max_discount_percent?: number;
  custom_instructions?: string | null;
  // Opcionales: si no se envían, el servidor conserva lo que ya tenía.
  tone?: AssistantTone;
  voice_examples?: string[];
  escalation_rules?: AssistantEscalationRules;
  negotiation_rules?: AssistantNegotiationRules;
  coverage_center_lat?: number | null;
  coverage_center_lng?: number | null;
  coverage_rings?: AssistantCoverageRing[];
  special_dates?: AssistantSpecialDate[];
  reply_path?: AssistantReplyPath;
  /** `updated_at` con el que se empezó a editar: si otra pestaña guardó después, el servidor responde 409. */
  base_updated_at?: string;
};

export type MusicianWhatsAppChannelOut = {
  id: string;
  user_id: string;
  phone_number_id?: string | null;
  waba_id?: string | null;
  display_phone?: string | null;
  has_access_token: boolean;
  webhook_verify_token?: string | null;
  webhook_url: string;
  is_active: boolean;
  auto_pause_on_human_reply: boolean;
  ignore_ensemble_members: boolean;
  /** Los únicos números a los que el asistente no responde (9 dígitos, sin el 51). */
  ignored_phones: string[];
  ignored_contact_labels?: Record<string, string>;
  /** Meta rechazó el acceso: hay que volver a conectar el número. */
  needs_reconnect?: boolean;
  last_error_message?: string | null;
  last_error_at?: string | null;
  /** App de Meta y configuración de Embedded Signup (para el botón "Conectar WhatsApp"). */
  meta_app_id?: string | null;
  embedded_signup_config_id?: string | null;
  embedded_signup_available: boolean;
  connected_at?: string | null;
  updated_at: string;
};

export type MusicianWhatsAppChannelUpdate = {
  phone_number_id?: string | null;
  waba_id?: string | null;
  display_phone?: string | null;
  access_token?: string | null;
  is_active?: boolean;
  auto_pause_on_human_reply?: boolean;
  ignore_ensemble_members?: boolean;
  ignored_phones?: string[];
  ignored_contact_labels?: Record<string, string>;
};

export type AssistantTraceKnowledge = {
  /** "contract" | "policy" | "profile" | "package" | "faq" */
  source: string;
  ref: string;
  score: number;
};

/** Cómo respondió el asistente. Ausente o null cuando contestó el motor por reglas. */
export type AssistantTrace = {
  engine: "agent" | string;
  tools: string[];
  knowledge: AssistantTraceKnowledge[];
  rounds: number;
  ms: number;
};

/** Foto o video del perfil que la IA le envió al cliente. */
export type AssistantAttachment = {
  type: "image" | "video";
  url: string;
  title?: string | null;
  /** "failed": no salió por WhatsApp. */
  delivery?: "failed" | null;
};

export type AssistantMessageItem = {
  id: string;
  sender: "client" | "assistant" | "musician" | string;
  text: string;
  media_type?: "text" | "audio" | string;
  created_at: string;
  booking_link_token?: string | null;
  attachments?: AssistantAttachment[] | null;
  trace?: AssistantTrace | null;
  /** "failed": WhatsApp no aceptó el envío y el cliente no lo recibió. */
  delivery?: "failed" | null;
};

/** Filtros de la bandeja; los bloqueados y las pruebas van aparte de los clientes. */
export type AssistantConversationView =
  | "inbox"
  | "unread"
  | "needs"
  | "archived"
  | "blocked"
  | "simulator";

export type AssistantConversationCounts = Record<AssistantConversationView, number>;

export type AssistantBulkAction = "archive" | "unarchive" | "read" | "unread" | "block" | "delete";

export type AssistantBookingLinkStatus = "pending" | "paid" | "cancelled" | "expired";

export type AssistantConversationOut = {
  id: string;
  profile_id?: string | null;
  profile_stage_name?: string | null;
  channel: "whatsapp" | "simulator" | string;
  client_phone?: string | null;
  /** Nombre de usuario de WhatsApp, sin la @. Un cliente puede tenerlo y no mostrar su número. */
  client_username?: string | null;
  /** Se le puede responder y bloquear desde Chivapp. */
  has_contact?: boolean;
  client_name?: string | null;
  status: "bot_active" | "paused_by_musician" | "needs_musician" | "ignored_personal" | "completed" | string;
  /** Si la IA se pausó porque el músico escribió: cuándo vuelve sola (UTC). */
  paused_until?: string | null;
  /** La persona está en la lista de bloqueados del músico. */
  is_blocked?: boolean;
  /** El último mensaje del cliente sigue sin respuesta. */
  unanswered?: boolean;
  /** Hasta cuándo WhatsApp permite responderle (24 h desde su último mensaje). */
  reply_window_expires_at?: string | null;
  can_reply?: boolean;
  escalation_reason?: string | null;
  extracted_data: Record<string, unknown>;
  messages: AssistantMessageItem[];
  last_booking_link_id?: string | null;
  last_booking_link_token?: string | null;
  last_booking_link_url?: string | null;
  last_booking_link_status?: AssistantBookingLinkStatus | null;
  /** El cliente escribió después de la última vez que abriste el chat. */
  is_unread?: boolean;
  is_archived?: boolean;
  last_message_at: string;
  created_at: string;
};

export type AssistantSimulateChatResponse = {
  conversation: AssistantConversationOut;
  reply: string;
  calculated_price?: number | null;
  quote_summary?: string | null;
  booking_link_token?: string | null;
  booking_link_url?: string | null;
};

export type AssistantUsage = {
  ai_calls_used: number;
  ai_calls_limit: number;
  audio_used: number;
  audio_limit: number;
  sim_calls_used?: number;
  sim_calls_limit?: number;
  admin_paused?: boolean;
  admin_pause_reason?: string | null;
};

// --- Contrato real del backend (app/schemas/assistant.py) ---
// La pantalla trabaja con los tipos de arriba; las funciones de abajo traducen desde y hacia las respuestas del servidor.

type ServerConfig = Omit<MusicianAssistantConfigOut, "id" | "profile_stage_name" | "profile_city" | "updated_at"> & {
  updated_at?: string | null;
  stage_name?: string | null;
  location_city?: string | null;
};

type ServerWhatsAppChannel = {
  connected: boolean;
  phone_number_id?: string | null;
  waba_id?: string | null;
  display_phone_number?: string | null;
  has_access_token: boolean;
  is_active: boolean;
  auto_pause_on_human_reply: boolean;
  ignore_ensemble_members: boolean;
  ignored_phones: string[];
  ignored_contact_labels?: Record<string, string>;
  needs_reconnect?: boolean;
  last_error_message?: string | null;
  last_error_at?: string | null;
  webhook_url: string;
  verify_token?: string | null;
  meta_app_id?: string | null;
  embedded_signup_config_id?: string | null;
  embedded_signup_available?: boolean;
  connected_at?: string | null;
};

type ServerConversation = {
  id: string;
  profile_id?: string | null;
  profile_name?: string | null;
  channel: string;
  client_phone?: string | null;
  client_username?: string | null;
  has_contact?: boolean;
  client_name?: string | null;
  status: string;
  paused_until?: string | null;
  is_blocked?: boolean;
  unanswered?: boolean;
  reply_window_expires_at?: string | null;
  can_reply?: boolean;
  escalation_reason?: string | null;
  extracted_data: Record<string, unknown>;
  messages: AssistantMessageItem[];
  last_booking_link_token?: string | null;
  last_booking_link_status?: AssistantBookingLinkStatus | null;
  is_unread?: boolean;
  is_archived?: boolean;
  last_message_at?: string | null;
  created_at?: string | null;
};

type ServerTurn = {
  conversation_id: string;
  profile_id?: string | null;
  profile_name?: string | null;
  status: string;
  paused_until?: string | null;
  escalation_reason?: string | null;
  reply?: string | null;
  extracted_data: Record<string, unknown>;
  quote_breakdown?: { summary?: string } | null;
  booking_link_token?: string | null;
  booking_link_url?: string | null;
  messages: AssistantMessageItem[];
};

function payUrl(token?: string | null): string | null {
  if (!token) return null;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/p/${token}`;
}

function toConversation(row: ServerConversation): AssistantConversationOut {
  const now = new Date().toISOString();
  return {
    id: row.id,
    profile_id: row.profile_id ?? null,
    profile_stage_name: row.profile_name ?? null,
    channel: row.channel,
    client_phone: row.client_phone ?? null,
    client_username: row.client_username ?? null,
    has_contact: row.has_contact ?? Boolean(row.client_phone),
    client_name: row.client_name ?? null,
    status: row.status,
    paused_until: row.paused_until ?? null,
    is_blocked: row.is_blocked ?? false,
    unanswered: row.unanswered ?? false,
    reply_window_expires_at: row.reply_window_expires_at ?? null,
    can_reply: row.can_reply ?? true,
    escalation_reason: row.escalation_reason ?? null,
    extracted_data: row.extracted_data ?? {},
    messages: row.messages ?? [],
    last_booking_link_token: row.last_booking_link_token ?? null,
    last_booking_link_url: payUrl(row.last_booking_link_token),
    last_booking_link_status: row.last_booking_link_status ?? null,
    is_unread: row.is_unread ?? false,
    is_archived: row.is_archived ?? false,
    last_message_at: row.last_message_at ?? now,
    created_at: row.created_at ?? now,
  };
}

function toConfig(row: ServerConfig): MusicianAssistantConfigOut {
  return {
    ...row,
    id: row.profile_id,
    profile_stage_name: row.stage_name ?? null,
    profile_city: row.location_city ?? null,
    updated_at: row.updated_at ?? "",
  };
}

function toChannel(row: ServerWhatsAppChannel): MusicianWhatsAppChannelOut {
  return {
    id: "",
    user_id: "",
    phone_number_id: row.phone_number_id ?? null,
    waba_id: row.waba_id ?? null,
    display_phone: row.display_phone_number ?? null,
    has_access_token: row.has_access_token,
    webhook_verify_token: row.verify_token ?? null,
    webhook_url: row.webhook_url,
    is_active: row.is_active,
    auto_pause_on_human_reply: row.auto_pause_on_human_reply,
    ignore_ensemble_members: row.ignore_ensemble_members,
    ignored_phones: row.ignored_phones ?? [],
    ignored_contact_labels: row.ignored_contact_labels ?? {},
    needs_reconnect: row.needs_reconnect ?? false,
    last_error_message: row.last_error_message ?? null,
    last_error_at: row.last_error_at ?? null,
    meta_app_id: row.meta_app_id ?? null,
    embedded_signup_config_id: row.embedded_signup_config_id ?? null,
    embedded_signup_available: row.embedded_signup_available ?? false,
    connected_at: row.connected_at ?? null,
    updated_at: row.connected_at ?? "",
  };
}

export async function getAssistantUsage(): Promise<AssistantUsage> {
  return apiFetch<AssistantUsage>("/assistant/usage");
}

export async function getAssistantConfig(profileId?: string | null): Promise<MusicianAssistantConfigOut> {
  const qs = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
  return toConfig(await apiFetch<ServerConfig>(`/assistant/config${qs}`));
}

export async function updateAssistantConfig(
  payload: MusicianAssistantConfigUpdate,
  profileId?: string | null
): Promise<MusicianAssistantConfigOut> {
  const qs = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
  return toConfig(
    await apiFetch<ServerConfig>(`/assistant/config${qs}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    })
  );
}

export async function simulateAssistantChat(payload: {
  profile_id?: string | null;
  conversation_id?: string | null;
  message?: string | null;
  audio_base64?: string | null;
  audio_mime_type?: string | null;
  client_name?: string | null;
  client_phone?: string | null;
}): Promise<AssistantSimulateChatResponse> {
  // Con `conversation_id` null el servidor abre un chat nuevo.
  const turn = await apiFetch<ServerTurn>("/assistant/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const now = new Date().toISOString();
  const calculated = turn.extracted_data?.calculated_price;
  return {
    conversation: {
      id: turn.conversation_id,
      profile_id: turn.profile_id ?? null,
      profile_stage_name: turn.profile_name ?? null,
      channel: "simulator",
      status: turn.status,
      paused_until: turn.paused_until ?? null,
      escalation_reason: turn.escalation_reason ?? null,
      extracted_data: turn.extracted_data ?? {},
      messages: turn.messages ?? [],
      last_booking_link_token: turn.booking_link_token ?? null,
      last_booking_link_url: turn.booking_link_url ?? null,
      last_message_at: now,
      created_at: now,
    },
    reply: turn.reply ?? "",
    calculated_price: typeof calculated === "number" ? calculated : null,
    quote_summary: turn.quote_breakdown?.summary ?? null,
    booking_link_token: turn.booking_link_token ?? null,
    booking_link_url: turn.booking_link_url ?? null,
  };
}

export async function getWhatsAppChannel(): Promise<MusicianWhatsAppChannelOut> {
  return toChannel(await apiFetch<ServerWhatsAppChannel>("/assistant/whatsapp"));
}

/** Cierra "Conectar WhatsApp": el servidor cambia el código de Meta por el token y suscribe el número. */
export async function connectWhatsAppEmbeddedSignup(payload: {
  code: string;
  waba_id: string;
  phone_number_id?: string | null;
}): Promise<MusicianWhatsAppChannelOut> {
  return toChannel(
    await apiFetch<ServerWhatsAppChannel>("/assistant/whatsapp/embedded-signup", {
      method: "POST",
      body: JSON.stringify({
        code: payload.code,
        waba_id: payload.waba_id,
        phone_number_id: payload.phone_number_id ?? null,
      }),
    }),
  );
}

/** Desvincula el número: el servidor deja de recibir los mensajes de esa cuenta. */
export async function disconnectWhatsAppChannel(): Promise<MusicianWhatsAppChannelOut> {
  return toChannel(await apiFetch<ServerWhatsAppChannel>("/assistant/whatsapp", { method: "DELETE" }));
}

/** Guarda las credenciales de Meta (si vienen) y las reglas del canal en dos llamadas, como las expone el servidor. */
export async function updateWhatsAppChannel(
  payload: MusicianWhatsAppChannelUpdate
): Promise<MusicianWhatsAppChannelOut> {
  if (payload.phone_number_id) {
    await apiFetch<ServerWhatsAppChannel>("/assistant/whatsapp/connect", {
      method: "POST",
      body: JSON.stringify({
        phone_number_id: payload.phone_number_id,
        waba_id: payload.waba_id ?? null,
        display_phone_number: payload.display_phone ?? null,
        access_token: payload.access_token ?? null,
      }),
    });
  }
  const channel = await apiFetch<ServerWhatsAppChannel>("/assistant/whatsapp/settings", {
    method: "PATCH",
    body: JSON.stringify({
      is_active: payload.is_active,
      auto_pause_on_human_reply: payload.auto_pause_on_human_reply,
      ignore_ensemble_members: payload.ignore_ensemble_members,
      ignored_phones: payload.ignored_phones,
      ignored_contact_labels: payload.ignored_contact_labels,
    }),
  });
  return toChannel(channel);
}

export async function listAssistantConversations(
  filters: {
    view?: AssistantConversationView;
    q?: string;
    /** `last_message_at` del último chat que ya se muestra, para «Cargar más». */
    before?: string;
    limit?: number;
  } = {},
): Promise<AssistantConversationOut[]> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, String(value));
  });
  const qs = params.toString();
  const rows = await apiFetch<ServerConversation[]>(`/assistant/conversations${qs ? `?${qs}` : ""}`);
  return rows.map(toConversation);
}

export async function getAssistantConversation(conversationId: string): Promise<AssistantConversationOut> {
  return toConversation(
    await apiFetch<ServerConversation>(`/assistant/conversations/${encodeURIComponent(conversationId)}`),
  );
}

/** Lo que cambió desde `since` (hora del servidor) y cuántos chats hay en cada filtro. */
export async function getAssistantInboxUpdates(since?: string | null): Promise<{
  conversations: AssistantConversationOut[];
  counts: AssistantConversationCounts;
  server_time: string;
}> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : "";
  const res = await apiFetch<{
    conversations: ServerConversation[];
    counts: AssistantConversationCounts;
    server_time: string;
  }>(`/assistant/conversations/updates${qs}`);
  return { ...res, conversations: res.conversations.map(toConversation) };
}

/** `busy`: chats que el asistente estaba atendiendo y no se pudieron eliminar todavía. */
export async function bulkAssistantConversations(
  ids: string[],
  action: AssistantBulkAction,
): Promise<{ ids: string[]; busy: number }> {
  return apiFetch("/assistant/conversations/bulk", {
    method: "POST",
    body: JSON.stringify({ ids, action }),
  });
}

export async function updateAssistantConversationStatus(
  conversationId: string,
  status: string
): Promise<AssistantConversationOut> {
  const row = await apiFetch<ServerConversation>(`/assistant/conversations/${conversationId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return toConversation(row);
}

/** Devuelve el chat a la IA y hace que responda ya, con lo que se habló mientras estaba en pausa. */
export async function resumeAssistantConversation(conversationId: string): Promise<AssistantConversationOut> {
  const row = await apiFetch<ServerConversation>(`/assistant/conversations/${conversationId}/resume`, {
    method: "POST",
    timeoutMs: AI_RESUME_TIMEOUT_MS,
  });
  return toConversation(row);
}

export async function sendManualAssistantReply(
  conversationId: string,
  message: string
): Promise<AssistantConversationOut> {
  const row = await apiFetch<ServerConversation>(`/assistant/conversations/${conversationId}/reply`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
  return toConversation(row);
}

export async function blockAssistantContact(
  conversationId: string
): Promise<AssistantConversationOut> {
  const row = await apiFetch<ServerConversation>(
    `/assistant/conversations/${conversationId}/block-contact`,
    { method: "POST" },
  );
  return toConversation(row);
}

/** Quita a la persona de la lista de bloqueados: el asistente vuelve a atender ese chat. */
export async function unblockAssistantContact(
  conversationId: string
): Promise<AssistantConversationOut> {
  const row = await apiFetch<ServerConversation>(
    `/assistant/conversations/${conversationId}/block-contact`,
    { method: "DELETE" },
  );
  return toConversation(row);
}

// --- Entrenamiento del asistente: conocimiento, dudas, versiones, preparación y vistas previas ---

/** Arma `?profile_id=...` (y otros parámetros) para las rutas que aceptan perfil opcional. */
function profileQuery(profileId?: string | null, extra?: Record<string, string>): string {
  const params = new URLSearchParams(extra);
  if (profileId) params.set("profile_id", profileId);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Convierte la configuración guardada en el cuerpo completo del PUT. El servidor reemplaza todos los campos
 * clásicos, así que para cambiar uno solo hay que reenviar el resto tal cual.
 */
export function configToUpdate(config: MusicianAssistantConfigOut): MusicianAssistantConfigUpdate {
  return {
    enabled: config.enabled,
    greeting_message: config.greeting_message ?? null,
    packages: config.packages ?? [],
    additional_hour_price: config.additional_hour_price ?? null,
    zone_surcharges: config.zone_surcharges ?? [],
    per_km_rate: config.per_km_rate ?? null,
    night_surcharge_amount: config.night_surcharge_amount,
    night_surcharge_start_hour: config.night_surcharge_start_hour,
    special_date_surcharge_percent: config.special_date_surcharge_percent,
    max_discount_amount: config.max_discount_amount,
    max_discount_percent: config.max_discount_percent,
    custom_instructions: config.custom_instructions ?? null,
    ...(config.tone ? { tone: config.tone } : {}),
    ...(config.voice_examples ? { voice_examples: config.voice_examples } : {}),
    ...(config.escalation_rules ? { escalation_rules: config.escalation_rules } : {}),
    ...(config.negotiation_rules ? { negotiation_rules: config.negotiation_rules } : {}),
    ...(config.special_dates ? { special_dates: config.special_dates } : {}),
    ...(config.reply_path ? { reply_path: config.reply_path } : {}),
    ...(config.coverage_rings
      ? {
          coverage_center_lat: config.coverage_center_lat ?? null,
          coverage_center_lng: config.coverage_center_lng ?? null,
          coverage_rings: config.coverage_rings,
        }
      : {}),
  };
}

/** Guarda un cambio sobre la configuración completa que ya está guardada (no sobre lo que hay a medio editar). */
export async function saveAssistantConfigChange(
  current: MusicianAssistantConfigOut,
  change: MusicianAssistantConfigUpdate,
  profileId?: string | null
): Promise<MusicianAssistantConfigOut> {
  return updateAssistantConfig({ ...configToUpdate(current), ...change }, profileId ?? current.profile_id);
}

export type AssistantKnowledgeSource = "tu" | "conversacion" | "entrevista";

export type AssistantKnowledgeEntry = {
  id: string;
  question: string;
  answer: string;
  source: AssistantKnowledgeSource | string;
  created_at?: string | null;
  updated_at?: string | null;
};

export async function listAssistantKnowledge(profileId?: string | null): Promise<AssistantKnowledgeEntry[]> {
  return apiFetch<AssistantKnowledgeEntry[]>(`/assistant/knowledge${profileQuery(profileId)}`);
}

/** Si la pregunta es de pago, cancelación, anticipo, reembolso o llegada, el servidor responde 422 con el motivo en español. */
export async function createAssistantKnowledge(
  payload: { question: string; answer: string; source?: AssistantKnowledgeSource },
  profileId?: string | null
): Promise<AssistantKnowledgeEntry> {
  return apiFetch<AssistantKnowledgeEntry>(`/assistant/knowledge${profileQuery(profileId)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAssistantKnowledge(
  id: string,
  payload: { question: string; answer: string },
  profileId?: string | null
): Promise<AssistantKnowledgeEntry> {
  return apiFetch<AssistantKnowledgeEntry>(`/assistant/knowledge/${encodeURIComponent(id)}${profileQuery(profileId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteAssistantKnowledge(id: string, profileId?: string | null): Promise<void> {
  await apiFetch<void>(`/assistant/knowledge/${encodeURIComponent(id)}${profileQuery(profileId)}`, {
    method: "DELETE",
  });
}

/** Chat de un cliente que espera la respuesta a una duda. */
export type AssistantPendingClient = {
  conversation_id: string;
  client_name?: string | null;
  channel: string;
  /** WhatsApp solo deja responder hasta 24 horas después del último mensaje del cliente. */
  can_reply: boolean;
  reply_window_expires_at?: string | null;
};

export type AssistantPendingQuestion = {
  id: string;
  question: string;
  context?: string | null;
  asked_count: number;
  status: string;
  conversation_id?: string | null;
  clients?: AssistantPendingClient[];
  created_at?: string | null;
};

export type AssistantPendingAnswer = AssistantKnowledgeEntry & {
  clients_sent?: number;
  clients_failed?: number;
  /** Por qué algún cliente no la recibió. */
  client_notice?: string | null;
};

export async function listAssistantPending(profileId?: string | null): Promise<AssistantPendingQuestion[]> {
  return apiFetch<AssistantPendingQuestion[]>(`/assistant/pending${profileQuery(profileId)}`);
}

/** Responde una duda: el servidor la enseña y, con `replyToClient`, también la envía a quienes la preguntaron. */
export async function answerAssistantPending(
  id: string,
  answer: string,
  profileId?: string | null,
  options: { replyToClient?: boolean } = {}
): Promise<AssistantPendingAnswer> {
  return apiFetch<AssistantPendingAnswer>(`/assistant/pending/${encodeURIComponent(id)}/answer${profileQuery(profileId)}`, {
    method: "POST",
    body: JSON.stringify(options.replyToClient ? { answer, reply_to_client: true } : { answer }),
  });
}

export async function dismissAssistantPending(id: string, profileId?: string | null): Promise<void> {
  await apiFetch<void>(`/assistant/pending/${encodeURIComponent(id)}/dismiss${profileQuery(profileId)}`, {
    method: "POST",
  });
}

export type AssistantConfigVersion = {
  number: number;
  label: string;
  created_at?: string | null;
  knowledge_count?: number | null;
  package_count: number;
  tone?: string | null;
  is_current: boolean;
};

export async function listAssistantVersions(profileId?: string | null): Promise<AssistantConfigVersion[]> {
  return apiFetch<AssistantConfigVersion[]>(`/assistant/versions${profileQuery(profileId)}`);
}

/** Restaura una versión (el servidor crea una nueva con ese contenido). Después hay que recargar la configuración. */
export async function restoreAssistantVersion(
  number: number,
  profileId?: string | null
): Promise<AssistantConfigVersion> {
  return apiFetch<AssistantConfigVersion>(`/assistant/versions/${number}/restore${profileQuery(profileId)}`, {
    method: "POST",
  });
}

export type AssistantReadinessKey = "pricing" | "knowledge" | "voice" | "pending" | "whatsapp" | "tests";

export type AssistantReadinessItem = {
  key: AssistantReadinessKey | string;
  title: string;
  detail: string;
  /** De 0 a 1. */
  progress: number;
  weight: number;
};

export type AssistantReadiness = {
  /** De 0 a 100. */
  score: number;
  items: AssistantReadinessItem[];
};

export async function getAssistantReadiness(profileId?: string | null): Promise<AssistantReadiness> {
  return apiFetch<AssistantReadiness>(`/assistant/readiness${profileQuery(profileId)}`);
}

export type AssistantQuotePreviewInput = {
  /** Reglas del formulario SIN guardar. Si no se envía, el servidor usa las guardadas. */
  config?: MusicianAssistantConfigUpdate;
  members_count?: number;
  duration_hours?: number;
  zone?: string;
  /** "HH:MM" */
  start_time?: string;
  special_date: boolean;
  /** Día exacto por cotizar, "AAAA-MM-DD". */
  event_date?: string;
  requested_discount: boolean;
};

export type AssistantQuotePreview = {
  total: number;
  package_name: string;
  summary: string;
  lines: { label: string; amount: number }[];
  out_of_coverage: boolean;
  /** Nombre de la fecha si el músico no atiende ese día. */
  closed_date?: string | null;
};

/** No consume IA ni guarda nada. */
export async function previewAssistantQuote(
  payload: AssistantQuotePreviewInput,
  profileId?: string | null
): Promise<AssistantQuotePreview> {
  return apiFetch<AssistantQuotePreview>(`/assistant/preview/quote${profileQuery(profileId)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type AssistantComparePreview = {
  key: string;
  label: string;
  current_total: number;
  proposed_total: number;
  current_summary: string;
  proposed_summary: string;
  changed: boolean;
};

/** Compara casos de ejemplo con lo guardado y con la configuración del formulario sin guardar. */
export async function previewAssistantCompare(
  config: MusicianAssistantConfigUpdate,
  profileId?: string | null
): Promise<AssistantComparePreview[]> {
  return apiFetch<AssistantComparePreview[]>(`/assistant/preview/compare${profileQuery(profileId)}`, {
    method: "POST",
    body: JSON.stringify({ config }),
  });
}

export type AssistantTrainingExtractOut = {
  knowledge_items: { question: string; answer: string }[];
  voice_examples: string[];
  used_ai: boolean;
};

/** Extrae preguntas frecuentes y ejemplos de voz a partir de texto libre o dictado. */
export async function extractAssistantTraining(
  rawText: string,
  profileId?: string | null
): Promise<AssistantTrainingExtractOut> {
  return apiFetch<AssistantTrainingExtractOut>(`/assistant/knowledge/extract${profileQuery(profileId)}`, {
    method: "POST",
    body: JSON.stringify({ raw_text: rawText }),
  });
}
