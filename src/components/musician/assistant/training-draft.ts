import type {
  AssistantCoverageRing,
  AssistantEscalationRules,
  AssistantKnowledgeEntry,
  AssistantKnowledgeSource,
  AssistantNegotiationRules,
  AssistantReplyPath,
  AssistantTone,
  MusicianAssistantConfigOut,
  MusicianAssistantConfigUpdate,
} from "@/lib/assistant";
import { DEFAULT_REPLY_PATH, buildReplyPath } from "./path-options";
import { buildSpecialDates, specialDateDrafts, type SpecialDateDraft } from "./special-dates";

/*
 * Borrador de «Entrenar la IA»: todo lo que el músico escribe vive aquí hasta que pulsa «Guardar y probar».
 * Los números se guardan como texto para que se puedan borrar y reescribir sin que el campo salte de valor.
 */

export type TrainingSectionKey =
  | "training"
  | "zones"
  | "knowledge"
  | "voice"
  | "flow";

export type ConfigSectionKey = Exclude<TrainingSectionKey, "knowledge">;

export const SECTION_LABELS: Record<TrainingSectionKey, string> = {
  training: "Precios",
  zones: "Zonas",
  knowledge: "Lo que sabe",
  voice: "Cómo habla",
  flow: "Cómo atiende",
};

export const MAX_PACKAGES = 20;
export const MAX_ZONES = 30;
export const MAX_VOICE_EXAMPLES = 10;
export const RECOMMENDED_VOICE_EXAMPLES = 3;
export const MAX_VOICE_LENGTH = 300;
export const MAX_KNOWLEDGE = 100;
export const RECOMMENDED_KNOWLEDGE = 6;
export const MAX_QUESTION = 300;
export const MAX_ANSWER = 2000;
export const MIN_TEXT = 3;
export const MIN_GUESTS = 10;
export const MAX_GUESTS = 5000;

export const DEFAULT_ESCALATION_RULES: AssistantEscalationRules = {
  big_event_on: false,
  big_event_guests: 100,
  special_date_on: false,
  unknown_question_on: true,
};

export const DEFAULT_NEGOTIATION_RULES: AssistantNegotiationRules = {
  stepped_discount: true,
  offer_extra_before_discount: true,
  extra_offer_text: "1 canción especial sin costo adicional",
  weekday_only_discount: false,
  require_same_day_booking: true,
};

export type PackageDraft = {
  id: string;
  name: string;
  members_count: string;
  duration_hours: string;
  price: string;
  description: string;
};

export type ZoneDraft = {
  key: string;
  zone: string;
  surcharge: string;
  distance_km: number | null;
};

export type TrainingDraft = {
  packages: PackageDraft[];
  additional_hour_price: string;
  night_surcharge_amount: string;
  night_surcharge_start_hour: string;
  special_date_surcharge_percent: string;
  special_dates: SpecialDateDraft[];
  max_discount_amount: string;
  max_discount_percent: string;
  negotiation_rules: AssistantNegotiationRules;
  zone_surcharges: ZoneDraft[];
  coverage: {
    lat: number | null;
    lng: number | null;
    rings: AssistantCoverageRing[];
  };
  greeting_message: string;
  custom_instructions: string;
  tone: AssistantTone;
  voice_examples: string[];
  /** Ejemplo escrito que todavía no se pulsó «Agregar»: también se guarda. */
  new_voice_example: string;
  escalation_rules: AssistantEscalationRules;
  big_event_guests: string;
  reply_path: AssistantReplyPath;
};

const SECTION_FIELDS: Record<ConfigSectionKey, (keyof TrainingDraft)[]> = {
  training: [
    "packages",
    "additional_hour_price",
    "night_surcharge_amount",
    "night_surcharge_start_hour",
    "special_date_surcharge_percent",
    "special_dates",
    "max_discount_amount",
    "max_discount_percent",
    "negotiation_rules",
  ],
  zones: ["zone_surcharges", "coverage"],
  voice: [
    "greeting_message",
    "custom_instructions",
    "tone",
    "voice_examples",
    "new_voice_example",
  ],
  flow: ["escalation_rules", "big_event_guests", "reply_path"],
};

export const CONFIG_SECTIONS: ConfigSectionKey[] = [
  "training",
  "zones",
  "voice",
  "flow",
];

/** Igualdad por contenido; `key` solo identifica la fila en pantalla. */
const comparable = (value: unknown) =>
  JSON.stringify(value, (k, v: unknown) => (k === "key" ? undefined : v));
const same = (a: unknown, b: unknown) => comparable(a) === comparable(b);

export function draftFromConfig(cfg: MusicianAssistantConfigOut): TrainingDraft {
  const rules = cfg.escalation_rules ?? DEFAULT_ESCALATION_RULES;
  return {
    packages: (cfg.packages ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      members_count: String(p.members_count),
      duration_hours: String(p.duration_hours),
      price: String(p.price),
      description: p.description ?? "",
    })),
    additional_hour_price:
      cfg.additional_hour_price != null ? String(cfg.additional_hour_price) : "",
    night_surcharge_amount: String(cfg.night_surcharge_amount ?? 0),
    night_surcharge_start_hour: String(cfg.night_surcharge_start_hour ?? 23),
    special_date_surcharge_percent: String(
      cfg.special_date_surcharge_percent ?? 0,
    ),
    special_dates: specialDateDrafts(cfg.special_dates),
    max_discount_amount: String(cfg.max_discount_amount ?? 0),
    max_discount_percent: String(cfg.max_discount_percent ?? 0),
    negotiation_rules: {
      ...DEFAULT_NEGOTIATION_RULES,
      ...(cfg.negotiation_rules ?? {}),
    },
    zone_surcharges: (cfg.zone_surcharges ?? []).map((z, i) => ({
      key: `zona-${i}`,
      zone: z.zone,
      surcharge: String(z.surcharge),
      distance_km: z.distance_km ?? null,
    })),
    coverage: {
      lat: cfg.coverage_center_lat ?? null,
      lng: cfg.coverage_center_lng ?? null,
      rings: cfg.coverage_rings ?? [],
    },
    greeting_message: cfg.greeting_message ?? "",
    custom_instructions: cfg.custom_instructions ?? "",
    tone: cfg.tone ?? "cercano",
    voice_examples: cfg.voice_examples ?? [],
    new_voice_example: "",
    escalation_rules: rules,
    big_event_guests: String(rules.big_event_guests),
    reply_path: {
      ...DEFAULT_REPLY_PATH,
      ...(cfg.reply_path ?? {}),
      steps: { ...DEFAULT_REPLY_PATH.steps, ...(cfg.reply_path?.steps ?? {}) },
    },
  };
}

/** Texto a número dentro de un rango; null si está vacío o no es válido. */
function toNumber(text: string, min: number, max: number): number | null {
  const clean = text.trim().replace(",", ".");
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** Campo opcional: vacío equivale a 0; un valor fuera de rango deja un aviso. */
function amountOr0(
  text: string,
  max: number,
  label: string,
  issues: string[],
): number {
  if (!text.trim()) return 0;
  const n = toNumber(text, 0, max);
  if (n === null) {
    issues.push(`${label}: escribe un número entre 0 y ${max}.`);
    return 0;
  }
  return n;
}

export type SectionBuild = {
  payload: MusicianAssistantConfigUpdate;
  /** Lo que impide guardar esta sección. Nada se descarta en silencio. */
  issues: string[];
};

function buildTraining(d: TrainingDraft): SectionBuild {
  const issues: string[] = [];
  const packages: NonNullable<MusicianAssistantConfigUpdate["packages"]> = [];
  d.packages.forEach((p, i) => {
    const label = p.name.trim() ? `«${p.name.trim()}»` : `El paquete ${i + 1}`;
    const members = toNumber(p.members_count, 1, 60);
    const hours = toNumber(p.duration_hours, 0.25, 24);
    const price = toNumber(p.price, 10, 50000);
    const problems: string[] = [];
    if (p.name.trim().length < 2) problems.push("necesita un nombre");
    if (members === null || !Number.isInteger(members))
      problems.push("debe tener entre 1 y 60 integrantes");
    if (hours === null) problems.push("debe durar entre 0.25 y 24 horas");
    if (price === null) problems.push("debe costar entre S/ 10 y S/ 50 000");
    if (problems.length > 0) {
      issues.push(`${label} ${problems.join(", ")}.`);
      return;
    }
    packages.push({
      id: p.id,
      name: p.name.trim(),
      members_count: members as number,
      duration_hours: hours as number,
      price: price as number,
      description: p.description.trim() || null,
    });
  });
  if (d.packages.length === 0)
    issues.push("Agrega al menos un paquete con su precio.");

  let extraHour: number | null = null;
  if (d.additional_hour_price.trim()) {
    extraHour = toNumber(d.additional_hour_price, 0, 50000);
    if (extraHour === null)
      issues.push("Hora adicional: escribe un número entre 0 y 50000.");
  }
  // La medianoche (0) es una hora válida: no se reemplaza por las 23.
  const nightHour = toNumber(d.night_surcharge_start_hour, 0, 23);
  if (nightHour === null || !Number.isInteger(nightHour))
    issues.push("La hora de inicio nocturno va de 0 a 23.");

  const dates = buildSpecialDates(d.special_dates);
  issues.push(...dates.issues);

  return {
    issues,
    payload: {
      packages,
      special_dates: dates.items,
      additional_hour_price: extraHour,
      night_surcharge_amount: amountOr0(
        d.night_surcharge_amount,
        10000,
        "Recargo nocturno",
        issues,
      ),
      night_surcharge_start_hour: nightHour ?? 23,
      special_date_surcharge_percent: amountOr0(
        d.special_date_surcharge_percent,
        200,
        "Recargo por fecha especial",
        issues,
      ),
      max_discount_amount: amountOr0(
        d.max_discount_amount,
        5000,
        "Descuento máximo en soles",
        issues,
      ),
      max_discount_percent: amountOr0(
        d.max_discount_percent,
        50,
        "Descuento máximo en porcentaje",
        issues,
      ),
      negotiation_rules: d.negotiation_rules,
    },
  };
}

function buildZones(d: TrainingDraft): SectionBuild {
  const issues: string[] = [];
  const zones: NonNullable<MusicianAssistantConfigUpdate["zone_surcharges"]> =
    [];
  d.zone_surcharges.forEach((z, i) => {
    const name = z.zone.trim();
    const amount = z.surcharge.trim() ? toNumber(z.surcharge, 0, 10000) : 0;
    if (name.length < 2) {
      issues.push(`Escribe el nombre de la zona ${i + 1} o quítala.`);
      return;
    }
    if (amount === null) {
      issues.push(`El recargo de «${name}» debe estar entre 0 y 10000.`);
      return;
    }
    zones.push({ zone: name, surcharge: amount, distance_km: z.distance_km });
  });
  return {
    issues,
    payload: {
      zone_surcharges: zones,
      coverage_center_lat: d.coverage.lat,
      coverage_center_lng: d.coverage.lng,
      coverage_rings: d.coverage.rings,
    },
  };
}

function buildVoice(d: TrainingDraft): SectionBuild {
  const issues: string[] = [];
  const pending = d.new_voice_example.trim();
  const examples = pending ? [...d.voice_examples, pending] : d.voice_examples;
  if (examples.length > MAX_VOICE_EXAMPLES)
    issues.push(
      `Puedes tener hasta ${MAX_VOICE_EXAMPLES} mensajes de ejemplo. Quita alguno.`,
    );
  return {
    issues,
    payload: {
      greeting_message: d.greeting_message.trim() || null,
      custom_instructions: d.custom_instructions.trim() || null,
      tone: d.tone,
      voice_examples: examples,
    },
  };
}

function buildFlow(d: TrainingDraft): SectionBuild {
  const issues: string[] = [];
  const guests = toNumber(d.big_event_guests, MIN_GUESTS, MAX_GUESTS);
  const valid = guests !== null && Number.isInteger(guests);
  if (!valid && d.escalation_rules.big_event_on)
    issues.push(
      `Evento grande: escribe entre ${MIN_GUESTS} y ${MAX_GUESTS} invitados.`,
    );
  const path = buildReplyPath(d.reply_path);
  issues.push(...path.issues);
  return {
    issues,
    payload: {
      reply_path: path.payload,
      escalation_rules: {
        ...d.escalation_rules,
        big_event_guests: valid
          ? (guests as number)
          : d.escalation_rules.big_event_guests,
      },
    },
  };
}

export function buildSection(
  section: ConfigSectionKey,
  draft: TrainingDraft,
): SectionBuild {
  if (section === "training") return buildTraining(draft);
  if (section === "zones") return buildZones(draft);
  if (section === "voice") return buildVoice(draft);
  return buildFlow(draft);
}

/** Reglas de precio en pantalla para las vistas previas: lo que esté a medio escribir no cuenta todavía. */
export function previewPayload(
  draft: TrainingDraft,
  enabled: boolean,
): MusicianAssistantConfigUpdate {
  const training = buildTraining(draft).payload;
  return {
    enabled,
    ...training,
    special_dates: draft.special_dates
      .filter((d) => buildSpecialDates([d]).issues.length === 0)
      .flatMap((d) => buildSpecialDates([d]).items),
    ...buildZones(draft).payload,
  };
}

export function changedSections(
  draft: TrainingDraft,
  base: TrainingDraft,
): ConfigSectionKey[] {
  return CONFIG_SECTIONS.filter((section) =>
    SECTION_FIELDS[section].some((field) => !same(draft[field], base[field])),
  );
}

/** Lleva el borrador a una configuración más nueva: conserva solo los campos que el músico cambió. */
export function rebaseDraft(
  draft: TrainingDraft,
  base: TrainingDraft,
  next: TrainingDraft,
): TrainingDraft {
  const result = { ...next } as Record<string, unknown>;
  for (const field of Object.keys(next) as (keyof TrainingDraft)[]) {
    if (!same(draft[field], base[field])) result[field] = draft[field];
  }
  return result as TrainingDraft;
}

/** Copia de `base` con los campos de las secciones guardadas tal como se enviaron. */
export function withSentSections(
  base: TrainingDraft,
  sent: TrainingDraft,
  sections: ConfigSectionKey[],
): TrainingDraft {
  const result = { ...base } as Record<string, unknown>;
  for (const section of sections)
    for (const field of SECTION_FIELDS[section]) result[field] = sent[field];
  return result as TrainingDraft;
}

// --- Conocimiento ---

export type NewEntryDraft = {
  id: string;
  question: string;
  answer: string;
  source: AssistantKnowledgeSource;
  /** Las propuestas de la IA o de una plantilla se pueden desmarcar. */
  selected: boolean;
};

export type VoiceProposal = { id: string; text: string; selected: boolean };

export type KnowledgeDraft = {
  /** Respuestas por guardar: escritas a mano, propuestas por la IA o tomadas de una plantilla. */
  newEntries: NewEntryDraft[];
  form: { question: string; answer: string };
  interview: Record<string, string>;
  interviewIndex: number;
  edits: Record<string, { question: string; answer: string }>;
  voices: VoiceProposal[];
  rawText: string;
};

export const EMPTY_KNOWLEDGE: KnowledgeDraft = {
  newEntries: [],
  form: { question: "", answer: "" },
  interview: {},
  interviewIndex: 0,
  edits: {},
  voices: [],
  rawText: "",
};

export type KnowledgeOp = {
  /** Dónde está escrito: `new:<id>`, `form`, `interview:<pregunta>` o `edit:<id>`. */
  key: string;
  question: string;
  answer: string;
  entryId?: string;
  source: AssistantKnowledgeSource;
  issue?: string;
};

function textIssue(question: string, answer: string): string | undefined {
  if (question.trim().length < MIN_TEXT) return "Escribe la pregunta del cliente.";
  if (answer.trim().length < MIN_TEXT) return "Escribe tu respuesta.";
  return undefined;
}

/** Lo que falta guardar de «Lo que sabe», en el orden en que se ve. */
export function knowledgeOps(
  draft: KnowledgeDraft,
  entries: AssistantKnowledgeEntry[],
): KnowledgeOp[] {
  const ops: KnowledgeOp[] = [];
  for (const e of draft.newEntries) {
    if (!e.selected) continue;
    ops.push({
      key: `new:${e.id}`,
      question: e.question.trim(),
      answer: e.answer.trim(),
      source: e.source,
      issue: textIssue(e.question, e.answer),
    });
  }
  for (const [question, text] of Object.entries(draft.interview)) {
    const existing = entries.find((e) => e.question === question);
    const answer = text.trim();
    if (!answer || answer === existing?.answer) continue;
    ops.push({
      key: `interview:${question}`,
      question,
      answer,
      entryId: existing?.id,
      source: "entrevista",
      issue: textIssue(question, answer),
    });
  }
  for (const [id, edit] of Object.entries(draft.edits)) {
    const entry = entries.find((e) => e.id === id);
    if (!entry) continue;
    if (
      edit.question.trim() === entry.question &&
      edit.answer.trim() === entry.answer
    )
      continue;
    ops.push({
      key: `edit:${id}`,
      question: edit.question.trim(),
      answer: edit.answer.trim(),
      entryId: id,
      source: "tu",
      issue: textIssue(edit.question, edit.answer),
    });
  }
  const { question, answer } = draft.form;
  if (question.trim() || answer.trim()) {
    ops.push({
      key: "form",
      question: question.trim(),
      answer: answer.trim(),
      source: "tu",
      issue: textIssue(question, answer),
    });
  }
  return ops;
}

/** Quita del borrador lo que ya quedó guardado, salvo que se haya seguido escribiendo mientras tanto. */
export function clearSavedOp(
  draft: KnowledgeDraft,
  op: KnowledgeOp,
): KnowledgeDraft {
  const unchanged = (q: string, a: string) =>
    q.trim() === op.question && a.trim() === op.answer;
  if (op.key === "form") {
    return unchanged(draft.form.question, draft.form.answer)
      ? { ...draft, form: { question: "", answer: "" } }
      : draft;
  }
  const [kind] = op.key.split(":", 1);
  const id = op.key.slice(kind.length + 1);
  if (kind === "new") {
    return {
      ...draft,
      newEntries: draft.newEntries.filter(
        (e) => e.id !== id || !unchanged(e.question, e.answer),
      ),
    };
  }
  if (kind === "interview") {
    const interview = { ...draft.interview };
    if ((interview[id] ?? "").trim() === op.answer) delete interview[id];
    return { ...draft, interview };
  }
  const edits = { ...draft.edits };
  if (edits[id] && unchanged(edits[id].question, edits[id].answer))
    delete edits[id];
  return { ...draft, edits };
}

export function knowledgeHasText(draft: KnowledgeDraft): boolean {
  return (
    draft.newEntries.length > 0 ||
    draft.voices.length > 0 ||
    Boolean(draft.rawText.trim())
  );
}

// --- Progreso ---

export type SectionProgress = {
  key: TrainingSectionKey;
  /** De 0 a 1. */
  progress: number;
  missing: string[];
};

function fromChecks(
  key: TrainingSectionKey,
  checks: { ok: boolean; missing: string }[],
): SectionProgress {
  const done = checks.filter((c) => c.ok).length;
  return {
    key,
    progress: checks.length ? done / checks.length : 1,
    missing: checks.filter((c) => !c.ok).map((c) => c.missing),
  };
}

export function sectionProgress(
  draft: TrainingDraft,
  knowledgeCount: number,
): SectionProgress[] {
  const training = buildTraining(draft);
  const leftEntries = RECOMMENDED_KNOWLEDGE - knowledgeCount;
  const leftVoices = RECOMMENDED_VOICE_EXAMPLES - draft.voice_examples.length;
  return [
    fromChecks("training", [
      {
        ok: (training.payload.packages?.length ?? 0) > 0,
        missing: "Un paquete con su precio",
      },
      {
        ok: Boolean(draft.additional_hour_price.trim()),
        missing: "El precio de la hora adicional",
      },
    ]),
    fromChecks("zones", [
      {
        ok:
          draft.zone_surcharges.some((z) => z.zone.trim()) ||
          draft.coverage.rings.length > 0,
        missing: "Las zonas donde tocas y su recargo",
      },
    ]),
    {
      key: "knowledge",
      progress: Math.min(1, knowledgeCount / RECOMMENDED_KNOWLEDGE),
      missing:
        leftEntries > 0
          ? [
              leftEntries === 1
                ? "1 respuesta más"
                : `${leftEntries} respuestas más`,
            ]
          : [],
    },
    fromChecks("voice", [
      { ok: Boolean(draft.greeting_message.trim()), missing: "Tu saludo inicial" },
      {
        ok: leftVoices <= 0,
        missing:
          leftVoices === 1
            ? "1 mensaje de ejemplo más"
            : `${leftVoices} mensajes de ejemplo`,
      },
    ]),
    fromChecks("flow", [
      { ok: buildFlow(draft).issues.length === 0, missing: "Completar tu camino o los invitados de «Evento grande»" },
    ]),
  ];
}
