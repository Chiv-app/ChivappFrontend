"use client";

import { useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import type { AssistantConversationOut } from "@/lib/assistant";
import {
  isNativeContactPickerSupported,
  pickNativeContacts,
  type ImportedContact,
} from "@/lib/contact-import";
import BlockedList, {
  MAX_BLOCKED,
  addBlocked,
  blockedKey,
  type BlockedContacts,
} from "./blocked-list";
import { conversationAiState } from "./conversation-status";
import { clientLabel, extraContact } from "./conversation-text";

type ModalTab = "blocked" | "recent" | "paused";

/** Agenda, chats recientes y chats pausados: todo lo que alimenta la lista de personas bloqueadas. */
export default function BlockedContactsModal({
  isOpen,
  onOpenChange,
  blocked,
  importedCandidates,
  onClearImportedCandidates,
  conversations,
  onSave,
  onUploadFileClick,
  onReactivateConversation,
  onBlockConversation,
  onUnblockConversation,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  blocked: BlockedContacts;
  importedCandidates: ImportedContact[];
  onClearImportedCandidates: () => void;
  conversations: AssistantConversationOut[];
  /** Devuelve true si se guardó. */
  onSave: (next: BlockedContacts) => Promise<boolean>;
  onUploadFileClick: () => void;
  onReactivateConversation: (conv: AssistantConversationOut) => Promise<void>;
  onBlockConversation: (conv: AssistantConversationOut) => Promise<void>;
  onUnblockConversation: (conv: AssistantConversationOut) => Promise<void>;
}) {
  const [tab, setTab] = useState<ModalTab>("blocked");
  const [importQuery, setImportQuery] = useState("");
  const [selectedImportPhones, setSelectedImportPhones] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickingNative, setPickingNative] = useState(false);
  const [savingImport, setSavingImport] = useState(false);

  const nativePickerAvailable = useMemo(() => isNativeContactPickerSupported(), []);
  const isImportPickerMode = importedCandidates.length > 0;
  const selectedSet = useMemo(
    () => new Set(selectedImportPhones),
    [selectedImportPhones],
  );

  const chats = conversations.filter(
    (c) => c.channel === "whatsapp" && Boolean(c.has_contact ?? c.client_phone),
  );
  // Un chat bloqueado no se «reactiva»: se desbloquea.
  const paused = chats.filter((c) => {
    const state = conversationAiState(c);
    return state.canToggle && !state.active;
  });

  const filteredCandidates = useMemo(() => {
    const q = importQuery.trim().toLowerCase();
    if (!q) return importedCandidates;
    return importedCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
    );
  }, [importedCandidates, importQuery]);

  async function saveContacts(contacts: ImportedContact[]): Promise<boolean> {
    const next = addBlocked(blocked, contacts);
    if (next.phones.length > MAX_BLOCKED) {
      addToast({
        title: `Puedes bloquear hasta ${MAX_BLOCKED} personas`,
        description: "Elige menos contactos o quita algunos de tu lista.",
        color: "warning",
      });
      return false;
    }
    return onSave(next);
  }

  async function handleNativePick() {
    setPickingNative(true);
    try {
      const picked = await pickNativeContacts();
      if (picked.length > 0) await saveContacts(picked);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        addToast({
          title: "No se pudo abrir tu agenda",
          description: "Puedes importar un archivo .vcf o .csv.",
          color: "warning",
        });
      }
    } finally {
      setPickingNative(false);
    }
  }

  function toggleCandidate(phone: string) {
    setSelectedImportPhones((prev) =>
      prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone],
    );
  }

  function selectAllVisibleCandidates() {
    const selectable = filteredCandidates
      .filter((c) => !blocked.phones.includes(blockedKey(c.phone)))
      .map((c) => c.phone);
    setSelectedImportPhones((prev) => Array.from(new Set([...prev, ...selectable])));
  }

  function clearSelectedCandidates() {
    setSelectedImportPhones([]);
  }

  function handleCloseImportPicker() {
    setSelectedImportPhones([]);
    setImportQuery("");
    onClearImportedCandidates();
  }

  async function handleConfirmImportedSelection() {
    setSavingImport(true);
    try {
      const saved = await saveContacts(
        importedCandidates.filter((c) => selectedSet.has(c.phone)),
      );
      if (saved) handleCloseImportPicker();
    } finally {
      setSavingImport(false);
    }
  }

  async function run(id: string, action: () => Promise<void>) {
    setBusyId(id);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  }

  const tabs: { key: ModalTab; label: string }[] = [
    { key: "blocked", label: `Bloqueados (${blocked.phones.length})` },
    { key: "recent", label: `Chats (${chats.length})` },
    { key: "paused", label: `IA en pausa (${paused.length})` },
  ];
  const list = tab === "recent" ? chats : paused;

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) handleCloseImportPicker();
        onOpenChange(open);
      }}
      closeButton={<ModalCloseButton aria-label="Cerrar personas bloqueadas" />}
      size="lg"
      scrollBehavior="inside"
      backdrop="blur"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1 pr-14">
          <span className="flex items-center gap-2">
            <Icon
              icon={isImportPickerMode ? "lucide:user-check" : "lucide:shield-ban"}
              width={20}
              className={isImportPickerMode ? "text-primary" : "text-danger"}
              aria-hidden="true"
            />
            {isImportPickerMode ? "Elige a quiénes bloquear" : "A quiénes no responder"}
          </span>
          <span className="text-xs font-normal text-default-500">
            {isImportPickerMode
              ? "Marca los contactos a los que tu asistente no debe responder. Los demás no salen de tu navegador."
              : "Tu asistente responde a todos, menos a las personas que elijas aquí."}
          </span>
        </ModalHeader>

        <ModalBody className="flex flex-col gap-3">
          {isImportPickerMode ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-default-600">
                  {importedCandidates.length} contactos leídos ·{" "}
                  <span className="text-primary-text">
                    {selectedImportPhones.length} seleccionado
                    {selectedImportPhones.length === 1 ? "" : "s"}
                  </span>
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="flat"
                    radius="full"
                    className="min-h-11 font-semibold"
                    onPress={selectAllVisibleCandidates}
                  >
                    Seleccionar visibles
                  </Button>
                  {selectedImportPhones.length > 0 ? (
                    <Button
                      size="sm"
                      variant="light"
                      radius="full"
                      className="min-h-11 font-semibold"
                      onPress={clearSelectedCandidates}
                    >
                      Limpiar
                    </Button>
                  ) : null}
                </div>
              </div>

              <Input
                size="sm"
                variant="bordered"
                radius="full"
                aria-label="Buscar en contactos importados"
                placeholder="Buscar por nombre o número..."
                startContent={
                  <Icon icon="lucide:search" width={15} className="text-default-400" />
                }
                value={importQuery}
                onValueChange={setImportQuery}
              />

              {filteredCandidates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-default-200 p-6 text-center text-xs text-default-500">
                  Ningún contacto coincide con «{importQuery}».
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-default-200/70 rounded-2xl border border-default-200/80 bg-content1 max-h-[45dvh] overflow-y-auto">
                  {filteredCandidates.slice(0, 300).map((contact) => {
                    const alreadyExcluded = blocked.phones.includes(blockedKey(contact.phone));
                    const isChecked = alreadyExcluded || selectedSet.has(contact.phone);
                    return (
                      <label
                        key={contact.phone}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                          alreadyExcluded
                            ? "opacity-65 cursor-default"
                            : "hover:bg-default-50 cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Checkbox
                            isSelected={isChecked}
                            isDisabled={alreadyExcluded}
                            onValueChange={() => toggleCandidate(contact.phone)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {contact.name || contact.phone}
                            </p>
                            {contact.name ? (
                              <p className="text-xs text-default-500 tabular-nums">
                                {contact.phone}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        {alreadyExcluded ? (
                          <Chip size="sm" variant="flat" color="default" className="text-[11px] shrink-0">
                            Ya bloqueado
                          </Chip>
                        ) : null}
                      </label>
                    );
                  })}
                  {filteredCandidates.length > 300 ? (
                    <p className="px-3.5 py-2 text-xs text-default-500 text-center">
                      Mostrando 300 de {filteredCandidates.length}. Usa el buscador para filtrar más rápido.
                    </p>
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Acciones rápidas de importación */}
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {nativePickerAvailable ? (
                    <Button
                      color="primary"
                      radius="full"
                      className="min-h-11 font-semibold"
                      isLoading={pickingNative}
                      startContent={<Icon icon="lucide:contact-round" width={15} />}
                      onPress={() => void handleNativePick()}
                    >
                      Elegir de mi celular
                    </Button>
                  ) : null}
                  <Button
                    variant={nativePickerAvailable ? "flat" : "solid"}
                    color={nativePickerAvailable ? "default" : "primary"}
                    radius="full"
                    className="min-h-11 font-semibold"
                    startContent={<Icon icon="lucide:upload" width={14} />}
                    onPress={onUploadFileClick}
                  >
                    Importar agenda (.vcf / .csv)
                  </Button>
                </div>
                <p className="text-xs text-default-600 leading-relaxed">
                  {nativePickerAvailable
                    ? "Abre tu agenda para marcar familia o amigos al instante, o importa un archivo .vcf / .csv para elegirlos con casillas."
                    : "Sube tus contactos exportados desde iPhone, Android o Google Contactos (.vcf / .csv) y marca solo a quiénes NO quieres que responda la IA."}
                </p>
              </div>

              <div
                role="group"
                aria-label="Qué ver"
                className="grid grid-cols-3 gap-1 rounded-2xl border border-default-200 bg-default-100/70 p-1"
              >
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={tab === t.key}
                    onClick={() => setTab(t.key)}
                    className={`min-h-11 cursor-pointer rounded-xl px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
                      tab === t.key
                        ? "bg-primary text-primary-foreground"
                        : "text-default-700 hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "blocked" ? (
                <BlockedList blocked={blocked} onSave={onSave} />
              ) : list.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-default-200 p-6 text-center text-sm text-default-500">
                  {tab === "recent"
                    ? "Aún no hay chats de WhatsApp."
                    : "La IA no está en pausa en ningún chat."}
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-default-200/70 rounded-2xl border border-default-200/80 bg-content1">
                  {list.map((conv) => {
                    const isBlocked = Boolean(conv.is_blocked);
                    const contact = extraContact(conv);
                    return (
                      <li
                        key={conv.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2"
                      >
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {clientLabel(conv)}
                          </p>
                          <p className="text-xs text-default-500">
                            {contact ? `${contact} · ` : ""}
                            {conversationAiState(conv).label}
                          </p>
                          {tab === "paused" && conv.escalation_reason && (
                            <p className="text-xs text-default-600">
                              {conv.escalation_reason}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {tab === "paused" && (
                            <Button
                              variant="flat"
                              color="success"
                              className="min-h-11"
                              isLoading={busyId === `reactivate-${conv.id}`}
                              onPress={() =>
                                void run(`reactivate-${conv.id}`, () =>
                                  onReactivateConversation(conv),
                                )
                              }
                            >
                              Reactivar IA
                            </Button>
                          )}
                          <Button
                            variant="light"
                            color={isBlocked ? "default" : "danger"}
                            className="min-h-11"
                            isLoading={busyId === conv.id}
                            onPress={() =>
                              void run(conv.id, () =>
                                isBlocked
                                  ? onUnblockConversation(conv)
                                  : onBlockConversation(conv),
                              )
                            }
                          >
                            {isBlocked ? "Desbloquear" : "Bloquear"}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </ModalBody>

        <ModalFooter>
          {isImportPickerMode ? (
            <div className="flex w-full items-center justify-between gap-2">
              <Button
                variant="light"
                className="min-h-11"
                onPress={handleCloseImportPicker}
              >
                Cancelar
              </Button>
              <Button
                color="primary"
                className="min-h-11 font-bold"
                isLoading={savingImport}
                isDisabled={selectedImportPhones.length === 0}
                onPress={() => void handleConfirmImportedSelection()}
              >
                Bloquear {selectedImportPhones.length} contacto
                {selectedImportPhones.length === 1 ? "" : "s"}
              </Button>
            </div>
          ) : (
            <Button
              variant="flat"
              className="min-h-11 font-semibold"
              onPress={() => onOpenChange(false)}
            >
              Cerrar
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
