"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  Spinner,
  Switch,
  Textarea,
  addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import CoverageRadiusMap from "@/components/ui/coverage-radius-map";
import BlockedContactsModal from "./assistant/blocked-contacts-modal";
import {
  PROFILE_VERIFICATION_INVALIDATED_EVENT,
  listMyMusicianProfiles,
} from "@/lib/profiles";
import type { MusicianProfileSummary } from "@/types/api";
import {
  getAssistantConfig,
  updateAssistantConfig,
  simulateAssistantChat,
  getWhatsAppChannel,
  updateWhatsAppChannel,
  connectWhatsAppEmbeddedSignup,
  disconnectWhatsAppChannel,
  listAssistantConversations,
  listAssistantPending,
  sendManualAssistantReply,
  blockAssistantContact,
  updateAssistantConversationStatus,
  type AssistantCoverageRing,
  type AssistantNegotiationRules,
  type AssistantPackageItem,
  type AssistantPendingQuestion,
  type AssistantZoneSurchargeItem,
  type MusicianAssistantConfigOut,
  type MusicianAssistantConfigUpdate,
  type MusicianWhatsAppChannelOut,
  type MusicianWhatsAppChannelUpdate,
  type AssistantConversationOut,
} from "@/lib/assistant";
import { formatCurrency } from "@/lib/booking-labels";
import {
  EmbeddedSignupCancelled,
  runEmbeddedSignup,
} from "@/lib/whatsapp-embedded-signup";
import AssistantUsageBanner from "@/components/musician/assistant-usage-banner";
import { startVoiceDictation, type VoiceDictationSession } from "@/lib/voice-dictation";
import AssistantHomeTab from "@/components/musician/assistant/home-tab";
import AssistantFlowTab from "@/components/musician/assistant/flow-tab";
import AssistantKnowledgeTab from "@/components/musician/assistant/knowledge-tab";
import AssistantVoiceTab from "@/components/musician/assistant/voice-tab";
import AssistantPendingTab from "@/components/musician/assistant/pending-tab";
import AssistantVersionsTab from "@/components/musician/assistant/versions-tab";
import AssistantMessageTools from "@/components/musician/assistant/message-trace";
import {
  ChangesPreviewCard,
  QuotePreviewCard,
  pricingDiffersFromSaved,
} from "@/components/musician/assistant/training-previews";
import {
  conversationsNeedingMusician,
  type AssistantTabKey,
} from "@/components/musician/assistant/shared";

const PRIMARY_TABS: { key: AssistantTabKey; label: string; icon: string }[] = [
  {
    key: "home",
    label: "Resumen",
    icon: "material-symbols:home-outline",
  },
  {
    key: "training",
    label: "Entrenamiento",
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
  {
    key: "whatsapp",
    label: "WhatsApp",
    icon: "ic:baseline-whatsapp",
  },
];

const TRAINING_SUB_TABS: { key: AssistantTabKey; label: string; icon: string }[] = [
  {
    key: "training",
    label: "Tarifario",
    icon: "material-symbols:tune-rounded",
  },
  {
    key: "knowledge",
    label: "Lo que sabe",
    icon: "material-symbols:description",
  },
  {
    key: "voice",
    label: "Cómo habla",
    icon: "material-symbols:chat",
  },
  {
    key: "flow",
    label: "Cómo atiende",
    icon: "material-symbols:support-agent",
  },
  {
    key: "versions",
    label: "Versiones",
    icon: "material-symbols:history",
  },
];

const TRAINING_GROUP_KEYS: AssistantTabKey[] = TRAINING_SUB_TABS.map((t) => t.key);

export default function MusicianAssistantView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialUrlConvId = searchParams.get("id");

  const [myProfiles, setMyProfiles] = useState<MusicianProfileSummary[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null,
  );
  const activeProfileId = selectedProfileId;
  const activeProfileName =
    myProfiles.find((p) => p.id === selectedProfileId)?.stage_name ||
    myProfiles.find((p) => p.is_primary)?.stage_name ||
    "Tu perfil activo";

  const baseId = useId();
  const [activeTab, setActiveTab] = useState<AssistantTabKey>(
    initialUrlConvId ? "conversations" : "home",
  );
  const tabRefs = useRef<Record<AssistantTabKey, HTMLButtonElement | null>>({
    home: null,
    flow: null,
    training: null,
    knowledge: null,
    voice: null,
    pending: null,
    versions: null,
    whatsapp: null,
    conversations: null,
  });

  // --- Estado de Entrenamiento (por perfil) ---
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [config, setConfig] = useState<MusicianAssistantConfigOut | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [greetingMessage, setGreetingMessage] = useState("");
  const [packages, setPackages] = useState<AssistantPackageItem[]>([]);
  const [additionalHourPrice, setAdditionalHourPrice] = useState("");
  const [zoneSurcharges, setZoneSurcharges] = useState<
    AssistantZoneSurchargeItem[]
  >([]);
  const [perKmRate, setPerKmRate] = useState("");
  const [nightSurchargeAmount, setNightSurchargeAmount] = useState("0");
  const [nightSurchargeStartHour, setNightSurchargeStartHour] = useState("23");
  const [specialDatePercent, setSpecialDatePercent] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("0");
  const [maxDiscountPercent, setMaxDiscountPercent] = useState("0");
  const [customInstructions, setCustomInstructions] = useState("");
  const [coverageCenterLat, setCoverageCenterLat] = useState<number | null>(null);
  const [coverageCenterLng, setCoverageCenterLng] = useState<number | null>(null);
  const [coverageRings, setCoverageRings] = useState<AssistantCoverageRing[]>([]);
  const [negotiationRules, setNegotiationRules] = useState<AssistantNegotiationRules>({
    stepped_discount: true,
    offer_extra_before_discount: true,
    extra_offer_text: "1 canción especial sin costo adicional",
    weekday_only_discount: false,
    require_same_day_booking: true,
  });
  const [isBlockedModalOpen, setIsBlockedModalOpen] = useState(false);

  // --- Estado del Simulador en vivo ---
  const [simConversation, setSimConversation] =
    useState<AssistantConversationOut | null>(null);
  const [simInput, setSimInput] = useState("");
  const [simSending, setSimSending] = useState(false);
  const simSendingRef = useRef(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchSummary, setBatchSummary] = useState<{
    total: number;
    handled: number;
    escalated: number;
  } | null>(null);
  const [simQuoteSummary, setSimQuoteSummary] = useState<string | null>(null);
  const [simBookingUrl, setSimBookingUrl] = useState<string | null>(null);
  const [isRecordingSim, setIsRecordingSim] = useState(false);
  const dictationSessionRef = useRef<VoiceDictationSession | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const simSectionRef = useRef<HTMLElement | null>(null);
  const [togglingEnabled, setTogglingEnabled] = useState(false);

  // --- Estado del Canal WhatsApp (Meta Cloud API) ---
  const [waChannel, setWaChannel] = useState<MusicianWhatsAppChannelOut | null>(
    null,
  );
  const [savingWa, setSavingWa] = useState(false);
  const [connectingWa, setConnectingWa] = useState(false);
  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waWabaId, setWaWabaId] = useState("");
  const [waDisplayPhone, setWaDisplayPhone] = useState("");
  const [waAccessToken, setWaAccessToken] = useState("");
  const [waIsActive, setWaIsActive] = useState(true);
  const [waAutoPause, setWaAutoPause] = useState(true);
  const [waIgnoreMembers, setWaIgnoreMembers] = useState(false);
  const [waIgnorePersonal, setWaIgnorePersonal] = useState(true);
  const [waIgnoredPhonesText, setWaIgnoredPhonesText] = useState("");
  const contactFileInputRef = useRef<HTMLInputElement | null>(null);
  const [blockingContactId, setBlockingContactId] = useState<string | null>(null);

  // --- Estado de Conversaciones ---
  const [conversations, setConversations] = useState<
    AssistantConversationOut[]
  >([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    initialUrlConvId,
  );
  const [isMobileConvOpen, setIsMobileConvOpen] = useState(false);
  const [isMobileSimOpen, setIsMobileSimOpen] = useState(false);
  const [manualReply, setManualReply] = useState("");
  const [sendingManualReply, setSendingManualReply] = useState(false);

  // --- Dudas pendientes (lo que un cliente preguntó y el asistente no supo) ---
  const [pendingQuestions, setPendingQuestions] = useState<
    AssistantPendingQuestion[]
  >([]);

  const hydrateConfigForm = useCallback((cfg: MusicianAssistantConfigOut) => {
    setConfig(cfg);
    setEnabled(cfg.enabled);
    setGreetingMessage(cfg.greeting_message || "");
    setPackages(cfg.packages || []);
    setAdditionalHourPrice(
      cfg.additional_hour_price != null
        ? String(cfg.additional_hour_price)
        : "",
    );
    setZoneSurcharges(cfg.zone_surcharges || []);
    setPerKmRate(cfg.per_km_rate != null ? String(cfg.per_km_rate) : "");
    setNightSurchargeAmount(String(cfg.night_surcharge_amount ?? 0));
    setNightSurchargeStartHour(String(cfg.night_surcharge_start_hour ?? 23));
    setSpecialDatePercent(String(cfg.special_date_surcharge_percent ?? 0));
    setMaxDiscountAmount(String(cfg.max_discount_amount ?? 0));
    setMaxDiscountPercent(String(cfg.max_discount_percent ?? 0));
    setCustomInstructions(cfg.custom_instructions || "");
    setCoverageCenterLat(cfg.coverage_center_lat ?? null);
    setCoverageCenterLng(cfg.coverage_center_lng ?? null);
    setCoverageRings(cfg.coverage_rings || []);
    setNegotiationRules({
      stepped_discount: cfg.negotiation_rules?.stepped_discount ?? true,
      offer_extra_before_discount:
        cfg.negotiation_rules?.offer_extra_before_discount ?? true,
      extra_offer_text:
        cfg.negotiation_rules?.extra_offer_text ||
        "1 canción especial sin costo adicional",
      weekday_only_discount: cfg.negotiation_rules?.weekday_only_discount ?? false,
      require_same_day_booking:
        cfg.negotiation_rules?.require_same_day_booking ?? true,
    });
  }, []);

  const hydrateWaForm = useCallback((ch: MusicianWhatsAppChannelOut) => {
    setWaChannel(ch);
    setWaPhoneNumberId(ch.phone_number_id || "");
    setWaWabaId(ch.waba_id || "");
    setWaDisplayPhone(ch.display_phone || "");
    setWaIsActive(ch.is_active);
    setWaAutoPause(ch.auto_pause_on_human_reply);
    setWaIgnoreMembers(ch.ignore_ensemble_members);
    setWaIgnorePersonal(ch.ignore_personal_chats);
    setWaIgnoredPhonesText((ch.ignored_phones || []).join(", "));
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingConfig(true);
    try {
      const [profilesList, cfg, wa, convs, pendingList] = await Promise.all([
        listMyMusicianProfiles().catch(() => [] as MusicianProfileSummary[]),
        getAssistantConfig(activeProfileId),
        getWhatsAppChannel(),
        listAssistantConversations(),
        // Las dudas pendientes solo alimentan la pestaña nueva: si fallan, el resto sigue cargando.
        listAssistantPending(activeProfileId).catch(
          () => [] as AssistantPendingQuestion[],
        ),
      ]);
      setMyProfiles(profilesList);
      setPendingQuestions(pendingList);
      if (!selectedProfileId && cfg.profile_id) {
        setSelectedProfileId(cfg.profile_id);
      }
      hydrateConfigForm(cfg);
      hydrateWaForm(wa);
      setConversations(convs);
      const latestSim = convs.find(
        (c) =>
          c.channel === "simulator" &&
          (!cfg.profile_id || c.profile_id === cfg.profile_id),
      );
      setSimConversation(latestSim || null);
      setSimBookingUrl(latestSim?.last_booking_link_url || null);
      setSimQuoteSummary(
        typeof latestSim?.extracted_data?.quote_summary === "string"
          ? latestSim.extracted_data.quote_summary
          : null,
      );
    } catch (err: unknown) {
      addToast({
        title: "No se pudo cargar el asistente",
        description: (err as Error).message || "Intenta recargar la página.",
        color: "danger",
      });
    } finally {
      setLoadingConfig(false);
    }
  }, [activeProfileId, hydrateConfigForm, hydrateWaForm, selectedProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  useEffect(() => {
    const handleProfileSwitch = () => {
      setSelectedProfileId(null);
      void loadAll();
    };
    window.addEventListener(
      PROFILE_VERIFICATION_INVALIDATED_EVENT,
      handleProfileSwitch,
    );
    return () =>
      window.removeEventListener(
        PROFILE_VERIFICATION_INVALIDATED_EVENT,
        handleProfileSwitch,
      );
  }, [loadAll]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [simConversation?.messages]);

  // Las reglas del formulario ya limpiadas, tal como se guardan. Las usan el guardado y las vistas previas.
  const buildConfigPayload = (): MusicianAssistantConfigUpdate => {
    const cleanedPackages = packages
      .filter((p) => p.name.trim() && Number(p.price) >= 10)
      .map((p, idx) => ({
        id: p.id || `pkg-${idx + 1}`,
        name: p.name.trim(),
        members_count: Math.max(1, Number(p.members_count) || 1),
        duration_hours: Math.max(0.25, Number(p.duration_hours) || 1),
        price: Number(p.price),
        description: p.description?.trim() || null,
      }));

    const cleanedZones = zoneSurcharges
      .filter((z) => z.zone.trim())
      .map((z) => ({
        zone: z.zone.trim(),
        surcharge: Math.max(0, Number(z.surcharge) || 0),
        distance_km:
          z.distance_km != null && String(z.distance_km) !== ""
            ? Math.max(0, Number(z.distance_km))
            : null,
      }));

    return {
      enabled,
      greeting_message: greetingMessage.trim() || null,
      packages: cleanedPackages,
      additional_hour_price: additionalHourPrice.trim()
        ? Number(additionalHourPrice)
        : null,
      zone_surcharges: cleanedZones,
      per_km_rate: perKmRate.trim() ? Number(perKmRate) : null,
      night_surcharge_amount: Math.max(0, Number(nightSurchargeAmount) || 0),
      night_surcharge_start_hour: Math.min(
        23,
        Math.max(0, Number(nightSurchargeStartHour) || 23),
      ),
      special_date_surcharge_percent: Math.min(
        200,
        Math.max(0, Number(specialDatePercent) || 0),
      ),
      max_discount_amount: Math.max(0, Number(maxDiscountAmount) || 0),
      max_discount_percent: Math.min(
        80,
        Math.max(0, Number(maxDiscountPercent) || 0),
      ),
      custom_instructions: customInstructions.trim() || null,
      negotiation_rules: negotiationRules,
      coverage_center_lat: coverageCenterLat,
      coverage_center_lng: coverageCenterLng,
      coverage_rings: coverageRings,
    };
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      // Sin tono, voz ni reglas de aviso: el servidor los conserva tal como están.
      const updated = await updateAssistantConfig(
        buildConfigPayload(),
        activeProfileId,
      );
      hydrateConfigForm(updated);
      addToast({
        title: "Entrenamiento guardado",
        description: `El asistente de "${updated.profile_stage_name || activeProfileName}" ya usa tus nuevas reglas.`,
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "Error al guardar",
        description:
          (err as Error).message || "Revisa los valores ingresados.",
        color: "danger",
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleEnabled = async (next: boolean) => {
    const previous = enabled;
    setEnabled(next);
    setTogglingEnabled(true);
    try {
      const updated = await updateAssistantConfig(
        { ...buildConfigPayload(), enabled: next },
        activeProfileId,
      );
      hydrateConfigForm(updated);
      addToast({
        title: next
          ? "Asistente IA activado en este perfil"
          : "Asistente IA pausado en este perfil",
        color: next ? "success" : "warning",
      });
    } catch (err: unknown) {
      setEnabled(previous);
      addToast({
        title: "No se pudo cambiar el estado",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setTogglingEnabled(false);
    }
  };

  const handleSendSimulation = async (
    overrideText?: string,
    resetChat = false,
    audioBase64?: string,
    audioMimeType?: string,
  ) => {
    if (simSendingRef.current) return;
    const textToSend = (overrideText ?? simInput).trim();
    if (!textToSend && !audioBase64 && !resetChat) return;
    if (!overrideText) setSimInput("");

    simSendingRef.current = true;
    setSimSending(true);
    try {
      const res = await simulateAssistantChat({
        profile_id: activeProfileId,
        conversation_id: resetChat ? null : simConversation?.id || null,
        message:
          textToSend ||
          (resetChat
            ? "Hola, quisiera información para un evento"
            : null),
        audio_base64: audioBase64 || null,
        audio_mime_type: audioMimeType || null,
        reset: resetChat,
      });
      setSimConversation(res.conversation);
      setSimQuoteSummary(res.quote_summary || null);
      setSimBookingUrl(res.booking_link_url || null);
      // Refrescar lista de conversaciones
      const convs = await listAssistantConversations();
      setConversations(convs);
    } catch (err: unknown) {
      addToast({
        title: "Error en el simulador",
        description: (err as Error).message || "Intenta enviar nuevamente.",
        color: "danger",
      });
    } finally {
      simSendingRef.current = false;
      setSimSending(false);
    }
  };

  const TOUGH_CLIENT_SCENARIOS = [
    {
      id: "birthday",
      label: "💬 Cumpleaños sáb 9pm",
      prompt:
        "Hola, cuánto me cuesta una serenata de cumpleaños para este sábado a las 9pm",
    },
    {
      id: "haggle",
      label: "🤝 Regateo",
      prompt: "¿Me puedes hacer un descuentito por favor?",
    },
    {
      id: "availability",
      label: "📅 Fecha ocupada",
      prompt: "¿Están libres mañana a las 8pm para una sorpresa rápida?",
    },
    {
      id: "special_song",
      label: "🎵 Canción especial",
      prompt:
        "¿Pueden tocar una canción especial que le gusta a mi mamá aunque no esté en su repertorio?",
    },
    {
      id: "address_link",
      label: "📍 Dirección y link",
      prompt: "Será en Av. Mariscal Cáceres 820, Huamanga. Soy Carlos Pérez",
    },
  ] as const;

  const handleRunToughClients = async () => {
    if (simSendingRef.current || runningBatch) return;
    simSendingRef.current = true;
    setSimSending(true);
    setRunningBatch(true);
    setBatchProgress(0);
    setBatchSummary(null);

    let convId: string | null = null;
    let handled = 0;
    let escalated = 0;

    try {
      for (let i = 0; i < TOUGH_CLIENT_SCENARIOS.length; i += 1) {
        const scenario = TOUGH_CLIENT_SCENARIOS[i];
        setBatchProgress(i + 1);
        const res = await simulateAssistantChat({
          profile_id: activeProfileId,
          conversation_id: i === 0 ? null : convId,
          message: scenario.prompt,
          reset: i === 0,
        });
        convId = res.conversation.id;
        setSimConversation(res.conversation);
        setSimQuoteSummary(res.quote_summary || null);
        setSimBookingUrl(res.booking_link_url || null);

        const lastAssistant = [...res.conversation.messages]
          .reverse()
          .find((m) => m.sender === "assistant");
        const tools = lastAssistant?.trace?.tools ?? [];
        const wasEscalated =
          res.conversation.status === "needs_musician" ||
          tools.includes("ask_musician") ||
          tools.includes("handoff_to_musician");
        if (wasEscalated) {
          escalated += 1;
        } else {
          handled += 1;
        }
      }

      setBatchSummary({
        total: TOUGH_CLIENT_SCENARIOS.length,
        handled,
        escalated,
      });
      const convs = await listAssistantConversations();
      setConversations(convs);
    } catch (err: unknown) {
      addToast({
        title: "No se completó la prueba de los 5 clientes",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      simSendingRef.current = false;
      setSimSending(false);
      setRunningBatch(false);
      setBatchProgress(0);
    }
  };

  const handleToggleSimAudio = async () => {
    if (isRecordingSim) {
      dictationSessionRef.current?.stop();
      setIsRecordingSim(false);
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      addToast({
        title: "Micrófono no disponible",
        description: "Usa el campo de texto para probar el simulador.",
        color: "warning",
      });
      return;
    }
    try {
      const session = await startVoiceDictation({
        initialText: simInput,
        onTranscriptChange: (liveText) => {
          setSimInput(liveText);
        },
        onComplete: ({ transcriptText, base64DataUrl, mimeType }) => {
          const effectiveText = transcriptText.trim();
          if (effectiveText || base64DataUrl) {
            setSimInput("");
            void handleSendSimulation(
              effectiveText,
              false,
              base64DataUrl || undefined,
              mimeType,
            );
          }
        },
      });
      dictationSessionRef.current = session;
      setIsRecordingSim(true);
    } catch {
      addToast({
        title: "No se pudo acceder al micrófono",
        description: "Verifica los permisos de micrófono desde el ícono de la barra de direcciones.",
        color: "warning",
      });
    }
  };

  const handleSaveWhatsApp = async () => {
    setSavingWa(true);
    try {
      const ignoredList = waIgnoredPhonesText
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await updateWhatsAppChannel({
        phone_number_id: waPhoneNumberId.trim() || null,
        waba_id: waWabaId.trim() || null,
        display_phone: waDisplayPhone.trim() || null,
        access_token: waAccessToken.trim() ? waAccessToken.trim() : undefined,
        is_active: waIsActive,
        auto_pause_on_human_reply: waAutoPause,
        ignore_ensemble_members: waIgnoreMembers,
        ignore_personal_chats: waIgnorePersonal,
        ignored_phones: ignoredList,
      });
      hydrateWaForm(updated);
      setWaAccessToken("");
      addToast({
        title: "Configuración de WhatsApp actualizada",
        description: "Tus reglas y credenciales de Meta Cloud API se guardaron.",
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo guardar WhatsApp",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setSavingWa(false);
    }
  };

  const handleConnectWhatsApp = async () => {
    if (!waChannel?.meta_app_id || !waChannel.embedded_signup_config_id) return;
    setConnectingWa(true);
    try {
      const signup = await runEmbeddedSignup({
        appId: waChannel.meta_app_id,
        configId: waChannel.embedded_signup_config_id,
      });
      const updated = await connectWhatsAppEmbeddedSignup(signup);
      hydrateWaForm(updated);
      addToast({
        title: "WhatsApp conectado",
        description:
          "Tu asistente ya puede responder a los clientes que te escriban a ese número.",
        color: "success",
      });
    } catch (err: unknown) {
      if (err instanceof EmbeddedSignupCancelled) return;
      addToast({
        title: "No se pudo conectar WhatsApp",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setConnectingWa(false);
    }
  };

  const handleDisconnectWhatsApp = async () => {
    if (
      !window.confirm(
        "¿Desconectar tu WhatsApp? El asistente dejará de responder a tus clientes.",
      )
    )
      return;
    setConnectingWa(true);
    try {
      hydrateWaForm(await disconnectWhatsAppChannel());
      addToast({ title: "WhatsApp desconectado", color: "success" });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo desconectar",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setConnectingWa(false);
    }
  };

  const handleToggleConvStatus = async (conv: AssistantConversationOut) => {
    const nextStatus =
      conv.status === "bot_active" ? "paused_by_musician" : "bot_active";
    try {
      const updated = await updateAssistantConversationStatus(
        conv.id,
        nextStatus,
      );
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      addToast({
        title:
          nextStatus === "bot_active"
            ? "Asistente IA reactivado en este chat"
            : "Asistente IA pausado en este chat",
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "Error al cambiar estado",
        description: (err as Error).message,
        color: "danger",
      });
    }
  };

  const handleBlockContact = async (conv: AssistantConversationOut) => {
    setBlockingContactId(conv.id);
    try {
      const updated = await blockAssistantContact(conv.id);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      if (conv.client_phone) {
        const clean = conv.client_phone.replace(/\D/g, "");
        if (clean) {
          setWaIgnoredPhonesText((prev) => {
            const list = prev
              .split(/[,\n;]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (!list.includes(clean)) list.push(clean);
            return list.join(", ");
          });
        }
      }
      addToast({
        title: "Contacto excluido",
        description:
          "El asistente no volverá a responder a este número en WhatsApp.",
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo excluir el contacto",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setBlockingContactId(null);
    }
  };

  const handleImportContactsFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const extracted = new Set<string>();
      const vcfMatches = text.match(/TEL[^:\r\n]*:([^\r\n]+)/gi) || [];
      for (const line of vcfMatches) {
        const raw = line.split(":").slice(1).join(":");
        const digits = raw.replace(/\D/g, "");
        if (digits.length >= 7 && digits.length <= 15) extracted.add(digits);
      }
      if (extracted.size === 0) {
        const genericMatches = text.match(/\+?\d[\d\s().-]{6,18}\d/g) || [];
        for (const raw of genericMatches) {
          const digits = raw.replace(/\D/g, "");
          if (digits.length >= 7 && digits.length <= 15) extracted.add(digits);
        }
      }
      if (extracted.size === 0) {
        addToast({
          title: "No encontramos números válidos",
          description: "Sube un archivo .vcf (contactos) o .csv con teléfonos.",
          color: "warning",
        });
        return;
      }
      const existing = waIgnoredPhonesText
        .split(/[,\n;]+/)
        .map((s) => s.replace(/\D/g, "").trim())
        .filter(Boolean);
      const merged = Array.from(new Set([...existing, ...extracted])).slice(
        0,
        1000,
      );
      const addedCount = merged.length - existing.length;
      setWaIgnoredPhonesText(merged.join(", "));
      addToast({
        title:
          addedCount > 0
            ? `Se cargaron ${addedCount} números nuevos`
            : "Todos esos números ya estaban en tu lista",
        description: "Pulsa «Guardar exclusiones» para aplicar los cambios.",
        color: "success",
      });
    } catch {
      addToast({
        title: "No se pudo leer el archivo",
        description: "Verifica que sea un archivo .vcf, .csv o .txt válido.",
        color: "danger",
      });
    }
  };

  // Un ajuste de protección de WhatsApp hecho desde «Cómo atiende» o «WhatsApp»: mismo dato y mismo endpoint.
  const handleChannelChange = async (patch: MusicianWhatsAppChannelUpdate) => {
    try {
      const updated = await updateWhatsAppChannel(patch);
      setWaChannel(updated);
      if (patch.is_active !== undefined) setWaIsActive(updated.is_active);
      if (patch.auto_pause_on_human_reply !== undefined)
        setWaAutoPause(updated.auto_pause_on_human_reply);
      if (patch.ignore_ensemble_members !== undefined)
        setWaIgnoreMembers(updated.ignore_ensemble_members);
      if (patch.ignore_personal_chats !== undefined)
        setWaIgnorePersonal(updated.ignore_personal_chats);
      if (patch.ignored_phones !== undefined)
        setWaIgnoredPhonesText((updated.ignored_phones || []).join(", "));
      addToast({ title: "Ajuste de WhatsApp guardado", color: "success" });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo guardar el ajuste",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    }
  };

  const handleSaveIgnoredPhones = async () => {
    setSavingWa(true);
    try {
      const ignoredList = waIgnoredPhonesText
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await handleChannelChange({ ignored_phones: ignoredList });
    } finally {
      setSavingWa(false);
    }
  };

  // Tras restaurar una versión hay que volver a leer la configuración y rehacer el formulario.
  const handleVersionRestored = async (restoredNumber: number) => {
    const fresh = await getAssistantConfig(activeProfileId);
    hydrateConfigForm(fresh);
    addToast({
      title: `Versión ${restoredNumber} restaurada`,
      description: "Tu asistente ya usa esa configuración.",
      color: "success",
    });
  };

  const handleSelectConversation = (conversationId: string | null) => {
    setSelectedConvId(conversationId);
    setManualReply("");
    if (typeof window !== "undefined") {
      const nextUrl = conversationId
        ? `${pathname}?id=${encodeURIComponent(conversationId)}`
        : pathname;
      window.history.replaceState(null, "", nextUrl);
    }
  };

  const handleOpenConversation = (conversationId: string) => {
    handleSelectConversation(conversationId);
    setActiveTab("conversations");
  };

  const handleSendManualReply = async (conv: AssistantConversationOut) => {
    const text = manualReply.trim();
    if (!text || sendingManualReply) return;
    setSendingManualReply(true);
    try {
      const updated = await sendManualAssistantReply(conv.id, text);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      setManualReply("");
      addToast({
        title:
          conv.channel === "whatsapp"
            ? "Mensaje enviado por WhatsApp"
            : "Respuesta registrada",
        description: "La IA quedó en pausa en este chat mientras atiendes.",
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo enviar la respuesta",
        description: (err as Error).message || "Intenta nuevamente.",
        color: "danger",
      });
    } finally {
      setSendingManualReply(false);
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % PRIMARY_TABS.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + PRIMARY_TABS.length) % PRIMARY_TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = PRIMARY_TABS.length - 1;
    else return;

    e.preventDefault();
    const nextKey = PRIMARY_TABS[nextIdx].key;
    setActiveTab(nextKey);
    tabRefs.current[nextKey]?.focus();
  };

  if (loadingConfig) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" label="Cargando tu Asistente IA..." />
      </div>
    );
  }

  const targetConvId = selectedConvId ?? initialUrlConvId;
  const selectedConversation = targetConvId
    ? conversations.find((c) => c.id === targetConvId) || null
    : null;
  const isTrainingGroupActive = TRAINING_GROUP_KEYS.includes(activeTab);

  const conversationsNeedingYou = conversationsNeedingMusician(
    conversations,
    activeProfileId,
  );
  const pendingBadgeCount =
    pendingQuestions.length + conversationsNeedingYou.length;

  // Reglas del formulario (sin guardar) para las vistas previas, y si difieren de lo guardado.
  const formPayload = buildConfigPayload();
  const formDiffersFromSaved = pricingDiffersFromSaved(formPayload, config);
  const currentProfileLabel = config?.profile_stage_name || activeProfileName;
  const lastSimTrace =
    [...(simConversation?.messages ?? [])]
      .reverse()
      .find((m) => m.sender === "assistant" && m.trace)?.trace ?? null;

  const simulatorCard = (
    <Card className="border border-primary/30 shadow-soft rounded-3xl overflow-hidden">
      <div className="bg-emerald-700 text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon icon="ic:baseline-whatsapp" width={22} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate">
              Simulador en Vivo
            </p>
            <p className="text-[11px] text-emerald-100 truncate">
              Prueba tus cambios al instante
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="flat"
          radius="full"
          className="bg-white/15 text-white text-xs font-semibold shrink-0"
          onPress={() => void handleSendSimulation("", true)}
        >
          Reiniciar
        </Button>
      </div>

      <CardBody className="p-0 flex flex-col">
        {/* 5 clientes difíciles + botón «Probar los 5» */}
        <div className="px-3 py-2 bg-default-100/80 border-b border-default-200 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-default-600">
              Clientes difíciles
            </span>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              radius="full"
              className="h-6 min-w-0 px-2.5 text-[11px] font-semibold"
              isLoading={runningBatch}
              isDisabled={simSending && !runningBatch}
              onPress={() => void handleRunToughClients()}
            >
              {runningBatch
                ? `Probando ${batchProgress}/${TOUGH_CLIENT_SCENARIOS.length}...`
                : "Probar los 5"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TOUGH_CLIENT_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                disabled={simSending || runningBatch}
                onClick={() => void handleSendSimulation(scenario.prompt)}
                className="text-[11px] bg-content1 hover:bg-primary/10 disabled:opacity-50 border border-default-200 rounded-full px-2.5 py-1 text-default-700 cursor-pointer transition-colors"
              >
                {scenario.label}
              </button>
            ))}
          </div>
          {batchSummary && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-content1 border border-default-200 px-2.5 py-1.5 text-[11px]">
              <span className="text-default-700">
                <strong className="text-success">{batchSummary.handled}</strong>{" "}
                resueltas por tu IA ·{" "}
                <strong className="text-warning-600">
                  {batchSummary.escalated}
                </strong>{" "}
                derivadas a ti
              </span>
              <button
                type="button"
                aria-label="Cerrar resumen de prueba"
                onClick={() => setBatchSummary(null)}
                className="text-default-400 hover:text-foreground cursor-pointer"
              >
                <Icon icon="lucide:x" width={13} />
              </button>
            </div>
          )}
        </div>

        {/* Historial de mensajes */}
        <div
          ref={chatScrollRef}
          className="h-[440px] sm:h-[520px] overflow-y-auto p-4 flex flex-col gap-3 bg-default-50/60"
        >
          {(!simConversation || simConversation.messages.length === 0) && (
            <div className="my-auto text-center text-xs text-default-500 px-3">
              Escribe o graba un audio como cliente para ver cómo responde tu
              asistente con las tarifas, tono y reglas de este perfil.
            </div>
          )}
          {simConversation?.messages.map((msg, msgIdx, allMsgs) => {
            const isClientMsg = msg.sender === "client";
            const previousClientText =
              allMsgs
                .slice(0, msgIdx)
                .reverse()
                .find((m) => m.sender === "client")?.text ?? null;
            return (
              <div
                key={msg.id}
                className={`flex flex-col max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-line ${
                  isClientMsg
                    ? "self-end bg-emerald-600 text-white rounded-br-xs"
                    : "self-start bg-content1 border border-default-200 text-foreground rounded-bl-xs shadow-2xs"
                }`}
              >
                {msg.media_type === "audio" && (
                  <span className="text-[10px] uppercase tracking-wider opacity-80 mb-0.5 flex items-center gap-1">
                    <Icon icon="lucide:mic" width={12} /> Nota de voz transcrita
                  </span>
                )}
                <span>{msg.text}</span>
                {!isClientMsg && (
                  <div className="whitespace-normal">
                    <AssistantMessageTools
                      message={msg}
                      previousClientText={previousClientText}
                      profileId={activeProfileId}
                      allowCorrectWithoutTrace
                      onLearned={(question) =>
                        void handleSendSimulation(question)
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
          {simSending && (
            <div className="self-start bg-content1 border border-default-200 rounded-2xl px-3.5 py-2 text-xs text-default-500 flex items-center gap-2">
              <Spinner size="sm" /> Revisando agenda y calculando...
            </div>
          )}
        </div>

        {/* Tarjeta del Link de Contrato generado en vivo */}
        {(simQuoteSummary || simBookingUrl) && (
          <div className="px-3.5 py-2.5 bg-success/10 border-t border-success/30 flex flex-col gap-2">
            {simQuoteSummary && (
              <p className="text-xs font-semibold text-foreground">
                📊 {simQuoteSummary}
              </p>
            )}
            {simBookingUrl && (
              <div className="flex items-center justify-between gap-2 bg-content1 rounded-xl p-2 border border-success/40">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-success">
                    ¡Enlace de contrato creado!
                  </p>
                  <p className="text-xs truncate text-default-600">
                    {simBookingUrl}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    color="success"
                    variant="flat"
                    radius="full"
                    as="a"
                    href={simBookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir
                  </Button>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    radius="full"
                    aria-label="Copiar enlace generado"
                    onPress={() => {
                      navigator.clipboard.writeText(simBookingUrl);
                      addToast({
                        title: "Enlace copiado",
                        color: "success",
                      });
                    }}
                  >
                    <Icon icon="lucide:copy" width={15} />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Barra de entrada con soporte IME-safe Enter y micrófono */}
        <div className="p-2.5 bg-content1 border-t border-default-200 flex items-center gap-2">
          <Button
            isIconOnly
            size="sm"
            radius="full"
            color={isRecordingSim ? "danger" : "default"}
            variant={isRecordingSim ? "solid" : "flat"}
            aria-label={
              isRecordingSim
                ? "Detener grabación de voz"
                : "Enviar nota de voz al simulador"
            }
            onPress={handleToggleSimAudio}
          >
            <Icon
              icon={isRecordingSim ? "lucide:square" : "lucide:mic"}
              width={16}
            />
          </Button>
          <input
            type="text"
            aria-label="Mensaje de prueba como cliente"
            placeholder="Escribe como cliente..."
            value={simInput}
            onChange={(e) => setSimInput(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void handleSendSimulation();
              }
            }}
            className="flex-1 min-w-0 bg-default-100 rounded-full px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <Button
            isIconOnly
            size="sm"
            radius="full"
            color="primary"
            aria-label="Enviar mensaje al simulador"
            isLoading={simSending}
            onPress={() => void handleSendSimulation()}
          >
            <Icon icon="lucide:send" width={15} />
          </Button>
        </div>
      </CardBody>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Cabecera compacta de 1 fila simétrica con Reservas / Equipo / Finanzas */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight shrink-0">
            Asistente IA
          </h1>

          {/* 5 pestañas principales en píldora integrada (single-row scrollable) */}
          <div
            role="tablist"
            aria-label="Secciones del Asistente IA"
            className="inline-flex items-center gap-1 rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PRIMARY_TABS.map((tab, idx) => {
              const isSelected =
                tab.key === "training"
                  ? isTrainingGroupActive
                  : activeTab === tab.key;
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
                  tabIndex={isSelected ? 0 : -1}
                  onClick={(e) => {
                    setActiveTab(tab.key);
                    e.currentTarget.scrollIntoView({
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-default-600 hover:text-foreground hover:bg-default-100/70"
                  }`}
                >
                  <Icon icon={tab.icon} width={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.key === "conversations" && conversations.length > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[11px] rounded-full tabular-nums ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-default-200 text-default-700"
                      }`}
                    >
                      {conversations.length}
                    </span>
                  )}
                  {tab.key === "pending" && pendingBadgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[11px] rounded-full tabular-nums ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-warning-100 text-warning-700"
                      }`}
                    >
                      {pendingBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AssistantUsageBanner
            variant="pill"
            refreshKey={simConversation?.messages?.length ?? 0}
          />
          <div
            title={`Perfil activo: ${currentProfileLabel}`}
            className="flex items-center gap-2 rounded-full border border-default-200/80 bg-content1 px-3 py-1.5 shadow-xs"
          >
            <Switch
              isSelected={enabled}
              isDisabled={togglingEnabled}
              onValueChange={(next) => void handleToggleEnabled(next)}
              color="success"
              size="sm"
              aria-label={`Activar asistente para ${currentProfileLabel}`}
            >
              <span className="text-xs font-bold whitespace-nowrap">
                {enabled ? "IA Activa" : "IA Pausada"}
              </span>
            </Switch>
          </div>
        </div>
      </header>

      {/* INICIO: preparación del asistente */}
      <div
        id={`${baseId}-panel-home`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-home`}
        hidden={activeTab !== "home"}
      >
        {activeTab === "home" && (
          <AssistantHomeTab
            profileId={activeProfileId}
            usageRefreshKey={simConversation?.messages?.length ?? 0}
            lastTrace={lastSimTrace}
            onGoTo={setActiveTab}
          />
        )}
      </div>

      {/* ENTRENAMIENTO (Maestro-Simulador unificado para las 5 sub-pestañas) */}
      <div
        id={`${baseId}-panel-training`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-training`}
        hidden={!isTrainingGroupActive}
      >
        {isTrainingGroupActive && (
          <div className="flex flex-col gap-6 min-w-0">
            {/* Sub-pestañas + contenido de entrenamiento a ancho completo */}
            <div className="flex flex-col gap-4 min-w-0">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-default-200/80 bg-content1 p-1.5 shadow-xs">
                <div
                  role="group"
                  aria-label="Subsecciones de Entrenamiento"
                  className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {TRAINING_SUB_TABS.map((sub) => {
                    const isSubActive = activeTab === sub.key;
                    return (
                      <button
                        key={sub.key}
                        type="button"
                        aria-pressed={isSubActive}
                        onClick={(e) => {
                          setActiveTab(sub.key);
                          e.currentTarget.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isSubActive
                            ? "bg-primary/15 text-primary-text"
                            : "text-default-600 hover:text-foreground hover:bg-default-100/70"
                        }`}
                      >
                        <Icon icon={sub.icon} width={15} aria-hidden="true" />
                        <span>{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
                <Button
                  size="sm"
                  color="success"
                  variant="flat"
                  radius="full"
                  className="lg:hidden font-semibold shrink-0"
                  startContent={<Icon icon="ic:baseline-whatsapp" width={16} />}
                  onPress={() => setIsMobileSimOpen(true)}
                >
                  Probar
                </Button>
                <Button
                  size="sm"
                  color="success"
                  variant="flat"
                  radius="full"
                  className="hidden lg:inline-flex font-semibold shrink-0"
                  startContent={<Icon icon="ic:baseline-whatsapp" width={16} />}
                  onPress={() =>
                    simSectionRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    })
                  }
                >
                  Ir al Simulador
                </Button>
              </div>

              {activeTab === "training" && (
                <div className="flex flex-col gap-5">
                  {/* Vista previa de cómo cotiza el asistente con las reglas en pantalla */}
                  <QuotePreviewCard
                    payload={formPayload}
                    profileId={activeProfileId}
                  />
                  {formDiffersFromSaved && (
                    <ChangesPreviewCard
                      payload={formPayload}
                      profileId={activeProfileId}
                    />
                  )}

                  {/* 1. Paquetes por integrantes y duración */}
                  <Card className="border border-default-200 shadow-xs">
                    <CardBody className="flex flex-col gap-4 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                            <Icon
                              icon="lucide:users"
                              className="text-primary"
                              width={18}
                            />
                            1. Tarifas por cantidad de integrantes y duración
                          </h2>
                          <p className="text-xs text-default-500">
                            Configura cuánto cobras según el número de músicos y
                            las horas de show.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          color="primary"
                          variant="flat"
                          startContent={<Icon icon="lucide:plus" width={15} />}
                          onPress={() =>
                            setPackages((prev) => [
                              ...prev,
                              {
                                id: `pkg-${Date.now()}`,
                                name: "Nuevo formato",
                                members_count: 5,
                                duration_hours: 1,
                                price: 400,
                                description: "",
                              },
                            ])
                          }
                        >
                          Agregar paquete
                        </Button>
                      </div>

                      <div className="flex flex-col gap-3">
                        {packages.map((pkg, idx) => (
                          <div
                            key={pkg.id || idx}
                            className="rounded-xl border border-default-200 bg-default-50/50 p-3.5 flex flex-col gap-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                              <div className="sm:col-span-5">
                                <Input
                                  label="Nombre del paquete"
                                  size="sm"
                                  variant="bordered"
                                  value={pkg.name}
                                  onValueChange={(v) =>
                                    setPackages((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, name: v } : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Input
                                  label="Integrantes"
                                  type="number"
                                  min={1}
                                  max={50}
                                  size="sm"
                                  variant="bordered"
                                  value={String(pkg.members_count)}
                                  onValueChange={(v) =>
                                    setPackages((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              members_count: Number(v) || 1,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Input
                                  label="Horas"
                                  type="number"
                                  step="0.5"
                                  min={0.5}
                                  max={12}
                                  size="sm"
                                  variant="bordered"
                                  value={String(pkg.duration_hours)}
                                  onValueChange={(v) =>
                                    setPackages((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              duration_hours: Number(v) || 1,
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Input
                                  label="Precio (S/)"
                                  type="number"
                                  min={10}
                                  size="sm"
                                  variant="bordered"
                                  value={String(pkg.price)}
                                  onValueChange={(v) =>
                                    setPackages((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, price: Number(v) || 0 }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <div className="sm:col-span-1 flex justify-end">
                                <Button
                                  isIconOnly
                                  size="sm"
                                  color="danger"
                                  variant="light"
                                  aria-label="Eliminar paquete"
                                  isDisabled={packages.length <= 1}
                                  onPress={() =>
                                    setPackages((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    )
                                  }
                                >
                                  <Icon icon="lucide:trash-2" width={16} />
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                        <Input
                          label="Precio hora adicional (S/)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          placeholder="Ej. 250"
                          value={additionalHourPrice}
                          onValueChange={setAdditionalHourPrice}
                        />
                        <Input
                          label="Recargo nocturno (S/)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          placeholder="Ej. 50"
                          value={nightSurchargeAmount}
                          onValueChange={setNightSurchargeAmount}
                        />
                        <Input
                          label="Hora inicio nocturno (0-23h)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          max={23}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          value={nightSurchargeStartHour}
                          onValueChange={setNightSurchargeStartHour}
                        />
                      </div>
                    </CardBody>
                  </Card>

                  {/* 2. Movilidad por Zonas / Distritos */}
                  <Card className="border border-default-200 shadow-xs">
                    <CardBody className="flex flex-col gap-4 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                            <Icon
                              icon="lucide:map-pin"
                              className="text-primary"
                              width={18}
                            />
                            2. Zonas de cobertura y recargo por movilidad
                          </h2>
                          <p className="text-xs text-default-500">
                            Si un cliente pide un evento fuera de tus zonas, el
                            asistente guardará los datos y te avisará para que
                            tú confirmes el traslado.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          color="primary"
                          variant="flat"
                          startContent={<Icon icon="lucide:plus" width={15} />}
                          onPress={() =>
                            setZoneSurcharges((prev) => [
                              ...prev,
                              { zone: "", surcharge: 30, distance_km: 5 },
                            ])
                          }
                        >
                          Agregar zona
                        </Button>
                      </div>

                      <CoverageRadiusMap
                        centerLat={coverageCenterLat}
                        centerLng={coverageCenterLng}
                        rings={coverageRings}
                        defaultCityQuery={config?.profile_city || ""}
                        onChange={(next) => {
                          setCoverageCenterLat(next.centerLat);
                          setCoverageCenterLng(next.centerLng);
                          setCoverageRings(next.rings);
                        }}
                      />

                      <div className="flex flex-col gap-2.5">
                        {zoneSurcharges.map((z, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                          >
                            <div className="sm:col-span-6">
                              <Input
                                label="Distrito / Zona / Ciudad"
                                placeholder="Ej. Carmen Alto, San Juan Bautista"
                                size="sm"
                                variant="bordered"
                                value={z.zone}
                                onValueChange={(v) =>
                                  setZoneSurcharges((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, zone: v } : item,
                                    ),
                                  )
                                }
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <Input
                                label="Recargo movilidad (S/)"
                                type="number"
                                min={0}
                                size="sm"
                                variant="bordered"
                                value={String(z.surcharge)}
                                onValueChange={(v) =>
                                  setZoneSurcharges((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, surcharge: Number(v) || 0 }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              <Button
                                isIconOnly
                                size="sm"
                                color="danger"
                                variant="light"
                                aria-label="Eliminar zona"
                                onPress={() =>
                                  setZoneSurcharges((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                              >
                                <Icon icon="lucide:trash-2" width={16} />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardBody>
                  </Card>

                  {/* 3. Negociación, Descuentos e Instrucciones libres */}
                  <Card className="border border-default-200 shadow-xs">
                    <CardBody className="flex flex-col gap-4 p-5">
                      <div>
                        <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                          <Icon
                            icon="lucide:handshake"
                            className="text-primary"
                            width={18}
                          />
                          3. Margen de negociación e instrucciones
                          personalizadas
                        </h2>
                        <p className="text-xs text-default-500">
                          Define cuánto descuento máximo puede ofrecer la IA si
                          el cliente pide rebaja, y escribe reglas en tus
                          propias palabras.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Input
                          label="Descuento máx. en soles (S/)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          value={maxDiscountAmount}
                          onValueChange={setMaxDiscountAmount}
                        />
                        <Input
                          label="Descuento máx. (%)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          max={80}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          value={maxDiscountPercent}
                          onValueChange={setMaxDiscountPercent}
                        />
                        <Input
                          label="Recargo Día de la Madre/Navidad (%)"
                          labelPlacement="outside"
                          type="number"
                          min={0}
                          max={200}
                          size="sm"
                          variant="bordered"
                          radius="lg"
                          value={specialDatePercent}
                          onValueChange={setSpecialDatePercent}
                        />
                      </div>

                      {/* Playbook de negociación escalonada */}
                      <div className="rounded-2xl border border-default-200/80 bg-default-50/60 p-4 flex flex-col gap-3">
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
                            <Icon
                              icon="lucide:handshake"
                              width={16}
                              className="text-primary"
                            />
                            Reglas inteligentes de negociación
                          </p>
                          <p className="text-[11px] sm:text-xs text-default-500">
                            Evita que la IA regale tu descuento máximo a la primera.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <Switch
                            size="sm"
                            isSelected={negotiationRules.stepped_discount}
                            onValueChange={(v) =>
                              setNegotiationRules((r) => ({
                                ...r,
                                stepped_discount: v,
                              }))
                            }
                          >
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold">
                                Negociación escalonada (3 pasos)
                              </span>
                              <span className="text-[11px] text-default-500">
                                1.° defiende precio · 2.° ofrece 50% · 3.° tope máximo.
                              </span>
                            </div>
                          </Switch>

                          <Switch
                            size="sm"
                            isSelected={negotiationRules.offer_extra_before_discount}
                            onValueChange={(v) =>
                              setNegotiationRules((r) => ({
                                ...r,
                                offer_extra_before_discount: v,
                              }))
                            }
                          >
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold">
                                Ofrecer valor extra antes de bajar precio
                              </span>
                              <span className="text-[11px] text-default-500">
                                Propone un detalle sin costo en vez de descontar.
                              </span>
                            </div>
                          </Switch>

                          <Switch
                            size="sm"
                            isSelected={negotiationRules.require_same_day_booking}
                            onValueChange={(v) =>
                              setNegotiationRules((r) => ({
                                ...r,
                                require_same_day_booking: v,
                              }))
                            }
                          >
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold">
                                Condicionar descuento a reservar hoy
                              </span>
                              <span className="text-[11px] text-default-500">
                                Crea urgencia real para cerrar el contrato.
                              </span>
                            </div>
                          </Switch>

                          <Switch
                            size="sm"
                            isSelected={negotiationRules.weekday_only_discount}
                            onValueChange={(v) =>
                              setNegotiationRules((r) => ({
                                ...r,
                                weekday_only_discount: v,
                              }))
                            }
                          >
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold">
                                Solo dar descuento de lunes a jueves
                              </span>
                              <span className="text-[11px] text-default-500">
                                Viernes, sábados y domingos mantiene precio lleno.
                              </span>
                            </div>
                          </Switch>
                        </div>

                        {negotiationRules.offer_extra_before_discount && (
                          <Input
                            label="Beneficio extra que ofrece en la 1.ª solicitud de rebaja"
                            labelPlacement="outside"
                            size="sm"
                            variant="bordered"
                            radius="lg"
                            maxLength={200}
                            placeholder="Ej. 1 canción especial sin costo adicional"
                            value={negotiationRules.extra_offer_text}
                            onValueChange={(v) =>
                              setNegotiationRules((r) => ({
                                ...r,
                                extra_offer_text: v,
                              }))
                            }
                          />
                        )}
                      </div>

                      <Input
                        label="Mensaje de saludo inicial"
                        labelPlacement="outside"
                        size="sm"
                        variant="bordered"
                        radius="lg"
                        placeholder="Ej. ¡Hola! Soy el asistente de..."
                        value={greetingMessage}
                        onValueChange={setGreetingMessage}
                      />

                      <Textarea
                        label="Instrucciones libres para tu asistente (en tus propias palabras)"
                        labelPlacement="outside"
                        placeholder="Ej: Si piden serenata de lunes a jueves antes de las 9pm puedes ofrecer 1 canción extra de regalo. Menciona siempre que vamos con traje de gala completo y equipo de sonido propio."
                        minRows={3}
                        variant="bordered"
                        radius="lg"
                        value={customInstructions}
                        onValueChange={setCustomInstructions}
                      />

                      <div className="flex justify-end">
                        <Button
                          color="primary"
                          radius="full"
                          className="font-bold shadow-soft px-5"
                          isLoading={savingConfig}
                          onPress={handleSaveConfig}
                          startContent={
                            !savingConfig ? (
                              <Icon icon="lucide:save" width={16} />
                            ) : undefined
                          }
                        >
                          Guardar entrenamiento del perfil
                        </Button>
                      </div>
                    </CardBody>
                  </Card>
                </div>
              )}

              {activeTab === "knowledge" && (
                <AssistantKnowledgeTab
                  profileId={activeProfileId}
                  config={config}
                  onConfigSaved={setConfig}
                />
              )}

              {activeTab === "voice" && (
                <AssistantVoiceTab
                  config={config}
                  profileId={activeProfileId}
                  onConfigSaved={setConfig}
                  onGoTo={setActiveTab}
                />
              )}

              {activeTab === "flow" && (
                <AssistantFlowTab
                  config={config}
                  profileId={activeProfileId}
                  channel={waChannel}
                  onChannelChange={handleChannelChange}
                  onConfigSaved={setConfig}
                  onGoTo={setActiveTab}
                />
              )}

              {activeTab === "versions" && (
                <AssistantVersionsTab
                  profileId={activeProfileId}
                  onRestored={handleVersionRestored}
                />
              )}
            </div>

            {/* Simulador centrado y más largo en Desktop */}
            <section
              ref={simSectionRef}
              aria-label="Simulador de cliente en vivo"
              className="hidden lg:block w-full max-w-3xl mx-auto"
            >
              {simulatorCard}
            </section>
          </div>
        )}
      </div>

      {/* Modal de contactos bloqueados y pausados por anti-spam */}
      <BlockedContactsModal
        isOpen={isBlockedModalOpen}
        onOpenChange={setIsBlockedModalOpen}
        ignoredPhones={waIgnoredPhonesText
          .split(/[,\n;]+/)
          .map((s) => s.trim())
          .filter(Boolean)}
        conversations={conversations}
        saving={savingWa}
        onSaveIgnoredPhones={async (nextPhones) => {
          setWaIgnoredPhonesText(nextPhones.join(", "));
          await handleChannelChange({ ignored_phones: nextPhones });
        }}
        onUploadFileClick={() => contactFileInputRef.current?.click()}
        onReactivateConversation={async (conv) => {
          await handleToggleConvStatus(conv);
        }}
        onBlockConversation={async (conv) => {
          await handleBlockContact(conv);
        }}
      />

      {/* Bottom Sheet (Mobile) para el Simulador en Vivo */}
      <Modal
        closeButton={<ModalCloseButton aria-label="Cerrar simulador" />}
        isOpen={isMobileSimOpen}
        onOpenChange={setIsMobileSimOpen}
        size="xl"
        scrollBehavior="inside"
        placement="bottom"
        backdrop="blur"
      >
        <ModalContent>
          <ModalBody className="p-0">{simulatorCard}</ModalBody>
        </ModalContent>
      </Modal>

      {/* PENDIENTES: chats que esperan al músico y dudas sin responder */}
      <div
        id={`${baseId}-panel-pending`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-pending`}
        hidden={activeTab !== "pending"}
      >
        {activeTab === "pending" && (
          <AssistantPendingTab
            profileId={activeProfileId}
            conversations={conversationsNeedingYou}
            pending={pendingQuestions}
            onPendingResolved={(id) =>
              setPendingQuestions((prev) => prev.filter((q) => q.id !== id))
            }
            onOpenConversation={handleOpenConversation}
          />
        )}
      </div>

      {/* TAB 2: CONEXIÓN WHATSAPP OFICIAL (META CLOUD API) */}
      <div
        id={`${baseId}-panel-whatsapp`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-whatsapp`}
        hidden={activeTab !== "whatsapp"}
      >
        {activeTab === "whatsapp" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <Card className="lg:col-span-7 border border-default-200/80 shadow-soft rounded-3xl">
              <CardBody className="flex flex-col gap-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                      <Icon
                        icon="ic:baseline-whatsapp"
                        className="text-emerald-600"
                        width={22}
                      />
                      Conectar tu WhatsApp Business
                    </h2>
                    <p className="text-xs text-default-500">
                      El asistente responderá desde tu propio número de WhatsApp
                      Business y conocerá todos tus perfiles publicados en
                      Chivapp.
                    </p>
                  </div>
                  <Chip
                    size="sm"
                    color={waChannel?.phone_number_id ? "success" : "warning"}
                    variant="flat"
                  >
                    {waChannel?.phone_number_id
                      ? "Vinculado"
                      : "Pendiente de vincular"}
                  </Chip>
                </div>

                {waChannel?.phone_number_id ? (
                  <>
                    <div className="rounded-2xl border border-success-200 bg-success-50 p-3.5 flex items-center justify-between gap-3">
                      <div className="text-sm">
                        <p className="font-bold text-foreground">
                          {waChannel.display_phone || "Número conectado"}
                        </p>
                        <p className="text-xs text-default-600">
                          Tu asistente responde cuando un cliente te escribe a
                          este número. Nunca inicia la conversación.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        radius="full"
                        isLoading={connectingWa}
                        onPress={handleDisconnectWhatsApp}
                      >
                        Desconectar
                      </Button>
                    </div>

                    <div className="rounded-2xl border border-default-200/80 bg-default-50/60 p-4 flex flex-col gap-2.5">
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Icon
                          icon="lucide:sparkles"
                          className="text-primary"
                          width={15}
                          aria-hidden="true"
                        />
                        Funciones activas en tu WhatsApp
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-default-600">
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Webhook activo:</strong>{" "}
                            texto, audios, fotos y ubicación
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Agrupación (3.5 s):</strong>{" "}
                            une ráfagas antes de responder
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Escribiendo… y ✓✓:</strong>{" "}
                            feedback natural en vivo
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Portafolio y botones:</strong>{" "}
                            fotos, GPS y enlace de pago
                          </span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : waChannel?.embedded_signup_available ? (
                  <div className="rounded-xl border border-default-200 bg-default-50 p-3.5 flex flex-col gap-2">
                    <p className="text-xs text-default-600">
                      Conecta el número de tu app WhatsApp Business sin perder
                      tus chats: seguirás escribiendo desde tu celular y el
                      asistente contestará a quienes te pregunten por tu tarifa.
                      Si respondes tú en una conversación, el asistente se pausa
                      en ella.
                    </p>
                    <ul className="list-disc pl-5 text-xs text-default-600 flex flex-col gap-1">
                      <li>
                        Usa la app <strong>WhatsApp Business</strong> (no el
                        WhatsApp personal), versión actualizada.
                      </li>
                      <li>
                        Meta te pedirá entrar con Facebook y elegir o crear tu
                        negocio.
                      </li>
                      <li>
                        Al conectar, se cierran los dispositivos vinculados (los
                        puedes volver a vincular), y los mensajes temporales,
                        &quot;ver una vez&quot; y las listas de difusión pasan a
                        funcionar de forma limitada.
                      </li>
                      <li>
                        Abre tu app de WhatsApp Business al menos cada dos
                        semanas, o Meta desconectará el asistente.
                      </li>
                      <li>
                        Los primeros 1.000 mensajes del asistente cada mes son
                        gratis. Si lo superas, Meta te cobra a ti con la
                        tarjeta que registres en tu cuenta de WhatsApp
                        Business.
                      </li>
                    </ul>
                    <div>
                      <Button
                        color="success"
                        className="text-white"
                        isLoading={connectingWa}
                        onPress={handleConnectWhatsApp}
                        startContent={
                          <Icon icon="ic:baseline-whatsapp" width={18} />
                        }
                      >
                        Conectar WhatsApp
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-default-500">
                    La conexión automática aún no está habilitada. Pronto podrás
                    conectar tu número con un solo botón.
                  </p>
                )}

                <details className="group">
                  <summary className="cursor-pointer text-xs font-semibold text-default-500 select-none">
                    Conexión manual (avanzado)
                  </summary>
                  <div className="flex flex-col gap-4 pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Phone Number ID (Meta)"
                    labelPlacement="outside"
                    placeholder="Ej. 105928374651928"
                    value={waPhoneNumberId}
                    onValueChange={setWaPhoneNumberId}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                  <Input
                    label="WhatsApp Business Account ID (WABA)"
                    labelPlacement="outside"
                    placeholder="Ej. 109283746519283"
                    value={waWabaId}
                    onValueChange={setWaWabaId}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Número visible (Display Phone)"
                    labelPlacement="outside"
                    placeholder="Ej. +51 987 654 321"
                    type="tel"
                    inputMode="tel"
                    value={waDisplayPhone}
                    onValueChange={setWaDisplayPhone}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                  <Input
                    label={
                      waChannel?.has_access_token
                        ? "Access Token permanente (ya guardado)"
                        : "Access Token de Meta Cloud API"
                    }
                    labelPlacement="outside"
                    type="password"
                    placeholder="EAAB..."
                    value={waAccessToken}
                    onValueChange={setWaAccessToken}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                </div>

                {waChannel && (
                  <div className="rounded-xl border border-default-200 bg-default-50 p-3.5 flex flex-col gap-2">
                    <p className="text-xs font-bold text-foreground">
                      Datos de Webhook para tu panel de Meta Developers:
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-default-600 truncate">
                        <strong>Callback URL:</strong> {waChannel.webhook_url}
                      </span>
                      <Button
                        size="sm"
                        variant="flat"
                        onPress={() => {
                          navigator.clipboard.writeText(waChannel.webhook_url);
                          addToast({
                            title: "URL de Webhook copiada",
                            color: "success",
                          });
                        }}
                      >
                        Copiar URL
                      </Button>
                    </div>
                    {waChannel.webhook_verify_token && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-default-600 truncate">
                          <strong>Verify Token:</strong>{" "}
                          {waChannel.webhook_verify_token}
                        </span>
                        <Button
                          size="sm"
                          variant="flat"
                          onPress={() => {
                            navigator.clipboard.writeText(
                              waChannel.webhook_verify_token || "",
                            );
                            addToast({
                              title: "Verify Token copiado",
                              color: "success",
                            });
                          }}
                        >
                          Copiar Token
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    color="primary"
                    isLoading={savingWa}
                    onPress={handleSaveWhatsApp}
                  >
                    Guardar conexión de WhatsApp
                  </Button>
                </div>
                  </div>
                </details>
              </CardBody>
            </Card>

            {/* Reglas de protección de chats personales e integrantes */}
            <Card className="lg:col-span-5 border border-default-200/80 shadow-soft rounded-3xl">
              <CardBody className="flex flex-col gap-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <Icon
                      icon="lucide:shield-check"
                      className="text-primary"
                      width={18}
                    />
                    Protección de chats personales e integrantes
                  </h3>
                  <span className="text-[11px] font-medium text-default-400 shrink-0">
                    Guardado automático
                  </span>
                </div>

                <Switch
                  isSelected={waIsActive}
                  onValueChange={(next) => {
                    setWaIsActive(next);
                    void handleChannelChange({ is_active: next });
                  }}
                  size="sm"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">
                      Responder automáticamente en WhatsApp
                    </span>
                    <span className="text-[11px] text-default-500">
                      Puedes apagarlo temporalmente cuando quieras.
                    </span>
                  </div>
                </Switch>

                <Switch
                  isSelected={waIgnoreMembers}
                  onValueChange={(next) => {
                    setWaIgnoreMembers(next);
                    void handleChannelChange({ ignore_ensemble_members: next });
                  }}
                  size="sm"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">
                      Ignorar a los integrantes de mi agrupación
                    </span>
                    <span className="text-[11px] text-default-500">
                      La IA nunca responderá a los números registrados en tu
                      sección Integrantes.
                    </span>
                  </div>
                </Switch>

                <Switch
                  isSelected={waIgnorePersonal}
                  onValueChange={(next) => {
                    setWaIgnorePersonal(next);
                    void handleChannelChange({ ignore_personal_chats: next });
                  }}
                  size="sm"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">
                      Filtro inteligente de chats personales / familiares
                    </span>
                    <span className="text-[11px] text-default-500">
                      Solo interviene cuando el mensaje consulta por eventos,
                      precios, fechas o presentaciones.
                    </span>
                  </div>
                </Switch>

                <Switch
                  isSelected={waAutoPause}
                  onValueChange={(next) => {
                    setWaAutoPause(next);
                    void handleChannelChange({
                      auto_pause_on_human_reply: next,
                    });
                  }}
                  size="sm"
                >
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">
                      Pausar IA automáticamente cuando yo escribo desde mi
                      celular
                    </span>
                    <span className="text-[11px] text-default-500">
                      Si intervienes manualmente en un chat, el bot se silencia
                      en esa conversación.
                    </span>
                  </div>
                </Switch>

                <div className="flex flex-col gap-2.5 pt-2 border-t border-default-200/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Números excluidos ({
                        waIgnoredPhonesText
                          .split(/[,\n;]+/)
                          .map((s) => s.trim())
                          .filter(Boolean).length
                      }/1000)
                    </span>
                    <input
                      ref={contactFileInputRef}
                      type="file"
                      accept=".vcf,.csv,.txt,text/vcard,text/csv,text/plain"
                      className="hidden"
                      onChange={(e) => void handleImportContactsFile(e)}
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="bordered"
                        radius="full"
                        className="text-xs font-semibold"
                        startContent={<Icon icon="lucide:shield-ban" width={14} />}
                        onPress={() => setIsBlockedModalOpen(true)}
                      >
                        Ver bloqueados
                      </Button>
                      <Button
                        size="sm"
                        variant="flat"
                        radius="full"
                        className="text-xs font-semibold"
                        startContent={<Icon icon="lucide:upload" width={14} />}
                        onPress={() => contactFileInputRef.current?.click()}
                      >
                        Subir contactos (.vcf / .csv)
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    aria-label="Números adicionales a excluir"
                    placeholder="Pega números separados por coma o salto de línea (ej. 999888777, 911222333) o sube tus contactos exportados."
                    minRows={2}
                    size="sm"
                    variant="bordered"
                    radius="lg"
                    value={waIgnoredPhonesText}
                    onValueChange={setWaIgnoredPhonesText}
                  />

                  <Button
                    size="sm"
                    color="primary"
                    radius="full"
                    className="self-end font-bold px-5"
                    isLoading={savingWa}
                    onPress={handleSaveIgnoredPhones}
                  >
                    Guardar exclusiones
                  </Button>
                </div>
              </CardBody>
            </Card>
          </div>
        )}
      </div>

      {/* CONVERSACIONES Y ENLACES GENERADOS (Maestro-Detalle simétrico) */}
      <div
        id={`${baseId}-panel-conversations`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-conversations`}
        hidden={activeTab !== "conversations"}
      >
        {activeTab === "conversations" && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)] xl:grid-cols-[27rem_minmax(0,1fr)] gap-4 items-start">
            <Card className="border border-default-200/80 shadow-soft rounded-3xl">
              <CardBody className="p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-foreground truncate">
                    Conversaciones recientes ({conversations.length})
                  </h2>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="flat"
                      radius="full"
                      className="text-xs font-semibold"
                      startContent={<Icon icon="lucide:shield-ban" width={13} />}
                      onPress={() => setIsBlockedModalOpen(true)}
                    >
                      Bloqueados
                    </Button>
                    <Button
                      size="sm"
                    variant="light"
                    radius="full"
                    isLoading={loadingConversations}
                    onPress={async () => {
                      setLoadingConversations(true);
                      try {
                        const list = await listAssistantConversations();
                        setConversations(list);
                      } finally {
                        setLoadingConversations(false);
                      }
                    }}
                  >
                    Actualizar
                  </Button>
                  </div>
                </div>

                {conversations.length === 0 ? (
                  <p className="text-xs text-default-500 py-8 text-center">
                    Aún no hay conversaciones registradas. Prueba el simulador
                    en la pestaña Entrenamiento.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[560px] overflow-y-auto">
                    {conversations.map((conv) => {
                      const isSel = selectedConversation?.id === conv.id;
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          aria-pressed={isSel}
                          onClick={() => {
                            handleSelectConversation(conv.id);
                            if (
                              typeof window !== "undefined" &&
                              window.innerWidth < 1024
                            ) {
                              setIsMobileConvOpen(true);
                            }
                          }}
                          className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                            isSel
                              ? "border-primary bg-primary/5 shadow-soft ring-1 ring-primary/30"
                              : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground truncate">
                              {conv.client_name ||
                                conv.client_phone ||
                                "Cliente"}
                            </span>
                            <Chip
                              size="sm"
                              variant="flat"
                              className="h-5 text-[11px] shrink-0"
                              color={
                                conv.status === "needs_musician"
                                  ? "warning"
                                  : conv.status === "bot_active" ||
                                      conv.status === "link_sent"
                                    ? "success"
                                    : "default"
                              }
                            >
                              {conv.status === "needs_musician"
                                ? "Requiere atención"
                                : conv.status === "paused_by_musician"
                                  ? "Pausado por ti"
                                  : conv.status === "ignored_personal"
                                    ? "Ignorado"
                                    : conv.status === "link_sent"
                                      ? "Link enviado"
                                      : "IA Activa"}
                            </Chip>
                          </div>
                          <p className="text-[11px] text-default-500 mt-1 truncate">
                            {conv.channel === "whatsapp"
                              ? "WhatsApp"
                              : "Simulador"}{" "}
                            · {conv.profile_stage_name || "Perfil"}
                          </p>
                          {conv.last_booking_link_url && (
                            <p className="text-[11px] font-semibold text-success mt-1">
                              ✓ Link de contrato generado
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Panel derecho (Desktop) */}
            <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)]">
              {!selectedConversation ? (
                <Card className="border border-dashed border-default-300/80 bg-content1/80 shadow-soft rounded-3xl">
                  <CardBody className="flex flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                    <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                      <Icon
                        icon="material-symbols:forum-outline"
                        width={28}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="space-y-1.5 max-w-sm">
                      <h3 className="text-base font-bold text-foreground">
                        Selecciona una conversación para ver el detalle
                      </h3>
                      <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                        Haz clic en cualquier chat de la lista para revisar los datos extraídos, el enlace enviado y responder directamente por WhatsApp.
                      </p>
                    </div>
                    <Button
                      color="primary"
                      variant="flat"
                      radius="full"
                      className="font-semibold px-5"
                      onPress={() => setActiveTab("training")}
                    >
                      Probar en el simulador
                    </Button>
                  </CardBody>
                </Card>
              ) : (
                <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                  <CardBody className="p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default-200/70 pb-3">
                      <div>
                        <h3 className="text-base font-bold text-foreground">
                          {selectedConversation.client_name ||
                            selectedConversation.client_phone ||
                            "Cliente"}
                        </h3>
                        <p className="text-xs text-default-500">
                          {selectedConversation.client_phone
                            ? `${selectedConversation.client_phone} · `
                            : ""}
                          Perfil:{" "}
                          <strong>
                            {selectedConversation.profile_stage_name ||
                              activeProfileName}
                          </strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedConversation.client_phone && (
                          <Button
                            as="a"
                            href={`https://wa.me/${selectedConversation.client_phone.replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            size="sm"
                            color="success"
                            variant="flat"
                            radius="full"
                            className="font-semibold"
                            startContent={
                              <Icon icon="ic:baseline-whatsapp" width={16} />
                            }
                          >
                            WhatsApp
                          </Button>
                        )}
                        {selectedConversation.channel === "whatsapp" &&
                          selectedConversation.client_phone && (
                            <Button
                              size="sm"
                              color="danger"
                              variant="flat"
                              radius="full"
                              className="font-semibold"
                              isLoading={
                                blockingContactId === selectedConversation.id
                              }
                              startContent={
                                blockingContactId !== selectedConversation.id ? (
                                  <Icon icon="lucide:user-x" width={14} />
                                ) : undefined
                              }
                              onPress={() =>
                                void handleBlockContact(selectedConversation)
                              }
                            >
                              No responder a este número
                            </Button>
                          )}
                        <Button
                          size="sm"
                          color={
                            selectedConversation.status === "bot_active" ||
                            selectedConversation.status === "link_sent"
                              ? "warning"
                              : "success"
                          }
                          variant="bordered"
                          radius="full"
                          className="font-semibold"
                          onPress={() =>
                            void handleToggleConvStatus(selectedConversation)
                          }
                        >
                          {selectedConversation.status === "bot_active" ||
                          selectedConversation.status === "link_sent"
                            ? "Pausar IA"
                            : "Reactivar IA"}
                        </Button>
                      </div>
                    </div>

                    {selectedConversation.escalation_reason && (
                      <div className="rounded-2xl bg-warning/15 border border-warning/30 p-3 text-xs text-warning-text">
                        <strong>Motivo de aviso:</strong>{" "}
                        {selectedConversation.escalation_reason}
                      </div>
                    )}

                    {/* Resumen de datos extraídos */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-default-50/60 rounded-2xl p-3.5 border border-default-200/80 text-xs">
                      <div>
                        <span className="text-default-500 block">Fecha:</span>
                        <strong>
                          {String(
                            selectedConversation.extracted_data?.event_date ||
                              "Por definir",
                          )}
                        </strong>
                      </div>
                      <div>
                        <span className="text-default-500 block">Hora:</span>
                        <strong>
                          {String(
                            selectedConversation.extracted_data?.start_time ||
                              "Por definir",
                          )}
                        </strong>
                      </div>
                      <div>
                        <span className="text-default-500 block">Evento:</span>
                        <strong>
                          {String(
                            selectedConversation.extracted_data?.event_type ||
                              "Por definir",
                          )}
                        </strong>
                      </div>
                      <div className="col-span-2">
                        <span className="text-default-500 block">
                          Dirección:
                        </span>
                        <strong>
                          {String(
                            selectedConversation.extracted_data
                              ?.location_address || "Por definir",
                          )}
                        </strong>
                      </div>
                      <div>
                        <span className="text-default-500 block">
                          Cotización:
                        </span>
                        <strong className="text-primary-text tabular-nums">
                          {selectedConversation.extracted_data?.calculated_price
                            ? formatCurrency(
                                Number(
                                  selectedConversation.extracted_data
                                    .calculated_price,
                                ),
                              )
                            : "—"}
                        </strong>
                      </div>
                    </div>

                    {selectedConversation.last_booking_link_url && (
                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-success/10 border border-success/30 p-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-success-text">
                            Enlace de contrato pre-llenado enviado al cliente
                          </p>
                          <p className="text-xs truncate text-default-600">
                            {selectedConversation.last_booking_link_url}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          color="success"
                          variant="flat"
                          radius="full"
                          className="font-semibold shrink-0"
                          as="a"
                          href={selectedConversation.last_booking_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ver contrato
                        </Button>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto p-3.5 rounded-2xl bg-default-50/60 border border-default-200/80">
                      {selectedConversation.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-2xl px-3.5 py-2 text-xs max-w-[85%] whitespace-pre-line ${
                            m.sender === "client"
                              ? "self-start bg-content1 border border-default-200 text-foreground"
                              : m.sender === "musician"
                                ? "self-end bg-primary text-primary-foreground"
                                : "self-end bg-emerald-600 text-white"
                          }`}
                        >
                          {m.sender === "musician" && (
                            <span className="block text-[10px] font-bold opacity-85 mb-0.5">
                              Tú (manual)
                            </span>
                          )}
                          {m.text}
                        </div>
                      ))}
                    </div>

                    {/* Respuesta directa del músico */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendManualReply(selectedConversation);
                      }}
                      className="flex items-center gap-2 pt-2 border-t border-default-200/70"
                    >
                      <Input
                        aria-label="Responder directamente al cliente"
                        placeholder={
                          selectedConversation.channel === "whatsapp"
                            ? "Responder directo por WhatsApp (pausa la IA)..."
                            : "Agregar nota / respuesta manual..."
                        }
                        value={manualReply}
                        onValueChange={setManualReply}
                        variant="bordered"
                        radius="full"
                        size="sm"
                        isDisabled={sendingManualReply}
                      />
                      <Button
                        type="submit"
                        color="primary"
                        radius="full"
                        size="sm"
                        className="font-bold px-4 shrink-0"
                        isLoading={sendingManualReply}
                        isDisabled={!manualReply.trim()}
                      >
                        Enviar
                      </Button>
                    </form>
                  </CardBody>
                </Card>
              )}
            </div>

            {/* Bottom Sheet (Mobile) para detalle de conversación (paridad total con Desktop) */}
            <Modal
              closeButton={<ModalCloseButton aria-label="Cerrar chat" />}
              isOpen={isMobileConvOpen && Boolean(selectedConversation)}
              onOpenChange={setIsMobileConvOpen}
              size="2xl"
              scrollBehavior="inside"
              placement="bottom"
              backdrop="blur"
            >
              <ModalContent>
                <ModalBody className="p-4 sm:p-5 flex flex-col gap-3.5">
                  {selectedConversation && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default-200/70 pb-3 pr-8">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-foreground truncate">
                            {selectedConversation.client_name ||
                              selectedConversation.client_phone ||
                              "Cliente"}
                          </h3>
                          <p className="text-xs text-default-500 truncate">
                            {selectedConversation.client_phone
                              ? `${selectedConversation.client_phone} · `
                              : ""}
                            {selectedConversation.profile_stage_name ||
                              activeProfileName}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {selectedConversation.client_phone && (
                            <Button
                              as="a"
                              href={`https://wa.me/${selectedConversation.client_phone.replace(/\D/g, "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              size="sm"
                              color="success"
                              variant="flat"
                              radius="full"
                              className="font-semibold"
                              startContent={
                                <Icon icon="ic:baseline-whatsapp" width={15} />
                              }
                            >
                              WhatsApp
                            </Button>
                          )}
                          {selectedConversation.channel === "whatsapp" &&
                            selectedConversation.client_phone && (
                              <Button
                                size="sm"
                                color="danger"
                                variant="flat"
                                radius="full"
                                className="font-semibold"
                                isLoading={
                                  blockingContactId === selectedConversation.id
                                }
                                startContent={
                                  blockingContactId !==
                                  selectedConversation.id ? (
                                    <Icon icon="lucide:user-x" width={14} />
                                  ) : undefined
                                }
                                onPress={() =>
                                  void handleBlockContact(selectedConversation)
                                }
                              >
                                Excluir
                              </Button>
                            )}
                          <Button
                            size="sm"
                            color={
                              selectedConversation.status === "bot_active" ||
                              selectedConversation.status === "link_sent"
                                ? "warning"
                                : "success"
                            }
                            variant="bordered"
                            radius="full"
                            className="font-semibold"
                            onPress={() =>
                              void handleToggleConvStatus(selectedConversation)
                            }
                          >
                            {selectedConversation.status === "bot_active" ||
                            selectedConversation.status === "link_sent"
                              ? "Pausar IA"
                              : "Reactivar IA"}
                          </Button>
                        </div>
                      </div>

                      {selectedConversation.escalation_reason && (
                        <div className="rounded-2xl bg-warning/15 border border-warning/30 p-3 text-xs text-warning-text">
                          <strong>Motivo de aviso:</strong>{" "}
                          {selectedConversation.escalation_reason}
                        </div>
                      )}

                      {/* Resumen de datos extraídos */}
                      <div className="grid grid-cols-2 gap-2.5 bg-default-50/60 rounded-2xl p-3 border border-default-200/80 text-xs">
                        <div>
                          <span className="text-default-500 block">Fecha:</span>
                          <strong>
                            {String(
                              selectedConversation.extracted_data?.event_date ||
                                "Por definir",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-default-500 block">Hora:</span>
                          <strong>
                            {String(
                              selectedConversation.extracted_data?.start_time ||
                                "Por definir",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-default-500 block">Evento:</span>
                          <strong>
                            {String(
                              selectedConversation.extracted_data?.event_type ||
                                "Por definir",
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-default-500 block">
                            Cotización:
                          </span>
                          <strong className="text-primary-text tabular-nums">
                            {selectedConversation.extracted_data?.calculated_price
                              ? formatCurrency(
                                  Number(
                                    selectedConversation.extracted_data
                                      .calculated_price,
                                  ),
                                )
                              : "—"}
                          </strong>
                        </div>
                        <div className="col-span-2">
                          <span className="text-default-500 block">
                            Dirección:
                          </span>
                          <strong>
                            {String(
                              selectedConversation.extracted_data
                                ?.location_address || "Por definir",
                            )}
                          </strong>
                        </div>
                      </div>

                      {selectedConversation.last_booking_link_url && (
                        <div className="flex items-center justify-between gap-2 rounded-2xl bg-success/10 border border-success/30 p-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-success-text">
                              Enlace de contrato enviado
                            </p>
                            <p className="text-xs truncate text-default-600">
                              {selectedConversation.last_booking_link_url}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            color="success"
                            variant="flat"
                            radius="full"
                            className="font-semibold shrink-0"
                            as="a"
                            href={selectedConversation.last_booking_link_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Ver contrato
                          </Button>
                        </div>
                      )}

                      <div className="flex flex-col gap-2 max-h-[38vh] overflow-y-auto overscroll-contain p-3 rounded-2xl bg-default-50/60 border border-default-200/80">
                        {selectedConversation.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-2xl px-3 py-2 text-xs max-w-[88%] whitespace-pre-line ${
                              m.sender === "client"
                                ? "self-start bg-content1 border border-default-200 text-foreground"
                                : m.sender === "musician"
                                  ? "self-end bg-primary text-primary-foreground"
                                  : "self-end bg-emerald-600 text-white"
                            }`}
                          >
                            {m.sender === "musician" && (
                              <span className="block text-[10px] font-bold opacity-85 mb-0.5">
                                Tú (manual)
                              </span>
                            )}
                            {m.text}
                          </div>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSendManualReply(selectedConversation);
                        }}
                        className="flex items-center gap-2 pt-1"
                      >
                        <Input
                          aria-label="Responder al cliente"
                          placeholder={
                            selectedConversation.channel === "whatsapp"
                              ? "Responder por WhatsApp (pausa IA)..."
                              : "Escribe tu respuesta..."
                          }
                          value={manualReply}
                          onValueChange={setManualReply}
                          variant="bordered"
                          radius="full"
                          size="sm"
                          isDisabled={sendingManualReply}
                        />
                        <Button
                          type="submit"
                          color="primary"
                          radius="full"
                          size="sm"
                          className="font-bold px-4 shrink-0"
                          isLoading={sendingManualReply}
                          isDisabled={!manualReply.trim()}
                        >
                          Enviar
                        </Button>
                      </form>
                    </>
                  )}
                </ModalBody>
              </ModalContent>
            </Modal>
          </div>
        )}
      </div>
    </div>
  );
}
