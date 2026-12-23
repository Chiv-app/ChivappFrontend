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
  getWhatsAppChannel,
  listAssistantConversations,
  listAssistantPending,
  sendManualAssistantReply,
  unblockAssistantContact,
  updateAssistantConfig,
  updateAssistantConversationStatus,
  updateWhatsAppChannel,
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
import ConversationsTab from "@/components/musician/assistant/conversations-tab";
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
  const [conversations, setConversations] = useState<
    AssistantConversationOut[]
  >([]);
  const [conversationsError, setConversationsError] = useState<string | null>(
    null,
  );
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
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [importedContacts, setImportedContacts] = useState<ImportedContact[]>(
    [],
  );
  const contactFileRef = useRef<HTMLInputElement | null>(null);
  const [exitSaving, setExitSaving] = useState(false);

  const refreshConversations = useCallback(async () => {
    const result = await attempt(
      listAssistantConversations(),
      "No se pudieron cargar tus conversaciones.",
    );
    if (result.data) setConversations(result.data);
    setConversationsError(result.error);
    return result.data;
  }, []);

  // Al abrir un chat se trae lo último: pudo llegar un mensaje desde la carga.
  useEffect(() => {
    if (selectedConvId) void Promise.resolve().then(refreshConversations);
  }, [selectedConvId, refreshConversations]);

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
      attempt(
        listAssistantConversations(),
        "No se pudieron cargar tus conversaciones.",
      ),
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
    setConversations(convs.data ?? []);
    setConversationsError(convs.error);
    setPending(questions.data ?? []);
    setPendingError(questions.error);
    loadSimulator(
      convs.data?.find(
        (c) =>
          c.channel === "simulator" &&
          (!cfg.data || c.profile_id === cfg.data.profile_id),
      ) ?? null,
    );
    setLoading(false);
  }, [hydrate, loadSimulator]);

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
    if (!config) return;
    setTogglingEnabled(true);
    try {
      training.applyExternal(
        await updateAssistantConfig({ enabled: next }, config.profile_id),
      );
      addToast({
        title: next
          ? "Tu asistente está activo en este perfil"
          : "Tu asistente está en pausa en este perfil",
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
    // Bloquear o desbloquear cambia el estado de los chats de ese número.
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
    setConversations((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );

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
        color: "success",
      });
    } catch (err: unknown) {
      failToast("No se pudo cambiar el estado de la IA", err);
    } finally {
      setBusyConvId(null);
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
          ? "Número bloqueado: tu asistente no le responderá"
          : "Número desbloqueado: tu asistente vuelve a atenderlo",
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
    } finally {
      setBusyConvId(null);
    }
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
  const selectedPrimary: PrimaryTab = isTrainingKey(activeTab)
    ? "training"
    : (activeTab as PrimaryTab);

  const badge = (key: PrimaryTab) => {
    if (key === "pending" && pendingCount > 0) return pendingCount;
    if (key === "conversations" && conversations.length > 0)
      return conversations.length;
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
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  onClick={(e) => {
                    goTo(tab.key === "training" ? lastSection : tab.key);
                    e.currentTarget.scrollIntoView?.({
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                  onKeyDown={(e) => onTabKeyDown(e, index)}
                  className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus lg:min-h-9 ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-default-600 hover:bg-default-100/70 hover:text-foreground"
                  }`}
                >
                  <Icon icon={tab.icon} width={15} aria-hidden="true" />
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
            title={`Perfil activo: ${profileName}`}
            className="flex min-h-11 items-center rounded-full border border-default-200/80 bg-content1 px-3 shadow-xs"
          >
            <Switch
              isSelected={config.enabled}
              isDisabled={togglingEnabled}
              onValueChange={(next) => void toggleEnabled(next)}
              color="success"
              size="sm"
              aria-label={`Activar asistente para ${profileName}`}
            >
              <span className="whitespace-nowrap text-xs font-bold">
                {config.enabled ? "IA activa" : "IA en pausa"}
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
            conversations={conversations}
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
            onOpenBlocked={() => setBlockedOpen(true)}
            onTrySimulator={() => goTo(lastSection)}
            isAiOff={isAiOff}
            fallbackProfileName={profileName}
            actions={{
              busyId: busyConvId,
              onToggleAi: toggleAi,
              onBlock: (conv) => setConversationBlocked(conv, true),
              onUnblock: (conv) => setConversationBlocked(conv, false),
              onReply: reply,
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
          onBlockConversation={(conv) => setConversationBlocked(conv, true)}
          onUnblockConversation={(conv) => setConversationBlocked(conv, false)}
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
