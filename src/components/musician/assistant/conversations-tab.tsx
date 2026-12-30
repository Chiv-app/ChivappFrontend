"use client";

import { useState } from "react";
import {
  Button,
  Card,
  CardBody,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  Spinner,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import type {
  AssistantBulkAction,
  AssistantConversationOut,
  AssistantConversationView,
} from "@/lib/assistant";
import {
  ConversationDetail,
  LinkChip,
  StateChip,
  type ConversationActions,
} from "./conversation-detail";
import { conversationAiState } from "./conversation-status";
import { clientLabel, listTime, plainText } from "./conversation-text";
import { InlineNotice } from "./shared";
import type { Inbox } from "./use-inbox";

const VIEWS: { key: AssistantConversationView; label: string; empty: string }[] = [
  { key: "inbox", label: "Todas", empty: "Cuando un cliente te escriba por WhatsApp, verás el chat aquí." },
  { key: "unread", label: "Sin leer", empty: "Estás al día: no tienes chats sin leer." },
  { key: "needs", label: "Te necesitan", empty: "Ningún chat espera por ti." },
  { key: "archived", label: "Archivadas", empty: "No tienes chats archivados." },
  { key: "blocked", label: "Bloqueadas", empty: "No hay chats de personas bloqueadas." },
  { key: "simulator", label: "Pruebas", empty: "Aquí quedan las pruebas que haces en el simulador." },
];

/** Los filtros donde el número es algo por atender. */
const COUNTED: AssistantConversationView[] = ["unread", "needs"];

function ConversationRow({
  conv,
  isOpen,
  aiOff,
  hideGeneralOff,
  showProfile,
  checked,
  onPress,
}: {
  conv: AssistantConversationOut;
  isOpen: boolean;
  aiOff: boolean;
  /** Ya lo dice el aviso sobre la lista: repetirlo en cada chat tapa lo que sí cambia de uno a otro. */
  hideGeneralOff: boolean;
  /** Solo con más de un perfil: con uno, el nombre se repetiría en cada chat. */
  showProfile: boolean;
  /** null: no se está seleccionando. */
  checked: boolean | null;
  onPress: () => void;
}) {
  const last = conv.messages[conv.messages.length - 1];
  const showState =
    conv.channel === "whatsapp" && !(hideGeneralOff && conversationAiState(conv, aiOff).general);
  const prefix = last?.sender === "musician" ? "Tú: " : last?.sender === "assistant" ? "Asistente: " : "";
  const unread = Boolean(conv.is_unread) && !conv.is_blocked && conv.channel === "whatsapp";
  return (
    <button
      type="button"
      role={checked === null ? undefined : "checkbox"}
      aria-checked={checked ?? undefined}
      aria-pressed={checked === null ? isOpen : undefined}
      onClick={onPress}
      className={`relative flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
        (checked ?? isOpen)
          ? "border-primary bg-primary/5"
          : "border-default-200/80 bg-content1 hover:bg-default-50"
      }`}
    >
      {checked !== null && (
        <Icon
          icon={checked ? "lucide:square-check-big" : "lucide:square"}
          width={18}
          className={`mt-0.5 shrink-0 ${checked ? "text-primary" : "text-default-500"}`}
          aria-hidden="true"
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-sm text-foreground ${unread ? "font-extrabold" : "font-semibold"}`}>
            {clientLabel(conv)}
          </span>
          <span className={`shrink-0 text-xs ${unread ? "font-bold text-primary" : "text-default-500"}`}>
            {listTime(conv.last_message_at)}
          </span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-xs ${unread ? "font-semibold text-foreground" : "text-default-600"}`}>
            {last ? `${prefix}${plainText(last.text)}` : "Sin mensajes"}
          </span>
          {unread && (
            <span className="size-2.5 shrink-0 rounded-full bg-primary">
              <span className="sr-only">Sin leer</span>
            </span>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {showState && <StateChip conv={conv} aiOff={aiOff} />}
          <LinkChip status={conv.last_booking_link_status} />
          {conv.unanswered && !conv.is_blocked && conv.channel === "whatsapp" && (
            <strong className="text-xs text-warning-text">Sin responder</strong>
          )}
          {showProfile && conv.profile_stage_name && (
            <span className="truncate text-xs text-default-500">{conv.profile_stage_name}</span>
          )}
        </span>
      </span>
    </button>
  );
}

export default function ConversationsTab({
  inbox,
  selectedId,
  onSelect,
  mobileOpen,
  onMobileOpenChange,
  refreshing,
  onRefresh,
  onLoadMore,
  onOpenBlocked,
  onTrySimulator,
  onBulk,
  onDeleteTests,
  isAiOff,
  fallbackProfileName,
  actions,
}: {
  inbox: Inbox;
  selectedId: string | null;
  onSelect: (id: string) => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onLoadMore: () => void;
  onOpenBlocked: () => void;
  onTrySimulator: () => void;
  /** Acción sobre varios chats; devuelve true si se aplicó o se dejó en confirmación. */
  onBulk: (chats: AssistantConversationOut[], action: AssistantBulkAction) => void;
  onDeleteTests: () => void;
  isAiOff: (conv: AssistantConversationOut) => boolean;
  fallbackProfileName: string;
  actions: ConversationActions;
}) {
  const { view, query, counts, visible } = inbox;
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const selected = inbox.chats.find((c) => c.id === selectedId) ?? null;
  const current = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
  const pickedChats = picked ? visible.filter((c) => picked.has(c.id)) : [];
  const manyProfiles = new Set(visible.map((c) => c.profile_id ?? null)).size > 1;
  const answerable = visible.filter((c) => c.channel === "whatsapp" && !c.is_blocked);
  const allOff = answerable.length > 0 && answerable.every(isAiOff);
  const allPicked = visible.length > 0 && pickedChats.length === visible.length;

  const changeView = (next: AssistantConversationView) => {
    inbox.setView(next);
    setPicked(null);
  };
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const run = (action: AssistantBulkAction) => {
    onBulk(pickedChats, action);
    setPicked(null);
  };

  const detail = selected ? (
    <ConversationDetail
      key={selected.id}
      conv={selected}
      aiOff={isAiOff(selected)}
      fallbackProfileName={fallbackProfileName}
      actions={actions}
      draft={inbox.drafts[selected.id] ?? ""}
      onDraftChange={(text) => inbox.setDraft(selected.id, text)}
    />
  ) : null;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]">
      <Card className="rounded-3xl border border-default-200/80 shadow-soft lg:h-[calc(100dvh-var(--app-navbar-height)-9.5rem)] lg:min-h-[30rem]">
        <CardBody className="flex flex-col gap-3 p-4">
          <div className="flex shrink-0 items-center gap-2">
            <Input
              type="search"
              aria-label="Buscar por nombre, número o @usuario"
              placeholder="Nombre, número o @usuario"
              value={query}
              onValueChange={(value) => {
                inbox.setQuery(value.trimStart());
                setPicked(null);
              }}
              maxLength={80}
              isClearable
              onClear={() => inbox.setQuery("")}
              variant="bordered"
              radius="full"
              classNames={{ inputWrapper: "min-h-11" }}
              startContent={<Icon icon="lucide:search" width={16} className="text-default-500" aria-hidden="true" />}
            />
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

          <div role="group" aria-label="Filtrar conversaciones" className="-mx-4 flex shrink-0 gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
            {VIEWS.map((item) => {
              const count = COUNTED.includes(item.key) ? (counts?.[item.key] ?? 0) : 0;
              const active = item.key === view;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => changeView(item.key)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus lg:min-h-8 ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-default-200 bg-content1 text-default-700 hover:bg-default-100"
                  }`}
                >
                  {item.label}
                  {count > 0 && <span className="tabular-nums">{count}</span>}
                </button>
              );
            })}
          </div>

          <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-1">
            {picked ? (
              <>
                <Checkbox
                  isSelected={allPicked}
                  isIndeterminate={pickedChats.length > 0 && !allPicked}
                  onValueChange={(all) => setPicked(new Set(all ? visible.map((c) => c.id) : []))}
                  classNames={{ label: "text-xs font-semibold" }}
                >
                  {pickedChats.length === 1 ? "1 elegido" : `${pickedChats.length} elegidos`}
                </Checkbox>
                <div className="flex items-center">
                  {view !== "simulator" && view !== "blocked" && (
                    <>
                      <Button
                        isIconOnly
                        variant="light"
                        radius="full"
                        className="size-11 min-w-11"
                        aria-label={view === "archived" ? "Sacar de archivados" : "Archivar elegidos"}
                        isDisabled={pickedChats.length === 0}
                        onPress={() => run(view === "archived" ? "unarchive" : "archive")}
                      >
                        <Icon icon={view === "archived" ? "lucide:archive-restore" : "lucide:archive"} width={17} />
                      </Button>
                      <Button
                        isIconOnly
                        variant="light"
                        radius="full"
                        className="size-11 min-w-11"
                        aria-label="Marcar elegidos como leídos"
                        isDisabled={pickedChats.length === 0}
                        onPress={() => run("read")}
                      >
                        <Icon icon="lucide:mail-open" width={17} />
                      </Button>
                      <Button
                        isIconOnly
                        variant="light"
                        color="danger"
                        radius="full"
                        className="size-11 min-w-11"
                        aria-label="Bloquear elegidos: tu asistente no les responderá"
                        isDisabled={pickedChats.length === 0}
                        onPress={() => run("block")}
                      >
                        <Icon icon="lucide:user-x" width={17} />
                      </Button>
                    </>
                  )}
                  <Button
                    isIconOnly
                    variant="light"
                    color="danger"
                    radius="full"
                    className="size-11 min-w-11"
                    aria-label="Eliminar elegidos"
                    isDisabled={pickedChats.length === 0}
                    onPress={() => run("delete")}
                  >
                    <Icon icon="lucide:trash-2" width={17} />
                  </Button>
                  <Button variant="light" radius="full" className="min-h-11 min-w-0 px-3" onPress={() => setPicked(null)}>
                    Cancelar
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-sm font-bold text-foreground">
                  {current.label}
                  {!query && counts ? ` (${counts[view]})` : ""}
                </h2>
                <div className="flex items-center">
                  {view === "simulator" && visible.length > 0 && (
                    <Button
                      variant="light"
                      color="danger"
                      radius="full"
                      className="min-h-11 px-3 font-semibold"
                      onPress={onDeleteTests}
                    >
                      Borrar todas
                    </Button>
                  )}
                  {view === "blocked" && (
                    <Button
                      variant="light"
                      radius="full"
                      className="min-h-11 px-3 font-semibold"
                      onPress={onOpenBlocked}
                    >
                      Personas bloqueadas
                    </Button>
                  )}
                  {visible.length > 0 && (
                    <Button
                      variant="light"
                      radius="full"
                      className="min-h-11 min-w-0 px-3 font-semibold"
                      onPress={() => setPicked(new Set())}
                    >
                      Elegir
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>

          {inbox.missingId && inbox.missingId === selectedId && !selected && (
            <InlineNotice tone="info">Ese chat ya no existe. Puede que lo hayas eliminado.</InlineNotice>
          )}
          {view === "blocked" && visible.length > 0 && (
            <InlineNotice tone="info">
              Los mensajes nuevos de estos números ya no se guardan aquí ni gastan tu cupo.
            </InlineNotice>
          )}

          {allOff && (
            <div
              role="status"
              className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 py-1 pl-3 pr-1.5 text-xs text-warning-700"
            >
              <p>
                <strong>IA apagada.</strong> No responde en ningún chat.
              </p>
              {actions.onTurnOnAi && (
                <Button
                  variant="light"
                  color="success"
                  radius="full"
                  className="min-h-11 shrink-0 px-3 font-semibold"
                  onPress={actions.onTurnOnAi}
                >
                  Encender
                </Button>
              )}
            </div>
          )}

          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center" role="status">
              {inbox.viewFailed ? (
                <>
                  <p className="text-sm text-default-600">No pudimos cargar estos chats.</p>
                  <Button variant="flat" className="min-h-11" onPress={onRefresh}>
                    Reintentar
                  </Button>
                </>
              ) : inbox.loadingView ? (
                <Spinner size="sm" label="Cargando..." />
              ) : (
                <>
                  <p className="text-sm text-default-500">
                    {query ? `No encontramos «${query}» en ${current.label.toLowerCase()}.` : current.empty}
                  </p>
                  {!query && (view === "inbox" || view === "simulator") && (
                    <Button variant="flat" className="min-h-11" onPress={onTrySimulator}>
                      Probar mi asistente
                    </Button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-0.5">
              <ul className="flex flex-col gap-2">
                {visible.map((conv) => (
                  <li key={conv.id}>
                    <ConversationRow
                      conv={conv}
                      isOpen={conv.id === selectedId}
                      aiOff={isAiOff(conv)}
                      hideGeneralOff={allOff}
                      showProfile={manyProfiles}
                      checked={picked ? picked.has(conv.id) : null}
                      onPress={() => (picked ? toggle(conv.id) : onSelect(conv.id))}
                    />
                  </li>
                ))}
              </ul>
              {inbox.hasMore && (
                <Button
                  fullWidth
                  variant="flat"
                  className="mt-3 min-h-11 font-semibold"
                  isLoading={inbox.loadingMore}
                  onPress={onLoadMore}
                >
                  Cargar más
                </Button>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="sticky top-[calc(var(--app-navbar-height)+1rem)] hidden lg:block">
        <Card className="h-[calc(100dvh-var(--app-navbar-height)-9.5rem)] min-h-[30rem] rounded-3xl border border-default-200/80 bg-content1 shadow-soft">
          <CardBody className="p-5">
            {!mobileOpen && detail ? (
              detail
            ) : (
              <div className="m-auto flex flex-col items-center gap-3 px-8 text-center">
                <Icon icon="material-symbols:forum-outline" width={32} className="text-primary" aria-hidden="true" />
                <h3 className="text-base font-bold text-foreground">Elige una conversación</h3>
                <p className="max-w-sm text-sm text-default-500">
                  Verás los datos del evento, el enlace enviado y podrás responder por WhatsApp.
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
        size="full"
        scrollBehavior="inside"
      >
        <ModalContent aria-label={selected ? `Chat con ${clientLabel(selected)}` : "Chat"}>
          <ModalBody className="overflow-y-auto p-4">{detail}</ModalBody>
        </ModalContent>
      </Modal>
    </div>
  );
}
