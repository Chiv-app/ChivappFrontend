import type {
  AssistantPathAction,
  AssistantPathCase,
  AssistantPathStep,
  AssistantPathStepKey,
  AssistantReplyPath,
} from "@/lib/assistant";
import { formatClock } from "@/lib/event-duration";

/* Opciones de «El camino de tus clientes». Las mismas reglas valida el servidor (`assistant_path.py`). */

export const MAX_CASES = 8;

type StepOption = { action: AssistantPathAction; label: string };

export const PATH_STEPS: {
  key: AssistantPathStepKey;
  title: string;
  options: StepOption[];
}[] = [
  {
    key: "start",
    title: "Te escriben por primera vez",
    options: [
      { action: "auto", label: "Saludar y pedir los datos" },
      { action: "link", label: "Saludar y enviar un enlace mío" },
      { action: "call", label: "Saludar y dar mi teléfono" },
    ],
  },
  {
    key: "price",
    title: "Preguntan el precio",
    options: [
      { action: "auto", label: "Cotizar con mis precios" },
      { action: "link", label: "Enviar un enlace mío" },
      { action: "call", label: "Dar mi teléfono" },
      { action: "callback", label: "Preguntar cuándo llamar" },
      { action: "handoff", label: "Pasarme la conversación" },
    ],
  },
  {
    key: "discount",
    title: "Piden una rebaja",
    options: [
      { action: "auto", label: "Usar mis reglas de descuento" },
      { action: "call", label: "Dar mi teléfono" },
      { action: "callback", label: "Preguntar cuándo llamar" },
      { action: "handoff", label: "Pasarme la conversación" },
    ],
  },
  {
    key: "booking",
    title: "Ya dieron todos los datos",
    options: [
      { action: "auto", label: "Enviar el enlace de pago" },
      { action: "call", label: "Dar mi teléfono" },
      { action: "callback", label: "Preguntar cuándo llamar" },
      { action: "handoff", label: "Pasarme la conversación" },
    ],
  },
  {
    key: "call",
    title: "Piden hablar contigo",
    options: [
      { action: "auto", label: "Pasarme la conversación" },
      { action: "call", label: "Dar mi teléfono" },
      { action: "callback", label: "Preguntar cuándo llamar" },
    ],
  },
];

export const CASE_OPTIONS: StepOption[] = [
  { action: "handoff", label: "Pasarme la conversación" },
  { action: "message", label: "Enviar un mensaje mío" },
  { action: "link", label: "Enviar un enlace mío" },
  { action: "call", label: "Dar mi teléfono" },
  { action: "callback", label: "Preguntar cuándo llamar" },
];

const AUTO: AssistantPathStep = { action: "auto", message: null, url: null };

export const DEFAULT_REPLY_PATH: AssistantReplyPath = {
  steps: { start: AUTO, price: AUTO, discount: AUTO, booking: AUTO, call: AUTO },
  cases: [],
  phone: null,
  call_from: "09:00",
  call_to: "21:00",
};

const same = (action: AssistantPathAction): AssistantPathStep => ({ ...AUTO, action });

/** Puntos de partida: con uno basta para la mayoría; cada paso se puede cambiar después. */
export const PATH_PRESETS: {
  key: string;
  icon: string;
  title: string;
  hint: string;
  steps: AssistantReplyPath["steps"];
}[] = [
  {
    key: "auto",
    icon: "lucide:sparkles",
    title: "La IA hace todo",
    hint: "Cotiza y envía el enlace de pago.",
    steps: DEFAULT_REPLY_PATH.steps,
  },
  {
    key: "close",
    icon: "lucide:handshake",
    title: "Yo cierro la reserva",
    hint: "La IA cotiza y junta los datos; tú cierras.",
    steps: { ...DEFAULT_REPLY_PATH.steps, discount: same("handoff"), booking: same("handoff") },
  },
  {
    key: "call",
    icon: "lucide:phone",
    title: "Que me llamen",
    hint: "Para precio, rebajas y cierre, la IA da tu teléfono.",
    steps: {
      ...DEFAULT_REPLY_PATH.steps,
      price: same("call"),
      discount: same("call"),
      booking: same("call"),
      call: same("call"),
    },
  },
  {
    key: "callback",
    icon: "lucide:phone-outgoing",
    title: "Yo los llamo",
    hint: "La IA pregunta a qué hora y te avisa.",
    steps: {
      ...DEFAULT_REPLY_PATH.steps,
      price: same("callback"),
      discount: same("callback"),
      booking: same("callback"),
      call: same("callback"),
    },
  },
];

export function currentPreset(path: AssistantReplyPath): string | null {
  return (
    PATH_PRESETS.find((p) =>
      PATH_STEPS.every(({ key }) => key === "start" || p.steps[key].action === path.steps[key].action),
    )?.key ?? null
  );
}

/** Si el precio lo da el músico, el enlace de pago no se envía: llevaría un monto que él no acordó. */
export function bookingFollowsPrice(path: AssistantReplyPath): boolean {
  return (
    path.steps.booking.action === "auto" &&
    ["call", "callback", "handoff"].includes(path.steps.price.action)
  );
}

export function usesPhone(path: AssistantReplyPath): boolean {
  return [...Object.values(path.steps), ...path.cases].some((s) => s.action === "call");
}

/** Lo que recibirá el cliente con esa opción; null si lo redacta la IA. */
export function sampleReply(step: AssistantPathStep, path: AssistantReplyPath): string | null {
  const message = step.message?.trim();
  if (step.action === "link")
    return `${message || "Aquí puedes ver más información:"}\n👉 ${step.url?.trim() || "https://…"}`;
  if (step.action === "call") {
    const digits = (path.phone ?? "").replace(/[\s()-]/g, "");
    const phone = /^9\d{8}$/.test(digits)
      ? digits.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")
      : digits || "tu teléfono";
    const line = `📞 Llámanos al ${phone}, de ${formatClock(path.call_from)} a ${formatClock(path.call_to)}`;
    return message ? `${message}\n${line}` : line;
  }
  if (step.action === "callback") return message || "¿Qué día y a qué hora te podemos llamar?";
  return null;
}

const URL_PATTERN = /^https:\/\/[^\s<>"'@/]+\.[^\s<>"'@/]{2,}(\/[^\s<>"']*)?$/i;

/** «tuweb.pe» y «http://» pasan a https://, para que nadie falle por no escribirlo. */
export function normalizeUrl(text: string): string {
  const clean = text.trim();
  if (!clean) return "";
  return `https://${clean.replace(/^https?:\/\//i, "")}`;
}

function cleanStep<T extends AssistantPathStep>(step: T): T {
  return {
    ...step,
    message: step.action === "auto" ? null : step.message?.trim() || null,
    url: step.action === "link" ? normalizeUrl(step.url ?? "") : null,
  };
}

function stepIssue(step: AssistantPathStep): string | null {
  if (step.action === "link" && !URL_PATTERN.test(step.url ?? ""))
    return "escribe un enlace válido.";
  if (step.action === "message" && !step.message) return "escribe el mensaje que quieres enviar.";
  return null;
}

export function buildReplyPath(path: AssistantReplyPath): {
  payload: AssistantReplyPath;
  issues: string[];
} {
  const issues: string[] = [];
  const steps = { ...path.steps };
  for (const { key, title } of PATH_STEPS) {
    steps[key] = cleanStep(path.steps[key]);
    const issue = stepIssue(steps[key]);
    if (issue) issues.push(`«${title}»: ${issue}`);
  }
  const cases = path.cases.map((c, i): AssistantPathCase => {
    const clean = { ...cleanStep(c), when: c.when.trim() };
    const label = `Tu caso ${i + 1}`;
    if (clean.when.length < 5) issues.push(`${label}: cuenta cuándo se aplica.`);
    const issue = stepIssue(clean);
    if (issue) issues.push(`${label}: ${issue}`);
    return clean;
  });
  const phone = (path.phone ?? "").replace(/[\s()-]/g, "") || null;
  if (usesPhone(path)) {
    if (!phone || !/^\+?\d{6,15}$/.test(phone))
      issues.push("Escribe el teléfono al que te deben llamar.");
    if (!path.call_from || !path.call_to || path.call_from >= path.call_to)
      issues.push("Tu horario de llamadas debe terminar después de empezar.");
  }
  return {
    issues,
    payload: {
      steps,
      cases,
      phone: phone && /^\+?\d{6,15}$/.test(phone) ? phone : null,
      call_from: path.call_from || "09:00",
      call_to: path.call_to || "21:00",
    },
  };
}
