"use client";

import { useState } from "react";
import { Button, Chip, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
  answerAssistantPending,
  dismissAssistantPending,
  type AssistantConversationOut,
  type AssistantPendingQuestion,
} from "@/lib/assistant";
import { PERU_TIMEZONE, parseUtcDate } from "@/lib/date-utils";
import { InlineNotice, SectionCard, errorText } from "./shared";
import { clientLabel } from "./conversation-text";

const MIN_ANSWER = 3;
const MAX_ANSWER = 2000;

function lastClientMessage(conv: AssistantConversationOut): string | null {
  for (let i = conv.messages.length - 1; i >= 0; i--) {
    if (conv.messages[i].sender === "client") return conv.messages[i].text;
  }
  return null;
}

function PendingQuestionCard({
  item,
  profileId,
  onDone,
  onOpenConversation,
}: {
  item: AssistantPendingQuestion;
  profileId: string | null;
  onDone: (id: string) => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState<"reply" | "teach" | "dismiss" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmed = answer.trim();
  const canAnswer = trimmed.length >= MIN_ANSWER;

  const clients = item.clients ?? [];
  const reachable = clients.filter((c) => c.can_reply);
  const expired = clients.length - reachable.length;
  const deadline = reachable
    .map((c) => c.reply_window_expires_at)
    .filter((d): d is string => Boolean(d))
    .sort()[0];

  const submitAnswer = async (replyToClient: boolean) => {
    if (!canAnswer) return;
    setBusy(replyToClient ? "reply" : "teach");
    setError(null);
    try {
      const result = await answerAssistantPending(item.id, trimmed, profileId, {
        replyToClient,
      });
      onDone(item.id);
      const sent = result.clients_sent ?? 0;
      const failed = replyToClient && (sent === 0 || (result.clients_failed ?? 0) > 0);
      addToast({
        title: failed
          ? "Tu asistente lo aprendió, pero no todos lo recibieron"
          : replyToClient
            ? sent === 1
              ? "Respuesta enviada y aprendida"
              : `Enviada a ${sent} clientes y aprendida`
            : "Listo, tu asistente ya lo sabe",
        description: failed
          ? result.client_notice || "Abre el chat para responder al cliente."
          : "La próxima vez que pregunten lo mismo, responderá solo.",
        color: failed ? "warning" : "success",
      });
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo guardar tu respuesta."));
      setBusy(null);
    }
  };

  const dismiss = async () => {
    setBusy("dismiss");
    setError(null);
    try {
      await dismissAssistantPending(item.id, profileId);
      onDone(item.id);
      addToast({ title: "Duda descartada", color: "success" });
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo descartar la duda."));
      setBusy(null);
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-default-200 bg-content1 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground">{item.question}</h3>
        <Chip size="sm" color="warning" variant="flat">
          Preguntaron {item.asked_count}{" "}
          {item.asked_count === 1 ? "vez" : "veces"}
        </Chip>
      </div>
      {item.context && (
        <div className="rounded-lg bg-default-100 px-3 py-2 text-xs text-default-700 sm:text-sm">
          <span className="block text-[11px] text-default-500">
            Lo que escribió el cliente
          </span>
          «{item.context}»
        </div>
      )}
      <Textarea
        label="Tu respuesta"
        placeholder="Escribe como se lo dirías al cliente"
        minRows={2}
        variant="bordered"
        maxLength={MAX_ANSWER}
        value={answer}
        onValueChange={setAnswer}
      />
      {clients.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-default-600">
            {reachable.length > 0
              ? `${reachable.length === 1 ? "Este cliente puede" : "Estos clientes pueden"} recibir tu respuesta por WhatsApp${
                  deadline
                    ? ` hasta el ${parseUtcDate(deadline).toLocaleString("es-PE", { timeZone: PERU_TIMEZONE, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true })}`
                    : ""
                }.`
              : null}
            {expired > 0
              ? ` ${reachable.length > 0 ? "A otros ya no se les puede escribir desde aquí" : "Ya no se le puede escribir al cliente desde aquí"}: WhatsApp solo deja responder hasta 24 horas después de su último mensaje. Puedes enseñar la respuesta y escribirle desde tu celular.`
              : null}
          </p>
          <div className="flex flex-wrap gap-2">
            {clients.map((client) => (
              <Button
                key={client.conversation_id}
                variant="flat"
                className="min-h-11"
                startContent={<Icon icon="lucide:message-square" width={15} />}
                onPress={() => onOpenConversation(client.conversation_id)}
              >
                Ver chat de {client.client_name || "cliente"}
              </Button>
            ))}
          </div>
        </div>
      )}
      {error && <InlineNotice>{error}</InlineNotice>}
      <div className="flex flex-wrap items-center gap-2">
        {reachable.length > 0 && (
          <Button
            color="primary"
            className="min-h-11 font-semibold"
            isLoading={busy === "reply"}
            isDisabled={!canAnswer || (busy !== null && busy !== "reply")}
            onPress={() => void submitAnswer(true)}
          >
            Responder al cliente y enseñar
          </Button>
        )}
        <Button
          color="primary"
          variant={reachable.length > 0 ? "flat" : "solid"}
          className="min-h-11 font-semibold"
          isLoading={busy === "teach"}
          isDisabled={!canAnswer || (busy !== null && busy !== "teach")}
          onPress={() => void submitAnswer(false)}
        >
          Solo enseñar
        </Button>
        <Button
          variant="light"
          className="min-h-11"
          isLoading={busy === "dismiss"}
          isDisabled={busy !== null && busy !== "dismiss"}
          onPress={() => void dismiss()}
        >
          No es algo que deba responder
        </Button>
      </div>
    </li>
  );
}

export default function AssistantPendingTab({
  profileId,
  conversations,
  pending,
  onPendingResolved,
  onOpenConversation,
}: {
  profileId: string | null;
  /** Conversaciones del perfil seleccionado que esperan al músico. */
  conversations: AssistantConversationOut[];
  pending: AssistantPendingQuestion[];
  onPendingResolved: (id: string) => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  if (conversations.length === 0 && pending.length === 0) {
    return (
      <SectionCard title="No tienes nada pendiente">
        <p className="text-sm text-default-500">
          Aquí aparecerán las conversaciones que requieren tu atención y las
          dudas nuevas de tus clientes.
        </p>
      </SectionCard>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {conversations.length > 0 && (
        <SectionCard
          title="Conversaciones que requieren tu atención"
          subtitle="La IA no escribe más en estos chats hasta que la reactives, o WhatsApp no entregó su respuesta."
        >
          <ul className="flex flex-col gap-3">
            {conversations.map((conv) => {
              const last = lastClientMessage(conv);
              return (
                <li
                  key={conv.id}
                  className="flex flex-col gap-3 rounded-xl border border-default-200 bg-content1 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-foreground">
                      {clientLabel(conv)}
                    </h3>
                    <Chip size="sm" color="warning" variant="flat">
                      Requiere tu atención
                    </Chip>
                  </div>
                  {conv.escalation_reason && (
                    <div className="rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700 sm:text-sm">
                      <strong>Motivo:</strong> {conv.escalation_reason}
                    </div>
                  )}
                  {last && (
                    <p className="text-xs text-default-600 sm:text-sm">
                      <span className="text-default-500">Último mensaje: </span>
                      «{last}»
                    </p>
                  )}
                  <div>
                    <Button
                      color="primary"
                      className="min-h-11"
                      onPress={() => onOpenConversation(conv.id)}
                    >
                      Abrir conversación
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}

      {pending.length > 0 && (
        <SectionCard
          title="Dudas que tu asistente no supo responder"
          subtitle="Responde una vez: le llega al cliente y tu asistente lo aprende para la próxima."
        >
          <ul className="flex flex-col gap-3">
            {pending.map((item) => (
              <PendingQuestionCard
                key={item.id}
                item={item}
                profileId={profileId}
                onDone={onPendingResolved}
                onOpenConversation={onOpenConversation}
              />
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
