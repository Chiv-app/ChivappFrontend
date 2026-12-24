import type { AssistantConversationOut } from "@/lib/assistant";
import { parseUtcDate } from "@/lib/date-utils";

export type ConversationAiState = {
  /** Texto corto con el estado real de la IA en este chat. */
  label: string;
  color: "success" | "warning" | "default" | "danger";
  /** ¿La IA responderá al próximo mensaje? */
  active: boolean;
  /** Los chats bloqueados se manejan con «Desbloquear», no con «Reactivar IA». */
  canToggle: boolean;
  detail?: string;
};

function shortTime(value: string): string {
  return parseUtcDate(value).toLocaleTimeString("es-PE", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/** `aiOff`: la IA está apagada en general (el interruptor del perfil o el de WhatsApp). */
export function conversationAiState(
  conv: AssistantConversationOut,
  aiOff = false,
  now: number = Date.now(),
): ConversationAiState {
  if (conv.is_blocked) {
    return {
      label: "Bloqueado",
      color: "danger",
      active: false,
      canToggle: false,
      detail:
        "Este número está en tu lista de bloqueados: tu asistente no le responde. Puedes escribirle tú.",
    };
  }
  if (conv.status === "ignored_personal") {
    return {
      label: "Integrante",
      color: "default",
      active: false,
      canToggle: false,
      detail:
        "Es un integrante de tu agrupación y elegiste no responderles. Puedes cambiarlo en WhatsApp, junto a tus números bloqueados.",
    };
  }
  if (conv.status === "needs_musician") {
    return {
      label: "Te necesita",
      color: "warning",
      active: false,
      canToggle: true,
      detail:
        "Tu asistente ya avisó al cliente que tú responderás y no escribirá más aquí hasta que pulses «Reactivar IA».",
    };
  }
  if (conv.status === "paused_by_musician") {
    const until = conv.paused_until
      ? parseUtcDate(conv.paused_until).getTime()
      : null;
    if (until === null) {
      return {
        label: "IA en pausa",
        color: "default",
        active: false,
        canToggle: true,
        detail:
          "La IA está en pausa en este chat hasta que pulses «Reactivar IA».",
      };
    }
    if (until > now) {
      const time = shortTime(conv.paused_until as string);
      return {
        label: `En pausa hasta las ${time}`,
        color: "default",
        active: false,
        canToggle: true,
        detail: `Escribiste en este chat: la IA vuelve sola a las ${time}. Si quieres que responda antes, pulsa «Reactivar IA».`,
      };
    }
  }
  if (aiOff && conv.channel === "whatsapp") {
    return {
      label: "IA apagada",
      color: "default",
      active: false,
      canToggle: false,
      detail:
        "Apagaste la IA para todos tus chats. Enciéndela para que vuelva a responder aquí.",
    };
  }
  return {
    label: conv.status === "link_sent" ? "IA activa · enlace enviado" : "IA activa",
    color: "success",
    active: true,
    canToggle: true,
  };
}

/** Aviso sobre la ventana de 24 horas de WhatsApp; null si no aplica. */
export function replyWindowNotice(
  conv: AssistantConversationOut,
): { expired: boolean; text: string } | null {
  if (conv.channel !== "whatsapp") return null;
  if (conv.can_reply === false) {
    return {
      expired: true,
      text: "Pasaron más de 24 horas desde el último mensaje del cliente y WhatsApp ya no permite responderle desde aquí. Escríbele desde tu celular o espera a que vuelva a escribir.",
    };
  }
  if (!conv.reply_window_expires_at) return null;
  const date = parseUtcDate(conv.reply_window_expires_at);
  const text = date.toLocaleString("es-PE", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return {
    expired: false,
    text: `WhatsApp te deja responder desde aquí hasta el ${text}.`,
  };
}
