"use client";

import { useMemo, useState } from "react";
import {
  Button,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import type { AssistantConversationOut } from "@/lib/assistant";

export default function BlockedContactsModal({
  isOpen,
  onOpenChange,
  ignoredPhones,
  conversations,
  saving,
  onSaveIgnoredPhones,
  onUploadFileClick,
  onReactivateConversation,
  onBlockConversation,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  ignoredPhones: string[];
  conversations: AssistantConversationOut[];
  saving: boolean;
  onSaveIgnoredPhones: (nextPhones: string[]) => Promise<void>;
  onUploadFileClick: () => void;
  onReactivateConversation: (conv: AssistantConversationOut) => Promise<void>;
  onBlockConversation: (conv: AssistantConversationOut) => Promise<void>;
}) {
  const [tab, setTab] = useState<"excluded" | "spam">("excluded");
  const [query, setQuery] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const spamConversations = useMemo(
    () =>
      conversations.filter((c) => {
        const reason = (c.escalation_reason || "").toLowerCase();
        return (
          c.status === "paused_by_musician" &&
          (reason.includes("anti-spam") ||
            reason.includes("inusual") ||
            reason.includes("excluido"))
        );
      }),
    [conversations],
  );

  const filteredPhones = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ignoredPhones;
    return ignoredPhones.filter((p) => p.toLowerCase().includes(q));
  }, [ignoredPhones, query]);

  const filteredSpam = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return spamConversations;
    return spamConversations.filter(
      (c) =>
        (c.client_name || "").toLowerCase().includes(q) ||
        (c.client_phone || "").toLowerCase().includes(q),
    );
  }, [spamConversations, query]);

  async function handleAddSingle() {
    const digits = newPhone.replace(/\D/g, "").trim();
    if (digits.length < 7) return;
    if (ignoredPhones.includes(digits)) {
      setNewPhone("");
      return;
    }
    const next = [...ignoredPhones, digits].slice(0, 1000);
    await onSaveIgnoredPhones(next);
    setNewPhone("");
  }

  async function handleRemovePhone(phone: string) {
    setBusyId(phone);
    try {
      await onSaveIgnoredPhones(ignoredPhones.filter((p) => p !== phone));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      closeButton={<ModalCloseButton aria-label="Cerrar contactos bloqueados" />}
      size="lg"
      scrollBehavior="inside"
      backdrop="blur"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Icon icon="lucide:shield-ban" width={20} className="text-danger" />
            <span>Contactos bloqueados por el asistente</span>
          </div>
          <p className="text-xs font-normal text-default-500">
            Administra los números a los que tu IA no responde y los chats pausados por actividad inusual.
          </p>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-3">
          {/* Selector de vista */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-full border border-default-200 bg-default-100/70 p-1">
              <button
                type="button"
                onClick={() => setTab("excluded")}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === "excluded"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-default-600 hover:text-foreground"
                }`}
              >
                Lista de excluidos ({ignoredPhones.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("spam")}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === "spam"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-default-600 hover:text-foreground"
                }`}
              >
                Pausados / anti-spam ({spamConversations.length})
              </button>
            </div>

            {tab === "excluded" && (
              <Button
                size="sm"
                variant="flat"
                radius="full"
                className="text-xs font-semibold"
                startContent={<Icon icon="lucide:upload" width={14} />}
                onPress={onUploadFileClick}
              >
                Subir .vcf / .csv
              </Button>
            )}
          </div>

          <Input
            size="sm"
            variant="bordered"
            radius="full"
            aria-label="Buscar contacto bloqueado"
            placeholder="Buscar por número o nombre..."
            startContent={<Icon icon="lucide:search" width={15} className="text-default-400" />}
            value={query}
            onValueChange={setQuery}
          />

          {tab === "excluded" ? (
            <>
              <div className="flex items-center gap-2">
                <Input
                  size="sm"
                  variant="bordered"
                  radius="lg"
                  aria-label="Agregar número a excluir"
                  placeholder="Agregar número (ej. 999888777)"
                  value={newPhone}
                  onValueChange={setNewPhone}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddSingle();
                    }
                  }}
                />
                <Button
                  size="sm"
                  color="primary"
                  radius="full"
                  className="font-semibold shrink-0"
                  isLoading={saving}
                  isDisabled={newPhone.replace(/\D/g, "").length < 7}
                  onPress={() => void handleAddSingle()}
                >
                  Excluir
                </Button>
              </div>

              {filteredPhones.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-default-200 p-6 text-center text-xs text-default-500">
                  {ignoredPhones.length === 0
                    ? "Aún no tienes números excluidos. Puedes agregarlos aquí o subir tus contactos."
                    : "Ningún número coincide con tu búsqueda."}
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-default-200/70 rounded-2xl border border-default-200/80 bg-content1">
                  {filteredPhones.map((phone) => (
                    <div
                      key={phone}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon
                          icon="lucide:phone-off"
                          width={15}
                          className="text-danger shrink-0"
                        />
                        <span className="text-sm font-semibold tabular-nums truncate">
                          {phone}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="light"
                        color="danger"
                        radius="full"
                        className="text-xs font-semibold shrink-0"
                        isLoading={busyId === phone}
                        onPress={() => void handleRemovePhone(phone)}
                      >
                        Quitar
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : filteredSpam.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-default-200 p-6 text-center text-xs text-default-500">
              No hay chats pausados por anti-spam o bloqueo reciente.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredSpam.map((conv) => (
                <div
                  key={conv.id}
                  className="rounded-2xl border border-default-200/80 bg-content1 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-foreground truncate">
                        {conv.client_name || "Contacto"}
                      </p>
                      {conv.client_phone && (
                        <Chip size="sm" variant="flat" className="tabular-nums">
                          {conv.client_phone}
                        </Chip>
                      )}
                    </div>
                    {conv.escalation_reason && (
                      <p className="text-xs text-warning-600 mt-1">
                        {conv.escalation_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      color="success"
                      variant="flat"
                      radius="full"
                      className="text-xs font-semibold"
                      isLoading={busyId === `react-${conv.id}`}
                      onPress={async () => {
                        setBusyId(`react-${conv.id}`);
                        try {
                          await onReactivateConversation(conv);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      Reactivar IA
                    </Button>
                    {conv.client_phone && (
                      <Button
                        size="sm"
                        color="danger"
                        variant="light"
                        radius="full"
                        className="text-xs font-semibold"
                        isLoading={busyId === `blk-${conv.id}`}
                        onPress={async () => {
                          setBusyId(`blk-${conv.id}`);
                          try {
                            await onBlockConversation(conv);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        Pasar a excluidos
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ModalBody>

        <ModalFooter>
          <Button radius="full" variant="flat" onPress={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
