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
  normalizeContactPhone,
  pickNativeContacts,
  type ImportedContact,
} from "@/lib/contact-import";

export default function BlockedContactsModal({
  isOpen,
  onOpenChange,
  ignoredPhones,
  ignoredContactLabels,
  importedCandidates,
  onClearImportedCandidates,
  conversations,
  saving,
  onSaveIgnoredContacts,
  onUploadFileClick,
  onReactivateConversation,
  onBlockConversation,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  ignoredPhones: string[];
  ignoredContactLabels: Record<string, string>;
  importedCandidates: ImportedContact[];
  onClearImportedCandidates: () => void;
  conversations: AssistantConversationOut[];
  saving: boolean;
  onSaveIgnoredContacts: (
    nextPhones: string[],
    nextLabels: Record<string, string>,
  ) => Promise<void>;
  onUploadFileClick: () => void;
  onReactivateConversation: (conv: AssistantConversationOut) => Promise<void>;
  onBlockConversation: (conv: AssistantConversationOut) => Promise<void>;
}) {
  const [tab, setTab] = useState<"excluded" | "recent" | "spam">("excluded");
  const [query, setQuery] = useState("");
  const [importQuery, setImportQuery] = useState("");
  const [selectedImportPhones, setSelectedImportPhones] = useState<string[]>([]);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickingNative, setPickingNative] = useState(false);

  const nativePickerAvailable = useMemo(() => isNativeContactPickerSupported(), []);

  const normalizedIgnoredSet = useMemo(
    () => new Set(ignoredPhones.map((p) => normalizeContactPhone(p) || p)),
    [ignoredPhones],
  );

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

  const recentWhatsAppChats = useMemo(
    () =>
      conversations.filter(
        (c) => c.channel === "whatsapp" && Boolean(c.client_phone),
      ),
    [conversations],
  );

  const filteredPhones = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ignoredPhones;
    return ignoredPhones.filter((p) => {
      const label = (ignoredContactLabels[p] || "").toLowerCase();
      return p.toLowerCase().includes(q) || label.includes(q);
    });
  }, [ignoredPhones, ignoredContactLabels, query]);

  const filteredRecent = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recentWhatsAppChats;
    return recentWhatsAppChats.filter(
      (c) =>
        (c.client_name || "").toLowerCase().includes(q) ||
        (c.client_phone || "").toLowerCase().includes(q),
    );
  }, [recentWhatsAppChats, query]);

  const filteredSpam = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return spamConversations;
    return spamConversations.filter(
      (c) =>
        (c.client_name || "").toLowerCase().includes(q) ||
        (c.client_phone || "").toLowerCase().includes(q),
    );
  }, [spamConversations, query]);

  const filteredCandidates = useMemo(() => {
    const q = importQuery.trim().toLowerCase();
    if (!q) return importedCandidates;
    return importedCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
    );
  }, [importedCandidates, importQuery]);

  const selectedSet = useMemo(
    () => new Set(selectedImportPhones),
    [selectedImportPhones],
  );

  const isImportPickerMode = importedCandidates.length > 0;

  async function handleAddSingle() {
    const norm = normalizeContactPhone(newPhone);
    if (!norm) return;
    const nextPhones = ignoredPhones.includes(norm)
      ? ignoredPhones
      : [...ignoredPhones, norm].slice(0, 1000);
    const nextLabels = { ...ignoredContactLabels };
    if (newName.trim()) {
      nextLabels[norm] = newName.trim().slice(0, 80);
    }
    await onSaveIgnoredContacts(nextPhones, nextLabels);
    setNewName("");
    setNewPhone("");
  }

  async function handleRemovePhone(phone: string) {
    setBusyId(phone);
    try {
      const nextPhones = ignoredPhones.filter((p) => p !== phone);
      const nextLabels = { ...ignoredContactLabels };
      delete nextLabels[phone];
      await onSaveIgnoredContacts(nextPhones, nextLabels);
    } finally {
      setBusyId(null);
    }
  }

  async function handleNativePick() {
    setPickingNative(true);
    try {
      const picked = await pickNativeContacts();
      if (picked.length === 0) return;
      const mergedPhones = Array.from(
        new Set([...ignoredPhones, ...picked.map((c) => c.phone)]),
      ).slice(0, 1000);
      const nextLabels = { ...ignoredContactLabels };
      for (const c of picked) {
        if (c.name) nextLabels[c.phone] = c.name;
      }
      await onSaveIgnoredContacts(mergedPhones, nextLabels);
      addToast({
        title: `${picked.length} contacto${picked.length === 1 ? "" : "s"} excluido${picked.length === 1 ? "" : "s"}`,
        description: "Tu asistente ya no les responderá.",
        color: "success",
      });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        addToast({
          title: "No se pudo abrir tu agenda",
          description: "Puedes usar el botón «Importar .vcf / .csv» como alternativa.",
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
      .filter((c) => !normalizedIgnoredSet.has(c.phone))
      .map((c) => c.phone);
    setSelectedImportPhones((prev) => Array.from(new Set([...prev, ...selectable])));
  }

  function clearSelectedCandidates() {
    setSelectedImportPhones([]);
  }

  async function handleConfirmImportedSelection() {
    const chosen = importedCandidates.filter((c) => selectedSet.has(c.phone));
    if (chosen.length === 0) {
      onClearImportedCandidates();
      setImportQuery("");
      setSelectedImportPhones([]);
      return;
    }
    const mergedPhones = Array.from(
      new Set([...ignoredPhones, ...chosen.map((c) => c.phone)]),
    ).slice(0, 1000);
    const nextLabels = { ...ignoredContactLabels };
    for (const c of chosen) {
      if (c.name) nextLabels[c.phone] = c.name;
    }
    await onSaveIgnoredContacts(mergedPhones, nextLabels);
    addToast({
      title: `${chosen.length} contacto${chosen.length === 1 ? "" : "s"} excluido${chosen.length === 1 ? "" : "s"}`,
      description: "Tu asistente omitirá estos números automáticamente.",
      color: "success",
    });
    setSelectedImportPhones([]);
    setImportQuery("");
    onClearImportedCandidates();
  }

  function handleCloseImportPicker() {
    setSelectedImportPhones([]);
    setImportQuery("");
    onClearImportedCandidates();
  }

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          handleCloseImportPicker();
        }
        onOpenChange(open);
      }}
      closeButton={<ModalCloseButton aria-label="Cerrar contactos bloqueados" />}
      size="lg"
      scrollBehavior="inside"
      backdrop="blur"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Icon
              icon={isImportPickerMode ? "lucide:user-check" : "lucide:shield-ban"}
              width={20}
              className={isImportPickerMode ? "text-primary" : "text-danger"}
            />
            <span>
              {isImportPickerMode
                ? "Elige a quiénes NO responder"
                : "Contactos excluidos del asistente"}
            </span>
          </div>
          <p className="text-xs font-normal text-default-500">
            {isImportPickerMode
              ? "Marca los contactos que deseas excluir. Los no seleccionados nunca salen de tu navegador."
              : "Administra los contactos a los que tu IA no responde y los chats pausados."}
          </p>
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
                    className="text-xs font-semibold"
                    onPress={selectAllVisibleCandidates}
                  >
                    Seleccionar visibles
                  </Button>
                  {selectedImportPhones.length > 0 ? (
                    <Button
                      size="sm"
                      variant="light"
                      radius="full"
                      className="text-xs font-semibold text-default-500"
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
                    const alreadyExcluded = normalizedIgnoredSet.has(contact.phone);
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
                            Ya excluido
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
                      size="sm"
                      color="primary"
                      radius="full"
                      className="text-xs font-bold"
                      isLoading={pickingNative}
                      startContent={<Icon icon="lucide:contact-round" width={15} />}
                      onPress={() => void handleNativePick()}
                    >
                      Elegir de mi celular
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant={nativePickerAvailable ? "flat" : "solid"}
                    color={nativePickerAvailable ? "default" : "primary"}
                    radius="full"
                    className="text-xs font-semibold"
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

              {/* Selector de vista */}
              <div className="inline-flex flex-wrap rounded-full border border-default-200 bg-default-100/70 p-1 w-fit">
                <button
                  type="button"
                  onClick={() => setTab("excluded")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === "excluded"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-default-600 hover:text-foreground"
                  }`}
                >
                  Excluidos ({ignoredPhones.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("recent")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === "recent"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-default-600 hover:text-foreground"
                  }`}
                >
                  Chats recientes ({recentWhatsAppChats.length})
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
                  Anti-spam ({spamConversations.length})
                </button>
              </div>

              <Input
                size="sm"
                variant="bordered"
                radius="full"
                aria-label="Buscar contacto"
                placeholder="Buscar por nombre o número..."
                startContent={
                  <Icon icon="lucide:search" width={15} className="text-default-400" />
                }
                value={query}
                onValueChange={setQuery}
              />

              {tab === "excluded" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <Input
                      size="sm"
                      variant="bordered"
                      radius="lg"
                      aria-label="Nombre del contacto (opcional)"
                      placeholder="Nombre (opcional, ej. Mamá)"
                      value={newName}
                      onValueChange={setNewName}
                    />
                    <Input
                      size="sm"
                      variant="bordered"
                      radius="lg"
                      aria-label="Agregar número a excluir"
                      placeholder="Número (ej. 999888777)"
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
                        ? "Aún no tienes contactos excluidos. Elígelos desde tu celular, sube tu agenda o agrégalos arriba."
                        : "Ningún contacto coincide con tu búsqueda."}
                    </div>
                  ) : (
                    <div className="flex flex-col divide-y divide-default-200/70 rounded-2xl border border-default-200/80 bg-content1">
                      {filteredPhones.map((phone) => {
                        const label = ignoredContactLabels[phone];
                        return (
                          <div
                            key={phone}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                icon="lucide:phone-off"
                                width={15}
                                className="text-danger shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground truncate">
                                  {label || phone}
                                </p>
                                {label ? (
                                  <p className="text-xs text-default-500 tabular-nums">
                                    {phone}
                                  </p>
                                ) : null}
                              </div>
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
                        );
                      })}
                    </div>
                  )}
                </>
              ) : tab === "recent" ? (
                filteredRecent.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-default-200 p-6 text-center text-xs text-default-500">
                    Aún no hay chats recientes de WhatsApp para mostrar.
                  </div>
                ) : (
                  <div className="flex flex-col divide-y divide-default-200/70 rounded-2xl border border-default-200/80 bg-content1">
                    {filteredRecent.map((conv) => {
                      const norm = normalizeContactPhone(conv.client_phone || "");
                      const isExcluded = Boolean(norm && normalizedIgnoredSet.has(norm));
                      return (
                        <div
                          key={conv.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {conv.client_name || conv.client_phone}
                            </p>
                            {conv.client_name && conv.client_phone ? (
                              <p className="text-xs text-default-500 tabular-nums">
                                {conv.client_phone}
                              </p>
                            ) : null}
                          </div>
                          {isExcluded ? (
                            <Chip size="sm" variant="flat" color="danger" className="text-xs">
                              Excluido
                            </Chip>
                          ) : (
                            <Button
                              size="sm"
                              variant="flat"
                              color="danger"
                              radius="full"
                              className="text-xs font-semibold shrink-0"
                              isLoading={busyId === conv.id}
                              onPress={async () => {
                                setBusyId(conv.id);
                                try {
                                  await onBlockConversation(conv);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                            >
                              No responder
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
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
                          <span className="text-sm font-bold text-foreground truncate">
                            {conv.client_name || conv.client_phone || "Contacto"}
                          </span>
                          <Chip size="sm" color="warning" variant="flat" className="text-[10px]">
                            Pausado
                          </Chip>
                        </div>
                        {conv.client_phone && (
                          <p className="text-xs text-default-500 tabular-nums">
                            {conv.client_phone}
                          </p>
                        )}
                        {conv.escalation_reason && (
                          <p className="text-xs text-default-600 mt-1">
                            {conv.escalation_reason}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="flat"
                          color="success"
                          radius="full"
                          className="text-xs font-semibold"
                          isLoading={busyId === `reactivate-${conv.id}`}
                          onPress={async () => {
                            setBusyId(`reactivate-${conv.id}`);
                            try {
                              await onReactivateConversation(conv);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          Reactivar IA
                        </Button>
                        <Button
                          size="sm"
                          variant="light"
                          color="danger"
                          radius="full"
                          className="text-xs font-semibold"
                          isLoading={busyId === `block-${conv.id}`}
                          onPress={async () => {
                            setBusyId(`block-${conv.id}`);
                            try {
                              await onBlockConversation(conv);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                        >
                          Excluir siempre
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </ModalBody>

        <ModalFooter>
          {isImportPickerMode ? (
            <div className="w-full flex items-center justify-between gap-2">
              <Button
                variant="light"
                radius="full"
                className="font-semibold"
                onPress={handleCloseImportPicker}
              >
                Cancelar
              </Button>
              <Button
                color="primary"
                radius="full"
                className="font-bold"
                isLoading={saving}
                isDisabled={selectedImportPhones.length === 0}
                onPress={() => void handleConfirmImportedSelection()}
              >
                Excluir {selectedImportPhones.length} contacto
                {selectedImportPhones.length === 1 ? "" : "s"}
              </Button>
            </div>
          ) : (
            <Button
              variant="flat"
              radius="full"
              className="font-semibold"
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
