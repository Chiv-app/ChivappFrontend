"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Button,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Spinner,
  Textarea,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { whatsAppDigits } from "@/lib/whatsapp";
import type {
  AssistantBookingLinkStatus,
  AssistantConversationOut,
  AssistantMessageItem,
} from "@/lib/assistant";
import { DANGER_MENU_ITEM } from "@/components/ui/danger-menu-item";
import { formatCurrency } from "@/lib/booking-labels";
import { formatPeruDate, formatPeruTime, parseUtcDate } from "@/lib/date-utils";
import { formatClock } from "@/lib/event-duration";
import { canAiSpeakNow, conversationAiState, replyWindowNotice } from "./conversation-status";
import { boldParts, clientLabel, dayLabel, extraContact, senderLabel } from "./conversation-text";
import MessageAttachments from "./message-attachments";
import AssistantMessageTools from "./message-trace";
import { InlineNotice } from "./shared";

export type ConversationActions = {
  /** Id del chat con una acción en curso. */
  busyId: string | null;
  onToggleAi: (conv: AssistantConversationOut) => Promise<void>;
  /** Reactiva la IA y hace que responda ya, con lo que se habló en la pausa. */
  onResumeAi?: (conv: AssistantConversationOut) => Promise<void>;
  /** Chat en el que la IA está preparando esa respuesta. */
  resumingId?: string | null;
  onBlock: (conv: AssistantConversationOut) => Promise<void> | void;
  onUnblock: (conv: AssistantConversationOut) => Promise<void>;
  /** Devuelve true si se envió (y entonces se limpia el texto). */
  onReply: (conv: AssistantConversationOut, text: string) => Promise<boolean>;
  onArchive?: (conv: AssistantConversationOut, archive: boolean) => void;
  onMarkUnread?: (conv: AssistantConversationOut) => void;
  onExport?: (conv: AssistantConversationOut) => void;
  onDelete?: (conv: AssistantConversationOut) => void;
  /** Enciende la IA en general, cuando calla por el interruptor de arriba. */
  onTurnOnAi?: () => void;
};

export const LINK_STATUS: Record<
  AssistantBookingLinkStatus,
  { label: string; color: "success" | "warning" | "default" | "danger" }
> = {
  pending: { label: "Enlace sin pagar", color: "warning" },
  paid: { label: "Pagado", color: "success" },
  cancelled: { label: "Reserva cancelada", color: "danger" },
  expired: { label: "Enlace vencido", color: "default" },
};

export function StateChip({ conv, aiOff }: { conv: AssistantConversationOut; aiOff: boolean }) {
  const state = conversationAiState(conv, aiOff);
  return (
    <Chip size="sm" variant="flat" color={state.color} className="shrink-0">
      {state.label}
    </Chip>
  );
}

export function LinkChip({ status }: { status?: AssistantBookingLinkStatus | null }) {
  if (!status) return null;
  const { label, color } = LINK_STATUS[status];
  return (
    <Chip size="sm" variant="flat" color={color} className="shrink-0">
      {label}
    </Chip>
  );
}

function RichText({ text }: { text: string }) {
  return boldParts(text).map((part, i) =>
    part.bold ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>,
  );
}

function Fact({ label, value, wide = false }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2 sm:col-span-3" : ""}>
      <dt className="text-default-500">{label}</dt>
      <dd className="break-words font-semibold text-foreground">{value}</dd>
    </div>
  );
}

/** Datos del evento: el resumen siempre a la vista y el detalle a un toque, para dejar sitio al chat. */
function EventFacts({ conv }: { conv: AssistantConversationOut }) {
  const data = conv.extracted_data ?? {};
  const pending = "Por definir";
  const rawDate = typeof data.event_date === "string" ? data.event_date : null;
  const date = rawDate
    ? formatPeruDate(rawDate, { timeZone: "America/Lima", weekday: "short", day: "numeric", month: "long" })
    : null;
  const start = data.start_time ? formatClock(String(data.start_time)) : null;
  const hours = start && data.end_time ? `${start} a ${formatClock(String(data.end_time))}` : start;
  const event = data.event_type ? String(data.event_type) : null;
  const price = data.calculated_price ? formatCurrency(Number(data.calculated_price)) : null;
  const summary = [date, start, event, price].filter(Boolean).join(" · ");
  return (
    <details className="group shrink-0 rounded-2xl border border-default-200/80 bg-default-50/60 text-xs">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-3.5 py-2 focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="text-default-500">Evento: </span>
          <span className="font-semibold text-foreground">{summary || "sin datos todavía"}</span>
        </span>
        <Icon
          icon="lucide:chevron-down"
          width={16}
          className="shrink-0 text-default-500 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <dl className="grid grid-cols-2 gap-2.5 border-t border-default-200/80 p-3.5 sm:grid-cols-3">
        <Fact label="Fecha" value={date ?? pending} />
        <Fact label="Hora" value={hours ?? pending} />
        <Fact label="Tipo de evento" value={event ?? pending} />
        <Fact label="Cotización" value={price ?? pending} />
        <Fact label="Dirección" value={data.location_address ? String(data.location_address) : pending} wide />
      </dl>
    </details>
  );
}

function MessageBubble({
  message,
  conv,
  previousClientText,
  showSender,
}: {
  message: AssistantMessageItem;
  conv: AssistantConversationOut;
  /** El nombre va solo en el primero de varios mensajes seguidos de la misma persona. */
  showSender: boolean;
  previousClientText: string | null;
}) {
  const [reviewing, setReviewing] = useState(false);
  const failed = message.delivery === "failed";
  const isClient = message.sender === "client";
  const tone = isClient
    ? "self-start border border-default-200 bg-content1 text-foreground"
    : failed
      ? "self-end border border-danger-200 bg-danger-50 text-danger-700"
      : message.sender === "musician"
        ? "self-end bg-primary text-primary-foreground"
        : "self-end bg-emerald-700 text-white";
  return (
    <li className={`flex max-w-[88%] flex-col ${isClient ? "self-start" : "self-end"}`}>
      <div className={`relative whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm ${tone}`}>
        <span className={isClient || !showSender ? "sr-only" : "mb-0.5 block text-xs font-bold"}>
          {senderLabel(message, conv)}
        </span>
        {message.media_type === "audio" && (
          <span className="mb-0.5 flex items-center gap-1 text-xs opacity-80">
            <Icon icon="lucide:mic" width={12} aria-hidden="true" /> Nota de voz
          </span>
        )}
        <MessageAttachments items={message.attachments} />
        <RichText text={message.text} />
        {failed && (
          <span className="mt-1 flex items-center gap-1 text-xs font-semibold">
            <Icon icon="lucide:alert-circle" width={13} aria-hidden="true" />
            No se entregó al cliente
          </span>
        )}
      </div>
      <div
        className={`flex items-center gap-2 px-1 pt-0.5 text-xs text-default-500 ${isClient ? "" : "justify-end"}`}
      >
        {message.trace && previousClientText && (
          <button
            type="button"
            aria-expanded={reviewing}
            onClick={() => setReviewing((v) => !v)}
            className="-my-2 min-h-11 cursor-pointer rounded px-1 font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus lg:min-h-8"
          >
            {reviewing ? "Cerrar" : "Revisar respuesta"}
          </button>
        )}
        <time dateTime={message.created_at}>{formatPeruTime(parseUtcDate(message.created_at))}</time>
      </div>
      {reviewing && (
        <AssistantMessageTools
          message={message}
          previousClientText={previousClientText}
          profileId={conv.profile_id ?? null}
        />
      )}
    </li>
  );
}

function MessageList({ conv }: { conv: AssistantConversationOut }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);
  const [hasNew, setHasNew] = useState(false);
  const count = conv.messages.length;
  const lastSender = conv.messages[count - 1]?.sender;
  const seen = useRef(count);

  const toBottom = () => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    atBottom.current = true;
    setHasNew(false);
  };

  // Se abre en lo último. Si estás leyendo más arriba, un mensaje nuevo avisa en vez de moverte.
  useLayoutEffect(() => {
    if (atBottom.current || lastSender === "musician") {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [count, lastSender]);
  useEffect(() => {
    if (count > seen.current && !atBottom.current && lastSender !== "musician") {
      const timer = window.setTimeout(() => setHasNew(true), 0);
      seen.current = count;
      return () => window.clearTimeout(timer);
    }
    seen.current = count;
  }, [count, lastSender]);

  return (
    <div className="relative flex min-h-40 flex-1 flex-col overflow-hidden rounded-2xl border border-default-200/80 bg-default-50/60">
      <div
        ref={ref}
        role="log"
        aria-label="Mensajes"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          if (atBottom.current) setHasNew(false);
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        {count === 0 && (
          <p className="py-8 text-center text-sm text-default-500">Este chat no tiene mensajes.</p>
        )}
        <ul className="flex flex-col gap-2">
          {conv.messages.flatMap((message, i, all) => {
            const label = dayLabel(message.created_at);
            const previous = all.slice(0, i).findLast((m) => m.sender === "client")?.text ?? null;
            const newDay = i === 0 || label !== dayLabel(all[i - 1].created_at);
            const items = [
              <MessageBubble
                key={message.id}
                message={message}
                conv={conv}
                previousClientText={previous}
                showSender={newDay || all[i - 1].sender !== message.sender}
              />,
            ];
            if (newDay) {
              items.unshift(
                <li key={`dia-${message.id}`} className="self-center rounded-full bg-default-200/70 px-3 py-0.5 text-xs text-default-700">
                  {label}
                </li>,
              );
            }
            return items;
          })}
        </ul>
      </div>
      {hasNew && (
        <Button
          color="primary"
          radius="full"
          className="absolute bottom-2 left-1/2 min-h-11 -translate-x-1/2 font-semibold shadow-md"
          startContent={<Icon icon="lucide:arrow-down" width={15} />}
          onPress={toBottom}
        >
          Mensajes nuevos
        </Button>
      )}
    </div>
  );
}

/** Detalle de un chat: el mismo contenido en escritorio y en móvil. Ocupa todo el alto de su contenedor. */
export function ConversationDetail({
  conv,
  aiOff,
  fallbackProfileName,
  actions,
  draft,
  onDraftChange,
}: {
  conv: AssistantConversationOut;
  aiOff: boolean;
  fallbackProfileName: string;
  actions: ConversationActions;
  /** Lo escrito sin enviar, si se guarda fuera para no perderlo al cambiar de chat. */
  draft?: string;
  onDraftChange?: (text: string) => void;
}) {
  const [localDraft, setLocalDraft] = useState("");
  const reply = onDraftChange ? (draft ?? "") : localDraft;
  const setReply = onDraftChange ?? setLocalDraft;
  const [sending, setSending] = useState(false);
  const state = conversationAiState(conv, aiOff);
  const windowNotice = replyWindowNotice(conv);
  const isWhatsApp = conv.channel === "whatsapp";
  const canBlock = isWhatsApp && Boolean(conv.has_contact ?? conv.client_phone);
  const contact = extraContact(conv);
  const busy = actions.busyId === conv.id;
  const resuming = actions.resumingId === conv.id;
  const canSpeakNow = Boolean(actions.onResumeAi) && canAiSpeakNow(conv, aiOff);
  const resumeAi = () => void actions.onResumeAi?.(conv);
  const toggleButton = {
    color: state.active ? ("warning" as const) : ("success" as const),
    variant: "flat" as const,
    radius: "full" as const,
    className: "min-h-11 font-semibold",
    isLoading: busy,
    startContent: busy ? undefined : <Icon icon={state.active ? "lucide:pause" : "lucide:play"} width={15} />,
  };
  const needsAttention = !conv.is_blocked && Boolean(conv.unanswered || conv.escalation_reason);

  const submit = async () => {
    const message = reply.trim();
    if (!message || sending || windowNotice?.expired) return;
    setSending(true);
    try {
      if (await actions.onReply(conv, message)) setReply("");
    } finally {
      setSending(false);
    }
  };

  const menu = [
    canSpeakNow && state.active && !conv.unanswered && !busy
      ? { key: "resume", label: "Que la IA siga la conversación", icon: "lucide:sparkles", run: resumeAi }
      : null,
    actions.onMarkUnread && !conv.is_unread && isWhatsApp && !conv.is_blocked
      ? { key: "unread", label: "Marcar como no leído", icon: "lucide:mail", run: () => actions.onMarkUnread?.(conv) }
      : null,
    actions.onArchive && isWhatsApp && !conv.is_blocked
      ? {
          key: "archive",
          label: conv.is_archived ? "Sacar de archivados" : "Archivar",
          icon: conv.is_archived ? "lucide:archive-restore" : "lucide:archive",
          run: () => actions.onArchive?.(conv, !conv.is_archived),
        }
      : null,
    actions.onExport
      ? { key: "export", label: "Descargar chat (.txt)", icon: "lucide:download", run: () => actions.onExport?.(conv) }
      : null,
    canBlock && !conv.is_blocked
      ? { key: "block", label: "Bloquear", icon: "lucide:user-x", danger: true, run: () => void actions.onBlock(conv) }
      : null,
    actions.onDelete
      ? { key: "delete", label: "Eliminar chat", icon: "lucide:trash-2", danger: true, run: () => actions.onDelete?.(conv) }
      : null,
  ].filter((item) => item !== null);
  const isDanger = (item: (typeof menu)[number]) => "danger" in item && Boolean(item.danger);
  const lastSafe = menu.some(isDanger) ? menu.findLast((item) => !isDanger(item)) : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-default-200/70 pb-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pr-12 lg:pr-0 xl:flex-1">
          <h3 className="min-w-0 truncate text-base font-bold text-foreground">{clientLabel(conv)}</h3>
          <StateChip conv={conv} aiOff={aiOff} />
          <p className="w-full truncate text-xs text-default-500">
            {contact ? `${contact} · ` : ""}
            {isWhatsApp && !conv.client_phone && conv.has_contact ? "No muestra su número · " : ""}
            {conv.profile_stage_name || fallbackProfileName}
            {isWhatsApp ? "" : " · Prueba del simulador"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state.canToggle && isWhatsApp && (state.active || !canSpeakNow) && (
            <Button {...toggleButton} onPress={() => void actions.onToggleAi(conv)}>
              {state.active ? "Pausar IA aquí" : "Reactivar IA"}
            </Button>
          )}
          {!state.active && canSpeakNow && (
            <Dropdown placement="bottom-start">
              <DropdownTrigger>
                <Button
                  {...toggleButton}
                  endContent={busy ? undefined : <Icon icon="lucide:chevron-down" width={15} />}
                >
                  Reactivar IA
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Cómo reactivar la IA" className="max-w-72">
                <DropdownItem
                  key="now"
                  className="min-h-11"
                  classNames={{ description: "whitespace-normal" }}
                  startContent={<Icon icon="lucide:sparkles" width={16} aria-hidden="true" />}
                  description="Lee lo que hablaron y le escribe al cliente"
                  onPress={resumeAi}
                >
                  Que responda ahora
                </DropdownItem>
                <DropdownItem
                  key="later"
                  className="min-h-11"
                  classNames={{ description: "whitespace-normal" }}
                  startContent={<Icon icon="lucide:clock" width={16} aria-hidden="true" />}
                  description="Responde cuando el cliente vuelva a escribir"
                  onPress={() => void actions.onToggleAi(conv)}
                >
                  Esperar al próximo mensaje
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          )}
          {canBlock && conv.is_blocked && (
            <Button
              variant="flat"
              radius="full"
              className="min-h-11 font-semibold"
              isLoading={busy}
              startContent={busy ? undefined : <Icon icon="lucide:user-check" width={15} />}
              onPress={() => void actions.onUnblock(conv)}
            >
              Desbloquear
            </Button>
          )}
          {conv.client_phone && isWhatsApp && (
            <Button
              as="a"
              href={`https://wa.me/${whatsAppDigits(conv.client_phone)}`}
              target="_blank"
              rel="noopener noreferrer"
              color="success"
              variant="flat"
              radius="full"
              className="min-h-11 font-semibold"
              startContent={<Icon icon="mdi:whatsapp" width={16} />}
            >
              WhatsApp
            </Button>
          )}
          {menu.length > 0 && (
            <Dropdown placement="bottom-end">
              <DropdownTrigger>
                <Button
                  isIconOnly
                  variant="flat"
                  radius="full"
                  className="ml-auto size-11 min-w-11"
                  aria-label="Más acciones del chat"
                >
                  <Icon icon="lucide:more-vertical" width={18} />
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Acciones del chat" items={menu}>
                {(item) => (
                  <DropdownItem
                    key={item.key}
                    className={`min-h-11 ${isDanger(item) ? DANGER_MENU_ITEM : ""}`}
                    // Separa lo que no se deshace fácil del resto.
                    showDivider={item === lastSafe}
                    startContent={<Icon icon={item.icon} width={16} aria-hidden="true" />}
                    onPress={item.run}
                  >
                    {item.label}
                  </DropdownItem>
                )}
              </DropdownMenu>
            </Dropdown>
          )}
        </div>
      </div>

      {(state.detail || needsAttention) && (
        <div className="shrink-0">
          <InlineNotice tone={needsAttention ? "warning" : "info"}>
            {conv.escalation_reason && !conv.is_blocked && (
              <p>
                <strong>Motivo de aviso:</strong> {conv.escalation_reason}
              </p>
            )}
            {conv.unanswered && !conv.is_blocked && <p>El último mensaje del cliente está sin responder.</p>}
            {state.detail && <p>{state.detail}</p>}
            {canSpeakNow && state.active && conv.unanswered && !resuming && (
              <Button
                variant="flat"
                color="success"
                radius="full"
                className="mt-2 min-h-11 font-semibold"
                isDisabled={busy}
                startContent={<Icon icon="lucide:sparkles" width={15} />}
                onPress={resumeAi}
              >
                Que la IA responda
              </Button>
            )}
            {/* En escritorio el botón está en la lista, a la vista junto al chat. */}
            {state.general && actions.onTurnOnAi && (
              <Button
                variant="flat"
                color="success"
                radius="full"
                className="mt-2 min-h-11 font-semibold lg:hidden"
                onPress={actions.onTurnOnAi}
              >
                Encender IA
              </Button>
            )}
          </InlineNotice>
        </div>
      )}

      <EventFacts conv={conv} />

      {conv.last_booking_link_url && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-default-200/80 bg-default-50/60 py-1 pl-3.5 pr-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs">
            <span className="font-semibold text-foreground">Enlace de pago</span>
            <LinkChip status={conv.last_booking_link_status} />
          </div>
          <Button
            variant="light"
            color="primary"
            radius="full"
            className="min-h-11 shrink-0 font-semibold"
            as="a"
            href={conv.last_booking_link_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver enlace
          </Button>
        </div>
      )}

      <MessageList conv={conv} />

      <div role="status" className={resuming ? "flex shrink-0 items-center gap-2 text-xs text-default-600" : "sr-only"}>
        {resuming && (
          <>
            <Spinner size="sm" color="success" aria-hidden="true" />
            La IA está leyendo la conversación para responder. Puede tardar unos segundos.
          </>
        )}
      </div>

      {isWhatsApp && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          // A la derecha queda el botón flotante de ayuda.
          className="flex shrink-0 flex-col gap-1.5 lg:pr-10"
        >
          {windowNotice?.expired ? (
            <InlineNotice tone="warning">{windowNotice.text}</InlineNotice>
          ) : (
            <>
              <div className="flex items-end gap-2">
                <Textarea
                  aria-label="Responder al cliente"
                  placeholder="Responder por WhatsApp"
                  value={reply}
                  onValueChange={setReply}
                  minRows={1}
                  maxRows={5}
                  maxLength={4000}
                  variant="bordered"
                  classNames={{ inputWrapper: "min-h-11 py-2.5" }}
                  isDisabled={sending}
                  onKeyDown={(e) => {
                    // En celular Enter baja de línea, como en WhatsApp.
                    const touch = window.matchMedia?.("(pointer: coarse)").matches;
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !touch) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
                <Button
                  type="submit"
                  color="primary"
                  radius="full"
                  className="min-h-11 shrink-0 px-5 font-bold"
                  isLoading={sending}
                  isDisabled={!reply.trim()}
                >
                  Enviar
                </Button>
              </div>
              <p className="text-xs text-default-500">
                {state.active ? "Al enviar, la IA se pausa solo en este chat. " : ""}
                {windowNotice?.text ?? ""}
              </p>
            </>
          )}
        </form>
      )}
    </div>
  );
}
