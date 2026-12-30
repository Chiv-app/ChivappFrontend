"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
  Switch,
  addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { parseContactsFile, type ImportedContact } from "@/lib/contact-import";
import { PROFILE_VERIFICATION_INVALIDATED_EVENT } from "@/lib/profiles";
import {
  blockAssistantContact,
  connectWhatsAppEmbeddedSignup,
  disconnectWhatsAppChannel,
  getAssistantConfig,
  getAssistantConversation,
  getWhatsAppChannel,
  listAssistantPending,
  resumeAssistantConversation,
  sendManualAssistantReply,
  unblockAssistantContact,
  updateAssistantConfig,
  updateAssistantConversationStatus,
  updateWhatsAppChannel,
  type AssistantBulkAction,
  type AssistantConversationOut,
  type AssistantPendingQuestion,
  type MusicianWhatsAppChannelOut,
  type MusicianWhatsAppChannelUpdate,
} from "@/lib/assistant";
import {
  EmbeddedSignupCancelled,
  preloadFacebookSdk,
  runEmbeddedSignup,
} from "@/lib/whatsapp-embedded-signup";
import AssistantUsageBanner from "@/components/musician/assistant-usage-banner";
import BlockedContactsModal from "@/components/musician/assistant/blocked-contacts-modal";
import type { BlockedContacts } from "@/components/musician/assistant/blocked-list";
import { conversationAiState } from "@/components/musician/assistant/conversation-status";
import {
  clientLabel,
  conversationToText,
} from "@/components/musician/assistant/conversation-text";
import ConversationsTab from "@/components/musician/assistant/conversations-tab";
import { useInbox } from "@/components/musician/assistant/use-inbox";
import AssistantHomeTab from "@/components/musician/assistant/home-tab";
import AssistantPendingTab from "@/components/musician/assistant/pending-tab";
import { useSimulator } from "@/components/musician/assistant/simulator-card";
import TrainingStudio from "@/components/musician/assistant/training-studio";
import { useTraining } from "@/components/musician/assistant/use-training";
import { useUnsavedGuard } from "@/components/musician/assistant/use-unsaved-guard";
import WhatsAppTab, {
  ReconnectBanner,
} from "@/components/musician/assistant/whatsapp-tab";
import {
  LoadErrorCard,
  conversationsNeedingMusician,
  errorText,
  type AssistantTabKey,
} from "@/components/musician/assistant/shared";

type PrimaryTab = "home" | "training" | "pending" | "conversations" | "whatsapp";

const PRIMARY_TABS: { key: PrimaryTab; label: string; icon: string }[] = [
  { key: "home", label: "Resumen", icon: "material-symbols:home-outline" },
  {
    key: "training",
    label: "Entrenar la IA",
    icon: "material-symbols:smart-toy-outline",
  },
  {
    key: "pending",
    label: "Pendientes",
    icon: "material-symbols:pending-actions",
  },
  {
    key: "conversations",
    label: "Conversaciones",
    icon: "material-symbols:forum-outline",
  },
  { key: "whatsapp", label: "WhatsApp", icon: "mdi:whatsapp" },
];

const TRAINING_KEYS = [
  "training",
  "zones",
  "knowledge",
  "voice",
  "flow",
  "versions",
] as const;
type TrainingKey = (typeof TRAINING_KEYS)[number];

const isTrainingKey = (key: string): key is TrainingKey =>
  (TRAINING_KEYS as readonly string[]).includes(key);

const isTabKey = (key: string | null): key is AssistantTabKey =>
  Boolean(key) &&
  (isTrainingKey(key as string) || PRIMARY_TABS.some((t) => t.key === key));

function failToast(title: string, err: unknown) {
  addToast({
    title,
    description: errorText(err, "Intenta nuevamente."),
    color: "danger",
  });
}

/** Por debajo de este ancho el chat se abre en una ventana y no al lado de la lista. */
const isNarrowScreen = () =>
  typeof window !== "undefined" && window.innerWidth < 1024;

/** Resultado de una parte de la carga: o llegó, o se sabe por qué no. */
type Loaded<T> = { data: T; error: null } | { data: null; error: string };

async function attempt<T>(
  request: Promise<T>,
  fallback: string,
): Promise<Loaded<T>> {
  try {
    return { data: await request, error: null };
  } catch (err: unknown) {
    return { data: null, error: errorText(err, fallback) };
  }
}

export default function MusicianAssistantView() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Los avisos enlazan con `?id=<chat>` o `?tab=<sección>`; `conv` es el nombre anterior.
  const urlConvId = searchParams.get("id") ?? searchParams.get("conv");
  const urlTab = searchParams.get("tab");

  const baseId = useId();
  const [activeTab, setActiveTab] = useState<AssistantTabKey>(
    urlConvId ? "conversations" : isTabKey(urlTab) ? urlTab : "home",
  );
  // Al volver a «Entrenar la IA» se abre la última sección vista.
  const [lastSection, setLastSection] = useState<TrainingKey>(
    isTrainingKey(activeTab) ? activeTab : "training",
  );
  const tabRefs = useRef<Partial<Record<PrimaryTab, HTMLButtonElement | null>>>(
    {},
  );

  const training = useTraining();
  const { hydrate, config, profileId, hasUnsaved } = training;
  const { pendingHref, cancel: cancelExit } = useUnsavedGuard(hasUnsaved);

  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [channel, setChannel] = useState<MusicianWhatsAppChannelOut | null>(
    null,
  );
  const [channelError, setChannelError] = useState<string | null>(null);
  const [pending, setPending] = useState<AssistantPendingQuestion[]>([]);
  const [pendingError, setPendingError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const [togglingEnabled, setTogglingEnabled] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    urlConvId,
  );
  const [mobileChatOpen, setMobileChatOpen] = useState(
    () => Boolean(urlConvId) && isNarrowScreen(),
  );
  // Un aviso abierto con la pantalla ya cargada cambia la dirección, no el componente.
  const urlKey = `${urlConvId ?? ""}|${urlTab ?? ""}`;
  const [seenUrl, setSeenUrl] = useState(urlKey);
  if (urlKey !== seenUrl) {
    setSeenUrl(urlKey);
    if (urlConvId) {
      setSelectedConvId(urlConvId);
      setMobileChatOpen(isNarrowScreen());
      setActiveTab("conversations");
    } else if (isTabKey(urlTab)) {
      if (isTrainingKey(urlTab)) setLastSection(urlTab);
      setActiveTab(urlTab);
    }
  }
  const [refreshing, setRefreshing] = useState(false);
  const [busyConvId, setBusyConvId] = useState<string | null>(null);
  const [resumingId, setResumingId] = useState<string | null>(null);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [importedContacts, setImportedContacts] = useState<ImportedContact[]>(
    [],
  );
  const contactFileRef = useRef<HTMLInputElement | null>(null);
  const [exitSaving, setExitSaving] = useState(false);

  const inbox = useInbox({ selectedId: selectedConvId });
  const {
    chats: conversations,
    error: conversationsError,
    reload: reloadInbox,
    refresh: refreshConversations,
    bulk: bulkConversations,
  } = inbox;
  const [confirmDelete, setConfirmDelete] = useState<
    AssistantConversationOut[] | "tests" | null
  >(null);
  const [confirmBlock, setConfirmBlock] =
    useState<AssistantConversationOut[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sim = useSimulator({
    profileId,
    onChatChanged: () => void refreshConversations(),
  });
  const loadSimulator = sim.load;

  // Cada carga tiene su número: si llega una respuesta vieja (cambio rápido de perfil), se ignora.
  const loadId = useRef(0);
  const loadAll = useCallback(async () => {
    const id = ++loadId.current;
    // El perfil activo lo decide el servidor; las dudas se piden cuando ya se sabe cuál es.
    const [cfg, wa, convs] = await Promise.all([
      attempt(getAssistantConfig(), "No se pudo cargar tu asistente."),
      attempt(getWhatsAppChannel(), "No se pudo cargar tu WhatsApp."),
      reloadInbox(),
    ]);
    const questions = await attempt(
      listAssistantPending(cfg.data?.profile_id),
      "No se pudieron cargar las dudas de tus clientes.",
    );
    if (id !== loadId.current) return;

    setConfigError(cfg.error);
    if (cfg.data) hydrate(cfg.data);
    setChannel(wa.data);
    setChannelError(wa.error);
    setPending(questions.data ?? []);
    setPendingError(questions.error);
    loadSimulator(
      convs?.find(
        (c) =>
          c.channel === "simulator" &&
          (!cfg.data || c.profile_id === cfg.data.profile_id),
      ) ?? null,
    );
    setLoading(false);
  }, [hydrate, loadSimulator, reloadInbox]);

  useEffect(() => {
    void Promise.resolve().then(loadAll);
  }, [loadAll]);

  const retry = async () => {
    setRetrying(true);
    try {
      await loadAll();
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    const onProfileSwitch = () => void loadAll();
    window.addEventListener(
      PROFILE_VERIFICATION_INVALIDATED_EVENT,
      onProfileSwitch,
    );
    return () =>
      window.removeEventListener(
        PROFILE_VERIFICATION_INVALIDATED_EVENT,
        onProfileSwitch,
      );
  }, [loadAll]);

  // En celular la ventana de Meta solo se abre si el SDK ya está cargado al pulsar el botón.
  const metaAppId = channel?.meta_app_id;
  useEffect(() => {
    if (metaAppId) preloadFacebookSdk(metaAppId);
  }, [metaAppId]);

  const goTo = useCallback((tab: AssistantTabKey) => {
    if (isTrainingKey(tab)) setLastSection(tab);
    setActiveTab(tab);
    if (window.location.search)
      window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // --- Interruptor general: cambia solo eso, sin guardar lo que está a medio editar ---
  const toggleEnabled = async (next: boolean) => {
    if (!config || togglingEnabled) return;
    setTogglingEnabled(true);
    try {
      // Encender también enciende el canal: si no, el interruptor diría que responde y no lo haría.
      if (next && channel?.is_active === false)
        setChannel(await updateWhatsAppChannel({ is_active: true }));
      if (config.enabled !== next)
        training.applyExternal(
          await updateAssistantConfig({ enabled: next }, config.profile_id),
        );
      addToast({
        title: next
          ? "IA encendida para todos tus chats"
          : "IA apagada para todos tus chats",
        description: next
          ? "Responderá desde el próximo mensaje. Si un chat quedó sin responder, ábrelo y pulsa «Que la IA responda»."
          : "Para callarla solo en uno, ábrelo y pulsa «Pausar IA aquí».",
        color: next ? "success" : "warning",
      });
    } catch (err: unknown) {
      failToast("No se pudo cambiar el estado", err);
    } finally {
      setTogglingEnabled(false);
    }
  };

  // --- WhatsApp ---
  const changeChannel = async (
    patch: MusicianWhatsAppChannelUpdate,
    successTitle = "Ajuste de WhatsApp guardado",
  ): Promise<boolean> => {
    try {
      setChannel(await updateWhatsAppChannel(patch));
      addToast({ title: successTitle, color: "success" });
    } catch (err: unknown) {
      failToast("No se pudo guardar el ajuste", err);
      return false;
    }
    return true;
  };

  const blocked: BlockedContacts = {
    phones: channel?.ignored_phones ?? [],
    labels: channel?.ignored_contact_labels ?? {},
  };

  const saveBlocked = async (next: BlockedContacts): Promise<boolean> => {
    const added = next.phones.length > blocked.phones.length;
    const removed = next.phones.length < blocked.phones.length;
    const saved = await changeChannel(
      { ignored_phones: next.phones, ignored_contact_labels: next.labels },
      added
        ? "Listo, tu asistente ya no le responderá"
        : removed
          ? "Listo, tu asistente volverá a responderle"
          : "Lista de bloqueados actualizada",
    );
    // Bloquear o desbloquear cambia el estado de los chats de esa persona.
    if (saved) void refreshConversations();
    return saved;
  };

  const connectWhatsApp = async () => {
    if (!channel?.meta_app_id || !channel.embedded_signup_config_id) return;
    setConnecting(true);
    try {
      const signup = await runEmbeddedSignup({
        appId: channel.meta_app_id,
        configId: channel.embedded_signup_config_id,
      });
      setChannel(await connectWhatsAppEmbeddedSignup(signup));
      addToast({
        title: "WhatsApp conectado",
        description:
          "Tu asistente ya puede responder a los clientes que te escriban a ese número.",
        color: "success",
      });
    } catch (err: unknown) {
      if (!(err instanceof EmbeddedSignupCancelled))
        failToast("No se pudo conectar WhatsApp", err);
    } finally {
      setConnecting(false);
    }
  };

  const disconnectWhatsApp = async () => {
    setConnecting(true);
    try {
      setChannel(await disconnectWhatsAppChannel());
      setConfirmDisconnect(false);
      addToast({ title: "WhatsApp desconectado", color: "success" });
    } catch (err: unknown) {
      failToast("No se pudo desconectar", err);
    } finally {
      setConnecting(false);
    }
  };

  const importContactsFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = parseContactsFile(await file.text());
      if (parsed.length === 0) {
        addToast({
          title: "No encontramos números válidos",
          description: "Sube un archivo .vcf (contactos) o .csv con teléfonos.",
          color: "warning",
        });
        return;
      }
      setImportedContacts(parsed);
      setBlockedOpen(true);
    } catch {
      addToast({
        title: "No se pudo leer el archivo",
        description: "Verifica que sea un archivo .vcf, .csv o .txt válido.",
        color: "danger",
      });
    }
  };

  // --- Conversaciones ---
  const isAiOff = (conv: AssistantConversationOut) =>
    channel?.is_active === false ||
    (config?.enabled === false && conv.profile_id === config.profile_id);

  const replaceConversation = (updated: AssistantConversationOut) =>
    inbox.upsert([updated]);

  const toggleAi = async (conv: AssistantConversationOut) => {
    const pause = conversationAiState(conv, isAiOff(conv)).active;
    setBusyConvId(conv.id);
    try {
      replaceConversation(
        await updateAssistantConversationStatus(
          conv.id,
          pause ? "paused_by_musician" : "bot_active",
        ),
      );
      addToast({
        title: pause
          ? "La IA está en pausa en este chat"
          : "La IA volverá a responder en este chat",
        description: "En tus demás chats no cambia nada.",
        color: "success",
      });
    } catch (err: unknown) {
      failToast("No se pudo cambiar el estado de la IA", err);
    } finally {
      setBusyConvId(null);
    }
  };

  const resumeAi = async (conv: AssistantConversationOut) => {
    setBusyConvId(conv.id);
    setResumingId(conv.id);
    try {
      replaceConversation(await resumeAssistantConversation(conv.id));
      addToast({ title: "La IA respondió y sigue atendiendo este chat", color: "success" });
    } catch (err: unknown) {
      failToast("La IA no respondió", err);
      // Pudo quedar reactivada o a medio enviar: se muestra cómo quedó de verdad.
      const { data } = await attempt(getAssistantConversation(conv.id), "");
      if (data) replaceConversation(data);
    } finally {
      setBusyConvId(null);
      setResumingId(null);
    }
  };

  const setConversationBlocked = async (
    conv: AssistantConversationOut,
    block: boolean,
  ) => {
    setBusyConvId(conv.id);
    try {
      replaceConversation(
        await (block
          ? blockAssistantContact(conv.id)
          : unblockAssistantContact(conv.id)),
      );
      addToast({
        title: block
          ? "Bloqueado: tu asistente no le responderá"
          : "Desbloqueado: tu asistente vuelve a responderle",
        color: "success",
      });
      // La lista de bloqueados vive en el canal: se vuelve a leer para que ambas pantallas coincidan.
      const wa = await attempt(getWhatsAppChannel(), "");
      if (wa.data) setChannel(wa.data);
    } catch (err: unknown) {
      failToast(
        block ? "No se pudo bloquear" : "No se pudo desbloquear",
        err,
      );
      return false;
    } finally {
      setBusyConvId(null);
    }
    return true;
  };

  const blockConversations = async (
    chats: AssistantConversationOut[],
    alsoDelete: boolean,
  ) => {
    if (chats.length === 1) {
      if (!(await setConversationBlocked(chats[0], true))) return;
    } else {
      setBusyConvId(chats[0].id);
      try {
        const { ids } = await bulkConversations(
          chats.map((c) => c.id),
          "block",
        );
        addToast({
          title: `${ids.length} personas bloqueadas: tu asistente no les responderá`,
          color: "success",
        });
        const wa = await attempt(getWhatsAppChannel(), "");
        if (wa.data) setChannel(wa.data);
      } catch (err: unknown) {
        failToast("No se pudo bloquear", err);
        return;
      } finally {
        setBusyConvId(null);
      }
    }
    if (alsoDelete) await removeConversations(chats);
    setConfirmBlock(null);
  };

  const reply = async (conv: AssistantConversationOut, text: string) => {
    try {
      replaceConversation(await sendManualAssistantReply(conv.id, text));
      addToast({
        title:
          conv.channel === "whatsapp"
            ? "Mensaje enviado por WhatsApp"
            : "Respuesta registrada",
        description: "La IA quedó en pausa en este chat mientras atiendes.",
        color: "success",
      });
      return true;
    } catch (err: unknown) {
      failToast("No se pudo enviar tu respuesta", err);
      // El servidor pudo registrar el intento o cerrar la ventana de 24 horas.
      void refreshConversations();
      const wa = await attempt(getWhatsAppChannel(), "");
      if (wa.data) setChannel(wa.data);
      return false;
    }
  };

  const selectConversation = (id: string) => {
    setSelectedConvId(id);
    setMobileChatOpen(isNarrowScreen());
    window.history.replaceState(
      null,
      "",
      `${pathname}?id=${encodeURIComponent(id)}`,
    );
  };

  const closeConversation = () => {
    setSelectedConvId(null);
    setMobileChatOpen(false);
    window.history.replaceState(null, "", `${pathname}?tab=conversations`);
  };

  // Un chat se da por leído mientras lo tienes abierto y a la vista.
  const openChat =
    activeTab === "conversations" && (mobileChatOpen || !isNarrowScreen())
      ? conversations.find((c) => c.id === selectedConvId)
      : undefined;
  const unreadOpenKey =
    openChat?.is_unread && !openChat.is_blocked
      ? `${openChat.id}|${openChat.messages.length}`
      : null;
  useEffect(() => {
    if (!unreadOpenKey) return;
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      void bulkConversations([unreadOpenKey.split("|")[0]], "read").catch(
        () => undefined,
      );
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [unreadOpenKey, bulkConversations]);

  const applyBulk = async (
    chats: AssistantConversationOut[],
    action: AssistantBulkAction,
  ) => {
    if (chats.length === 0) return;
    if (action === "delete") {
      setConfirmDelete(chats);
      return;
    }
    if (action === "block") {
      setConfirmBlock(chats);
      return;
    }
    const ids = chats.map((c) => c.id);
    const hides = action !== "read";
    if (hides && selectedConvId && ids.includes(selectedConvId))
      closeConversation();
    try {
      await bulkConversations(ids, action);
    } catch (err: unknown) {
      failToast("No se pudo aplicar el cambio", err);
      return;
    }
    if (action !== "archive" && action !== "unarchive") return;
    const archived = action === "archive";
    const many = ids.length > 1;
    addToast({
      title: `${many ? `${ids.length} chats` : "Chat"} ${archived ? (many ? "archivados" : "archivado") : "de vuelta en tu bandeja"}`,
      description: archived
        ? "Si el cliente vuelve a escribir, regresa a tu bandeja."
        : undefined,
      color: "success",
      endContent: (
        <Button
          size="sm"
          variant="flat"
          className="min-h-11 shrink-0 font-semibold"
          onPress={() =>
            void bulkConversations(ids, archived ? "unarchive" : "archive").catch(
              (err: unknown) => failToast("No se pudo deshacer", err),
            )
          }
        >
          Deshacer
        </Button>
      ),
    });
  };

  const removeConversations = async (
    target: AssistantConversationOut[] | "tests",
  ): Promise<void> => {
    setDeleting(true);
    try {
      let deleted: number;
      let busy = 0;
      if (target === "tests") {
        deleted = await inbox.deleteSimulator();
        sim.load(null);
        if (conversations.find((c) => c.id === selectedConvId)?.channel === "simulator")
          closeConversation();
      } else {
        const res = await bulkConversations(
          target.map((c) => c.id),
          "delete",
        );
        deleted = res.ids.length;
        busy = res.busy;
        if (sim.conversation && res.ids.includes(sim.conversation.id))
          sim.load(null);
        if (selectedConvId && res.ids.includes(selectedConvId))
          closeConversation();
      }
      setConfirmDelete(null);
      if (deleted > 0)
        addToast({
          title: deleted === 1 ? "Chat eliminado" : `${deleted} chats eliminados`,
          color: "success",
        });
      if (busy > 0)
        addToast({
          title: "Tu asistente está respondiendo ahora",
          description: `${busy === 1 ? "Un chat no se eliminó" : `${busy} chats no se eliminaron`}. Inténtalo de nuevo en unos segundos.`,
          color: "warning",
        });
      // Con el chat se van sus dudas sin responder.
      const questions = await attempt(listAssistantPending(profileId), "");
      if (questions.data) setPending(questions.data);
    } catch (err: unknown) {
      failToast("No se pudo eliminar", err);
    } finally {
      setDeleting(false);
    }
  };

  const exportConversation = (conv: AssistantConversationOut) => {
    const url = URL.createObjectURL(
      new Blob([conversationToText(conv)], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `chat-${clientLabel(conv).replace(/[^\p{L}\p{N}]+/gu, "-")}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openConversation = (id: string) => {
    selectConversation(id);
    setActiveTab("conversations");
  };

  // --- Versiones y salida ---
  const onVersionRestored = async (restoredNumber: number) => {
    training.replaceWith(await getAssistantConfig(profileId));
    addToast({
      title: `Versión ${restoredNumber} restaurada`,
      description: "Tu asistente ya usa esa configuración.",
      color: "success",
    });
  };

  const leave = () => {
    if (!pendingHref) return;
    cancelExit();
    router.push(pendingHref);
  };

  const saveAndLeave = async () => {
    setExitSaving(true);
    try {
      const result = await training.save();
      if (result.ok) {
        leave();
      } else {
        cancelExit();
        goTo(lastSection);
      }
    } finally {
      setExitSaving(false);
    }
  };

  const onTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const last = PRIMARY_TABS.length - 1;
    let next: number;
    if (e.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    const key = PRIMARY_TABS[next].key;
    goTo(key === "training" ? lastSection : key);
    tabRefs.current[key]?.focus();
  };

  const primaryKey: PrimaryTab = isTrainingKey(activeTab)
    ? "training"
    : (activeTab as PrimaryTab);
  // En celular la barra no entra completa: la sección abierta siempre queda a la vista.
  useEffect(() => {
    if (!loading)
      tabRefs.current[primaryKey]?.scrollIntoView?.({
        block: "nearest",
        inline: "center",
      });
  }, [loading, primaryKey]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" label="Cargando tu asistente..." />
      </div>
    );
  }

  // Sin la configuración real no se muestra ningún formulario: guardar encima borraría lo que ya tenías.
  if (configError || !config) {
    return (
      <LoadErrorCard
        title="No pudimos cargar tu asistente"
        message={`${configError ?? "Intenta de nuevo."} Lo que ya configuraste sigue guardado.`}
        retrying={retrying}
        onRetry={() => void retry()}
      />
    );
  }

  const needingYou = conversationsNeedingMusician(conversations, profileId);
  const pendingCount = pending.length + needingYou.length;
  const profileName = config.profile_stage_name || "Tu perfil activo";
  const selectedPrimary = primaryKey;
  const switchOn = config.enabled && channel?.is_active !== false;
  const status = !switchOn
    ? "IA apagada"
    : channel && (!channel.phone_number_id || channel.needs_reconnect)
      ? "Falta conectar WhatsApp"
      : config.profile_published === false
        ? "Falta publicar tu perfil"
        : "Respondiendo";

  const badge = (key: PrimaryTab) => {
    if (key === "pending" && pendingCount > 0) return pendingCount;
    if (key === "conversations" && (inbox.counts?.unread ?? 0) > 0)
      return inbox.counts?.unread ?? null;
    return null;
  };

  const panel = (key: PrimaryTab, content: React.ReactNode) => (
    <div
      id={`${baseId}-panel-${key}`}
      role="tabpanel"
      aria-labelledby={`${baseId}-tab-${key}`}
      hidden={selectedPrimary !== key}
    >
      {selectedPrimary === key ? content : null}
    </div>
  );

  const partError = (title: string, message: string) => (
    <LoadErrorCard
      title={title}
      message={message}
      retrying={retrying}
      onRetry={() => void retry()}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <h1 className="shrink-0 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Asistente IA
          </h1>
          <div
            role="tablist"
            aria-label="Secciones del Asistente IA"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto relative rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PRIMARY_TABS.map((tab, index) => {
              const isSelected = tab.key === selectedPrimary;
              const count = badge(tab.key);
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[tab.key] = el;
                  }}
                  id={`${baseId}-tab-${tab.key}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`${baseId}-panel-${tab.key}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() =>
                    goTo(tab.key === "training" ? lastSection : tab.key)
                  }
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                  className={`relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus lg:min-h-9 ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-default-600 hover:bg-default-100/70 hover:text-foreground"
                  }`}
                >
                  {/* Ancho fijo: el ícono llega después y movería la barra. */}
                  <span className="flex size-[15px] shrink-0" aria-hidden="true">
                    <Icon icon={tab.icon} width={15} />
                  </span>
                  <span>{tab.label}</span>
                  {tab.key === "training" && hasUnsaved && (
                    <span className="size-2 rounded-full bg-warning">
                      <span className="sr-only">con cambios sin guardar</span>
                    </span>
                  )}
                  {count !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : tab.key === "pending"
                            ? "bg-warning-100 text-warning-700"
                            : "bg-default-200 text-default-700"
                      }`}
                    >
                      {count}
                      {tab.key === "conversations" && (
                        <span className="sr-only"> sin leer</span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AssistantUsageBanner variant="pill" refreshKey={sim.messageCount} />
          <div
            title={`Enciende o apaga la IA en todos los chats de ${profileName}`}
            className="flex min-h-11 items-center rounded-full border border-default-200/80 bg-content1 px-3 shadow-xs"
          >
            <Switch
              isSelected={switchOn}
              isDisabled={togglingEnabled}
              onValueChange={(next) => void toggleEnabled(next)}
              color="success"
              size="sm"
              aria-label={`IA en todos los chats de ${profileName}`}
            >
              <span className="whitespace-nowrap text-xs font-bold">
                {status}
              </span>
            </Switch>
          </div>
        </div>
      </header>

      {channel && (
        <ReconnectBanner
          channel={channel}
          connecting={connecting}
          onConnect={() => void connectWhatsApp()}
        />
      )}

      {panel(
        "home",
        <AssistantHomeTab
          profileId={profileId}
          usageRefreshKey={sim.messageCount}
          lastTrace={sim.lastTrace}
          onGoTo={goTo}
        />,
      )}

      {panel(
        "training",
        <TrainingStudio
          training={training}
          section={lastSection}
          onGoTo={goTo}
          sim={sim}
          channel={channel}
          onChannelChange={async (patch) => {
            await changeChannel(patch);
          }}
          pendingCount={pending.length}
          onVersionRestored={onVersionRestored}
        />,
      )}

      {panel(
        "pending",
        <div className="flex flex-col gap-4">
          {pendingError &&
            partError("No pudimos cargar las dudas de tus clientes", pendingError)}
          {(!pendingError || needingYou.length > 0) && (
            <AssistantPendingTab
              profileId={profileId}
              conversations={needingYou}
              pending={pending}
              onPendingResolved={(id) => {
                setPending((prev) => prev.filter((q) => q.id !== id));
                training.reloadEntries();
                void refreshConversations();
              }}
              onOpenConversation={openConversation}
            />
          )}
        </div>,
      )}

      {panel(
        "conversations",
        conversationsError && conversations.length === 0 ? (
          partError("No pudimos cargar tus conversaciones", conversationsError)
        ) : (
          <ConversationsTab
            inbox={inbox}
            selectedId={selectedConvId}
            onSelect={selectConversation}
            mobileOpen={mobileChatOpen}
            onMobileOpenChange={setMobileChatOpen}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refreshConversations()
                .then((list) => {
                  if (!list)
                    addToast({
                      title: "No se pudo actualizar la lista",
                      color: "danger",
                    });
                })
                .finally(() => setRefreshing(false));
            }}
            onLoadMore={() =>
              void inbox
                .loadMore()
                .catch((err: unknown) =>
                  failToast("No se pudieron cargar más chats", err),
                )
            }
            onOpenBlocked={() => setBlockedOpen(true)}
            onTrySimulator={() => goTo(lastSection)}
            onBulk={(chats, action) => void applyBulk(chats, action)}
            onDeleteTests={() => setConfirmDelete("tests")}
            isAiOff={isAiOff}
            fallbackProfileName={profileName}
            actions={{
              busyId: busyConvId,
              onToggleAi: toggleAi,
              onResumeAi: resumeAi,
              resumingId,
              onBlock: (conv) => setConfirmBlock([conv]),
              onUnblock: async (conv) => {
                await setConversationBlocked(conv, false);
              },
              onReply: reply,
              onArchive: (conv, archive) =>
                void applyBulk([conv], archive ? "archive" : "unarchive"),
              onMarkUnread: (conv) => void applyBulk([conv], "unread"),
              onExport: exportConversation,
              onDelete: (conv) => setConfirmDelete([conv]),
              onTurnOnAi: () => void toggleEnabled(true),
            }}
          />
        ),
      )}

      {panel(
        "whatsapp",
        channel ? (
          <WhatsAppTab
            key={channel.phone_number_id ?? "sin-numero"}
            channel={channel}
            connecting={connecting}
            onConnect={() => void connectWhatsApp()}
            onDisconnect={() => setConfirmDisconnect(true)}
            onChannelChange={(patch) => changeChannel(patch)}
            blocked={blocked}
            onSaveBlocked={saveBlocked}
            onOpenBlocked={() => setBlockedOpen(true)}
            onUploadFileClick={() => contactFileRef.current?.click()}
          />
        ) : (
          partError(
            "No pudimos cargar tu WhatsApp",
            channelError ?? "Intenta de nuevo.",
          )
        ),
      )}

      <input
        ref={contactFileRef}
        type="file"
        aria-label="Archivo de contactos"
        accept=".vcf,.csv,.txt,text/vcard,text/csv,text/plain"
        className="hidden"
        onChange={(e) => void importContactsFile(e)}
      />
      {channel && (
        <BlockedContactsModal
          isOpen={blockedOpen}
          onOpenChange={setBlockedOpen}
          blocked={blocked}
          importedCandidates={importedContacts}
          onClearImportedCandidates={() => setImportedContacts([])}
          conversations={conversations}
          onSave={saveBlocked}
          onUploadFileClick={() => contactFileRef.current?.click()}
          onReactivateConversation={toggleAi}
          onBlockConversation={async (conv) => {
            await setConversationBlocked(conv, true);
          }}
          onUnblockConversation={async (conv) => {
            await setConversationBlocked(conv, false);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={disconnectWhatsApp}
        title="¿Desconectar tu WhatsApp?"
        description="Tu asistente dejará de responder a tus clientes. Tu entrenamiento y tus conversaciones se conservan."
        confirmLabel="Sí, desconectar"
        cancelLabel="Mantener conectado"
        isLoading={connecting}
      />

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        onClose={() => {
          if (!deleting) setConfirmDelete(null);
        }}
        onConfirm={() => {
          if (confirmDelete) return removeConversations(confirmDelete);
        }}
        title={
          confirmDelete === "tests"
            ? "¿Borrar todas las pruebas?"
            : confirmDelete && confirmDelete.length > 1
              ? `¿Eliminar ${confirmDelete.length} chats?`
              : confirmDelete?.[0].channel === "simulator"
                ? "¿Eliminar esta prueba?"
                : `¿Eliminar el chat con ${confirmDelete ? clientLabel(confirmDelete[0]) : "este cliente"}?`
        }
        description={
          confirmDelete === "tests"
            ? "Se borran los chats del simulador y el conteo de pruebas de tu Resumen vuelve a cero. No se puede deshacer."
            : "Se borra de Chivapp, no de tu WhatsApp. Tus reservas y pagos se conservan. Si la IA está en pausa ahí, seguirá en pausa si el cliente vuelve a escribir. No se puede deshacer."
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="Conservar"
        isLoading={deleting}
      />

      <BlockDialog
        chats={confirmBlock}
        busy={busyConvId !== null || deleting}
        onClose={() => setConfirmBlock(null)}
        onBlock={blockConversations}
      />

      <ExitDialog
        isOpen={pendingHref !== null}
        saving={exitSaving}
        onStay={cancelExit}
        onLeave={leave}
        onSave={() => void saveAndLeave()}
      />
    </div>
  );
}

function BlockDialog({
  chats,
  busy,
  onClose,
  onBlock,
}: {
  chats: AssistantConversationOut[] | null;
  busy: boolean;
  onClose: () => void;
  onBlock: (chats: AssistantConversationOut[], alsoDelete: boolean) => Promise<void>;
}) {
  const many = (chats?.length ?? 0) > 1;
  return (
    <Modal
      isOpen={chats !== null}
      onClose={onClose}
      placement="center"
      closeButton={<ModalCloseButton aria-label="Cancelar" />}
    >
      <ModalContent>
        <ModalHeader className="pr-14">
          ¿Bloquear a{" "}
          {many ? `${chats?.length} personas` : chats?.[0] ? clientLabel(chats[0]) : "esta persona"}?
        </ModalHeader>
        <ModalBody>
          <p className="text-sm text-default-600">
            Tu asistente no {many ? "les" : "le"} responderá y sus mensajes nuevos no se guardarán
            en Chivapp. En tu WhatsApp seguirás recibiéndolos.
            Puedes desbloquear cuando quieras.
          </p>
        </ModalBody>
        <ModalFooter className="flex-col sm:flex-row">
          <Button
            variant="flat"
            color="danger"
            className="min-h-11"
            isDisabled={busy}
            onPress={() => chats && void onBlock(chats, true)}
          >
            Bloquear y eliminar {many ? "chats" : "chat"}
          </Button>
          <Button
            color="danger"
            className="min-h-11 font-semibold"
            isLoading={busy}
            onPress={() => chats && void onBlock(chats, false)}
          >
            Bloquear
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function ExitDialog({
  isOpen,
  saving,
  onStay,
  onLeave,
  onSave,
}: {
  isOpen: boolean;
  saving: boolean;
  onStay: () => void;
  onLeave: () => void;
  onSave: () => void;
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onStay}
      placement="center"
      closeButton={<ModalCloseButton aria-label="Seguir editando" />}
    >
      <ModalContent>
        <ModalHeader className="pr-14">Tienes cambios sin guardar</ModalHeader>
        <ModalBody>
          <p className="text-sm text-default-600">
            Tu asistente todavía no usa lo que cambiaste en «Entrenar la IA».
          </p>
        </ModalBody>
        <ModalFooter className="flex-col sm:flex-row">
          <Button
            variant="light"
            className="min-h-11"
            isDisabled={saving}
            onPress={onLeave}
          >
            Salir sin guardar
          </Button>
          <Button
            color="primary"
            className="min-h-11 font-semibold"
            isLoading={saving}
            onPress={onSave}
          >
            Guardar y salir
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
