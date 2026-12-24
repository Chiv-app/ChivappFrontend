"use client";

import { useState, type ReactNode } from "react";
import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { whatsAppDigits } from "@/lib/whatsapp";
import type { AssistantConversationOut } from "@/lib/assistant";
import { formatCurrency } from "@/lib/booking-labels";
import {
  conversationAiState,
  replyWindowNotice,
} from "./conversation-status";
import { InlineNotice } from "./shared";
import { formatClock } from "@/lib/event-duration";

export type ConversationActions = {
  /** Id del chat con una acción en curso. */
  busyId: string | null;
  onToggleAi: (conv: AssistantConversationOut) => Promise<void>;
  onBlock: (conv: AssistantConversationOut) => Promise<void>;
  onUnblock: (conv: AssistantConversationOut) => Promise<void>;
  /** Devuelve true si se envió (y entonces se limpia el texto). */
  onReply: (conv: AssistantConversationOut, text: string) => Promise<boolean>;
};

const clientLabel = (conv: AssistantConversationOut) =>
  conv.client_name || conv.client_phone || "Cliente";

function StateChip({
  conv,
  aiOff,
}: {
  conv: AssistantConversationOut;
  aiOff: boolean;
}) {
  const state = conversationAiState(conv, aiOff);
  return (
    <Chip size="sm" variant="flat" color={state.color} className="shrink-0">
      {state.label}
    </Chip>
  );
}

function Fact({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "col-span-2 sm:col-span-3" : ""}>
      <dt className="text-default-500">{label}</dt>
      <dd className="break-words font-semibold text-foreground">{value}</dd>
    </div>
  );
}

/** Detalle de un chat: el mismo contenido en escritorio y en móvil. */
export function ConversationDetail({
  conv,
  aiOff,
  fallbackProfileName,
  actions,
}: {
  conv: AssistantConversationOut;
  aiOff: boolean;
  fallbackProfileName: string;
  actions: ConversationActions;
}) {
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const state = conversationAiState(conv, aiOff);
  const windowNotice = replyWindowNotice(conv);
  const data = conv.extracted_data ?? {};
  const text = (value: unknown) => (value ? String(value) : "Por definir");
  const isWhatsApp = conv.channel === "whatsapp";
  const busy = actions.busyId === conv.id;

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

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-3 border-b border-default-200/70 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2 pr-10 lg:pr-0">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-foreground">
              {clientLabel(conv)}
            </h3>
            <p className="text-xs text-default-500">
              {conv.client_phone ? `${conv.client_phone} · ` : ""}
              {conv.profile_stage_name || fallbackProfileName}
            </p>
          </div>
          <StateChip conv={conv} aiOff={aiOff} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.canToggle && (
            <Button
              color={state.active ? "warning" : "success"}
              variant="flat"
              radius="full"
              className="min-h-11 font-semibold"
              isLoading={busy}
              startContent={
                busy ? undefined : (
                  <Icon
                    icon={state.active ? "lucide:pause" : "lucide:play"}
                    width={15}
                  />
                )
              }
              onPress={() => void actions.onToggleAi(conv)}
            >
              {state.active ? "Pausar IA" : "Reactivar IA"}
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
          {isWhatsApp && conv.client_phone && (
            <Button
              color={conv.is_blocked ? "default" : "danger"}
              variant="flat"
              radius="full"
              className="min-h-11 font-semibold"
              isLoading={busy}
              startContent={
                busy ? undefined : (
                  <Icon
                    icon={conv.is_blocked ? "lucide:user-check" : "lucide:user-x"}
                    width={15}
                  />
                )
              }
              onPress={() =>
                void (conv.is_blocked
                  ? actions.onUnblock(conv)
                  : actions.onBlock(conv))
              }
            >
              {conv.is_blocked ? "Desbloquear" : "Bloquear"}
            </Button>
          )}
        </div>
      </div>

      {state.detail && <InlineNotice tone="info">{state.detail}</InlineNotice>}
      {conv.unanswered && !conv.is_blocked && (
        <InlineNotice tone="warning">
          El último mensaje del cliente está sin responder.
        </InlineNotice>
      )}
      {conv.escalation_reason && !conv.is_blocked && (
        <InlineNotice tone="warning">
          <strong>Motivo de aviso:</strong> {conv.escalation_reason}
        </InlineNotice>
      )}

      <dl className="grid grid-cols-2 gap-2.5 rounded-2xl border border-default-200/80 bg-default-50/60 p-3.5 text-xs sm:grid-cols-3">
        <Fact label="Fecha" value={text(data.event_date)} />
        <Fact
          label="Hora"
          value={
            data.start_time && data.end_time
              ? `${formatClock(String(data.start_time))} a ${formatClock(String(data.end_time))}`
              : data.start_time ? formatClock(String(data.start_time)) : text(null)
          }
        />
        <Fact label="Evento" value={text(data.event_type)} />
        <Fact
          label="Cotización"
          value={
            data.calculated_price
              ? formatCurrency(Number(data.calculated_price))
              : "Por definir"
          }
        />
        <Fact label="Dirección" value={text(data.location_address)} wide />
      </dl>

      {conv.last_booking_link_url && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-success/30 bg-success/10 p-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-success-text">
              Enlace de pago enviado al cliente
            </p>
            <p className="truncate text-xs text-default-600">
              {conv.last_booking_link_url}
            </p>
          </div>
          <Button
            color="success"
            variant="flat"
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

      <div className="flex max-h-[38dvh] flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-default-200/80 bg-default-50/60 p-3">
        {conv.messages.map((m) => {
          const failed = m.delivery === "failed";
          return (
            <div
              key={m.id}
              className={`max-w-[88%] whitespace-pre-line break-words rounded-2xl px-3 py-2 text-sm ${
                m.sender === "client"
                  ? "self-start border border-default-200 bg-content1 text-foreground"
                  : failed
                    ? "self-end border border-danger-200 bg-danger-50 text-danger-700"
                    : m.sender === "musician"
                      ? "self-end bg-primary text-primary-foreground"
                      : "self-end bg-emerald-700 text-white"
              }`}
            >
              {m.sender === "musician" && (
                <span className="mb-0.5 block text-[11px] font-bold">Tú</span>
              )}
              {m.text}
              {failed && (
                <span className="mt-1 flex items-center gap-1 text-xs font-semibold">
                  <Icon icon="lucide:alert-circle" width={13} aria-hidden="true" />
                  No se entregó al cliente
                </span>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-1.5 border-t border-default-200/70 pt-3"
      >
        {windowNotice?.expired ? (
          <InlineNotice tone="warning">{windowNotice.text}</InlineNotice>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <Input
                aria-label="Responder al cliente"
                placeholder={
                  isWhatsApp ? "Responder por WhatsApp" : "Agregar una respuesta"
                }
                value={reply}
                onValueChange={setReply}
                maxLength={4000}
                variant="bordered"
                radius="full"
                classNames={{ inputWrapper: "min-h-11" }}
                isDisabled={sending}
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
              Al enviar, la IA se pausa en este chat.
              {windowNotice ? ` ${windowNotice.text}` : ""}
            </p>
          </>
        )}
      </form>
    </div>
  );
}

export default function ConversationsTab({
  conversations,
  selectedId,
  onSelect,
  mobileOpen,
  onMobileOpenChange,
  refreshing,
  onRefresh,
  onOpenBlocked,
  onTrySimulator,
  isAiOff,
  fallbackProfileName,
  actions,
}: {
  conversations: AssistantConversationOut[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenBlocked: () => void;
  onTrySimulator: () => void;
  isAiOff: (conv: AssistantConversationOut) => boolean;
  fallbackProfileName: string;
  actions: ConversationActions;
}) {
  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const detail = selected ? (
    <ConversationDetail
      key={selected.id}
      conv={selected}
      aiOff={isAiOff(selected)}
      fallbackProfileName={fallbackProfileName}
      actions={actions}
    />
  ) : null;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]">
      <Card className="rounded-3xl border border-default-200/80 shadow-soft">
        <CardBody className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-foreground">
              Conversaciones ({conversations.length})
            </h2>
            <div className="flex items-center gap-1">
              <Button
                variant="flat"
                radius="full"
                className="min-h-11 font-semibold"
                startContent={<Icon icon="lucide:shield-ban" width={15} />}
                onPress={onOpenBlocked}
              >
                Bloqueados
              </Button>
              <Button
                isIconOnly
                variant="light"
                radius="full"
                className="size-11 min-w-11"
                aria-label="Actualizar conversaciones"
                isLoading={refreshing}
                onPress={onRefresh}
              >
                <Icon icon="lucide:refresh-cw" width={16} />
              </Button>
            </div>
          </div>

          {selectedId && !selected && (
            <InlineNotice tone="info">
              Ese chat ya no está en tu lista reciente.
            </InlineNotice>
          )}

          {conversations.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-default-500">
                Aún no hay conversaciones. Prueba tu asistente escribiéndole
                como cliente.
              </p>
              <Button
                variant="flat"
                className="min-h-11"
                onPress={onTrySimulator}
              >
                Probar mi asistente
              </Button>
            </div>
          ) : (
            <ul className="flex flex-col gap-2 lg:max-h-[65dvh] lg:overflow-y-auto lg:p-0.5">
              {conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                const last = conv.messages[conv.messages.length - 1];
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelect(conv.id)}
                      className={`flex w-full cursor-pointer flex-col gap-1 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
                        isSelected
                          ? "border-primary bg-primary/5"
                          : "border-default-200/80 bg-content1 hover:bg-default-50"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-foreground">
                          {clientLabel(conv)}
                        </span>
                        <StateChip conv={conv} aiOff={isAiOff(conv)} />
                      </span>
                      {last && (
                        <span className="truncate text-xs text-default-600">
                          {last.text}
                        </span>
                      )}
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-default-500">
                        {conv.channel === "whatsapp" ? "WhatsApp" : "Simulador"} ·{" "}
                        {conv.profile_stage_name || "Perfil"}
                        {conv.unanswered && !conv.is_blocked && (
                          <strong className="text-warning-text">
                            Sin responder
                          </strong>
                        )}
                      </span>
                      {conv.last_booking_link_url && (
                        <span className="text-xs font-semibold text-success-text">
                          Enlace de pago generado
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <div className="sticky top-[calc(var(--app-navbar-height)+1rem)] hidden lg:block">
        <Card className="rounded-3xl border border-default-200/80 bg-content1 shadow-soft">
          <CardBody className="p-6">
            {detail ?? (
              <div className="flex flex-col items-center gap-3 px-8 py-14 text-center">
                <Icon
                  icon="material-symbols:forum-outline"
                  width={32}
                  className="text-primary"
                  aria-hidden="true"
                />
                <h3 className="text-base font-bold text-foreground">
                  Elige una conversación
                </h3>
                <p className="max-w-sm text-sm text-default-500">
                  Verás los datos del evento, el enlace enviado y podrás
                  responder por WhatsApp.
                </p>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Modal
        closeButton={<ModalCloseButton aria-label="Cerrar chat" />}
        isOpen={mobileOpen && Boolean(selected)}
        onOpenChange={onMobileOpenChange}
        size="2xl"
        scrollBehavior="inside"
        placement="bottom"
        backdrop="blur"
      >
        <ModalContent
          aria-label={selected ? `Chat con ${clientLabel(selected)}` : "Chat"}
        >
          <ModalBody className="p-4 sm:p-5">{detail}</ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
