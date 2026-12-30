import type { AssistantConversationOut, AssistantMessageItem } from "@/lib/assistant";
import { formatPeruDate, formatPeruTime, parseUtcDate } from "@/lib/date-utils";

/** Número o, si el cliente no lo muestra, su «@usuario» de WhatsApp. */
export function clientContact(conv: AssistantConversationOut): string {
  return conv.client_phone || (conv.client_username ? `@${conv.client_username}` : "");
}

/** Nombre del chat. Las pruebas no tienen cliente: se distinguen por su primer mensaje. */
export function clientLabel(conv: AssistantConversationOut): string {
  if (conv.channel === "simulator") {
    const first = conv.messages.find((m) => m.sender === "client")?.text;
    return first ? `Prueba: ${first.slice(0, 80)}` : "Prueba";
  }
  const contact = clientContact(conv);
  // Meta no mandó un nombre: su número o usuario dice más que «Cliente WhatsApp».
  const unnamed = !conv.client_name || /^Cliente( WhatsApp)?$/.test(conv.client_name);
  return (unnamed && contact) || conv.client_name || "Cliente";
}

/** El número o usuario, si no es ya el nombre del chat. */
export function extraContact(conv: AssistantConversationOut): string {
  const contact = clientContact(conv);
  return contact === clientLabel(conv) ? "" : contact;
}

const dayKey = (value: string | Date) =>
  formatPeruDate(parseUtcDate(value), {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

/** «Hoy», «Ayer» o «lun, 14 de diciembre», en hora de Perú. */
export function dayLabel(value: string, now: Date = new Date()): string {
  const key = dayKey(value);
  if (key === dayKey(now)) return "Hoy";
  if (key === dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return "Ayer";
  const date = parseUtcDate(value);
  return formatPeruDate(date, {
    timeZone: "America/Lima",
    weekday: "short",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** Hora si es de hoy; si no, el día. */
export function listTime(value: string, now: Date = new Date()): string {
  const label = dayLabel(value, now);
  if (label === "Hoy") return formatPeruTime(parseUtcDate(value));
  if (label === "Ayer") return label;
  return formatPeruDate(parseUtcDate(value), {
    timeZone: "America/Lima",
    day: "numeric",
    month: "short",
  });
}

/** Separa las negritas de WhatsApp (`*así*`) del resto del texto. */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  const parts: { text: string; bold: boolean }[] = [];
  let last = 0;
  for (const match of text.matchAll(/(\*{1,2})(?=\S)([^*\n]*?\S)\1/g)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), bold: false });
    parts.push({ text: match[2], bold: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}

export const plainText = (text: string) =>
  boldParts(text)
    .map((part) => part.text)
    .join("");

export function senderLabel(message: AssistantMessageItem, conv: AssistantConversationOut): string {
  if (message.sender === "client") return conv.channel === "simulator" ? "Cliente" : clientLabel(conv);
  return message.sender === "musician" ? "Tú" : "Asistente";
}

/** El chat como texto simple, para guardarlo o imprimirlo. */
export function conversationToText(conv: AssistantConversationOut): string {
  const lines = conv.messages.map((m) => {
    const when = `${formatPeruDate(parseUtcDate(m.created_at), {
      timeZone: "America/Lima",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })}, ${formatPeruTime(parseUtcDate(m.created_at))}`;
    const failed = m.delivery === "failed" ? " (no se entregó)" : "";
    const files = (m.attachments ?? []).map(
      (a) =>
        `\n  ${a.type === "video" ? `Video: ${a.title || "sin título"}` : "Foto"} ${a.url}${a.delivery === "failed" ? " (no se envió)" : ""}`,
    );
    return `[${when}] ${senderLabel(m, conv)}: ${plainText(m.text)}${failed}${files.join("")}`;
  });
  const contact = extraContact(conv) ? ` (${extraContact(conv)})` : "";
  return [`Chat con ${clientLabel(conv)}${contact}`, "", ...lines].join("\n");
}
