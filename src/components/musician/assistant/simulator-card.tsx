"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, CardBody, Spinner, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
  simulateAssistantChat,
  type AssistantConversationOut,
} from "@/lib/assistant";
import {
  startVoiceDictation,
  type VoiceDictationSession,
} from "@/lib/voice-dictation";
import { boldParts } from "./conversation-text";
import MessageAttachments from "./message-attachments";
import AssistantMessageTools from "./message-trace";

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
    label: "📍 Dirección y enlace",
    prompt: "Será en Av. Mariscal Cáceres 820, Huamanga. Soy Carlos Pérez",
  },
] as const;

type BatchSummary = { total: number; handled: number; escalated: number };

function failToast(title: string, err: unknown) {
  addToast({
    title,
    description: (err as Error).message || "Intenta nuevamente.",
    color: "danger",
  });
}

/** Prueba del asistente como cliente. Un solo estado para la columna de escritorio y la ventana de móvil. */
export function useSimulator({
  profileId,
  onChatChanged,
}: {
  profileId: string | null;
  /** Se llama tras cada respuesta para refrescar la lista de conversaciones. */
  onChatChanged: () => void;
}) {
  const [conversation, setConversation] =
    useState<AssistantConversationOut | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const busyRef = useRef(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchSummary, setBatchSummary] = useState<BatchSummary | null>(null);
  const [quoteSummary, setQuoteSummary] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const dictationRef = useRef<VoiceDictationSession | null>(null);

  useEffect(() => () => dictationRef.current?.stop(), []);

  const load = useCallback((latest: AssistantConversationOut | null) => {
    setConversation(latest);
    const summary = latest?.extracted_data?.quote_summary;
    setQuoteSummary(typeof summary === "string" ? summary : null);
    setBatchSummary(null);
  }, []);

  const ask = async (
    message: string | null,
    conversationId: string | null,
    options: { audio?: string; mimeType?: string } = {},
  ) => {
    const res = await simulateAssistantChat({
      profile_id: profileId,
      conversation_id: conversationId,
      message,
      audio_base64: options.audio || null,
      audio_mime_type: options.mimeType || null,
    });
    setConversation(res.conversation);
    setQuoteSummary(res.quote_summary || null);
    return res.conversation;
  };

  const send = async (
    text?: string,
    options: { audio?: string; mimeType?: string } = {},
  ) => {
    if (busyRef.current) return;
    const message = (text ?? input).trim();
    if (!message && !options.audio) return;
    busyRef.current = true;
    setSending(true);
    try {
      await ask(
        message || null,
        conversation?.id ?? null,
        options,
      );
      // Lo escrito solo se borra si se envió.
      if (text === undefined)
        setInput((current) => (current.trim() === message ? "" : current));
      onChatChanged();
    } catch (err: unknown) {
      failToast("Error en el simulador", err);
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  };

  const runToughClients = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSending(true);
    setRunningBatch(true);
    setBatchProgress(0);
    setBatchSummary(null);
    let handled = 0;
    let escalated = 0;
    try {
      for (let i = 0; i < TOUGH_CLIENT_SCENARIOS.length; i += 1) {
        setBatchProgress(i + 1);
        const chat: AssistantConversationOut = await ask(
          TOUGH_CLIENT_SCENARIOS[i].prompt,
          null, // cada cliente en su propio chat: las respuestas no se mezclan
        );
        const tools =
          [...chat.messages].reverse().find((m) => m.sender === "assistant")
            ?.trace?.tools ?? [];
        if (
          tools.includes("ask_musician") ||
          tools.includes("handoff_to_musician") ||
          (tools.length === 0 && chat.status === "needs_musician")
        )
          escalated += 1;
        else handled += 1;
      }
      setBatchSummary({
        total: TOUGH_CLIENT_SCENARIOS.length,
        handled,
        escalated,
      });
    } catch (err: unknown) {
      failToast("No se completó la prueba de los 5 clientes", err);
    } finally {
      busyRef.current = false;
      setSending(false);
      setRunningBatch(false);
      setBatchProgress(0);
      onChatChanged();
    }
  };

  const toggleAudio = async () => {
    if (recording) {
      dictationRef.current?.stop();
      setRecording(false);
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
      dictationRef.current = await startVoiceDictation({
        initialText: input,
        onTranscriptChange: setInput,
        onComplete: ({ transcriptText, base64DataUrl, mimeType }) => {
          const heard = transcriptText.trim();
          if (!heard && !base64DataUrl) return;
          setInput("");
          void send(heard, { audio: base64DataUrl || undefined, mimeType });
        },
      });
      setRecording(true);
    } catch {
      addToast({
        title: "No se pudo acceder al micrófono",
        description:
          "Verifica los permisos de micrófono desde el ícono de la barra de direcciones.",
        color: "warning",
      });
    }
  };

  const messages = conversation?.messages ?? [];
  return {
    profileId,
    conversation,
    load,
    input,
    setInput,
    sending,
    runningBatch,
    batchProgress,
    batchSummary,
    /** Empieza otro chat. No gasta pruebas: el chat nuevo se crea con tu próximo mensaje. */
    restart: () => load(null),
    clearSummary: () => setBatchSummary(null),
    quoteSummary,
    bookingUrl: conversation?.last_booking_link_url ?? null,
    recording,
    send,
    runToughClients,
    toggleAudio,
    messageCount: messages.length,
    lastTrace:
      [...messages].reverse().find((m) => m.sender === "assistant" && m.trace)
        ?.trace ?? null,
  };
}

export type Simulator = ReturnType<typeof useSimulator>;

export default function SimulatorCard({
  sim,
  hasUnsaved = false,
  inModal = false,
}: {
  sim: Simulator;
  hasUnsaved?: boolean;
  /** Deja sitio al botón de cerrar de la ventana. */
  inModal?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [sim.conversation?.messages]);

  return (
    <Card className="border border-primary/30 shadow-soft rounded-3xl overflow-hidden">
      <div
        className={`bg-emerald-700 text-white px-4 py-3 flex items-center justify-between gap-2 ${inModal ? "pr-16" : ""}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon icon="mdi:whatsapp" width={22} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight truncate">
              Simulador en vivo
            </p>
            <p className="text-xs text-emerald-100">
              {hasUnsaved
                ? "Responde con lo último guardado"
                : "Escríbele como si fueras un cliente"}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="flat"
          radius="full"
          className="bg-white/15 text-white text-xs font-semibold shrink-0 min-h-11"
          isDisabled={sim.sending}
          onPress={sim.restart}
        >
          Nuevo chat
        </Button>
      </div>

      <CardBody className="p-0 flex flex-col">
        {/* 5 clientes difíciles + botón «Probar los 5» */}
        <div className="px-3 py-2 bg-default-100/80 border-b border-default-200 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-default-600">
              Clientes difíciles
            </span>
            <Button
              size="sm"
              color="primary"
              variant="flat"
              radius="full"
              className="min-h-11 min-w-0 px-3 text-xs font-semibold lg:min-h-8"
              isLoading={sim.runningBatch}
              isDisabled={sim.sending && !sim.runningBatch}
              onPress={() => void sim.runToughClients()}
            >
              {sim.runningBatch
                ? `Probando ${sim.batchProgress}/${TOUGH_CLIENT_SCENARIOS.length}...`
                : "Probar los 5 (gasta 5 pruebas)"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TOUGH_CLIENT_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                disabled={sim.sending || sim.runningBatch}
                onClick={() => void sim.send(scenario.prompt)}
                className="min-h-11 text-xs lg:min-h-8 bg-content1 hover:bg-primary/10 disabled:opacity-50 border border-default-200 rounded-full px-2.5 py-1 text-default-700 cursor-pointer transition-colors"
              >
                {scenario.label}
              </button>
            ))}
          </div>
          {sim.batchSummary && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-content1 border border-default-200 px-2.5 py-1.5 text-xs">
              <span className="text-default-700">
                <strong className="text-success">{sim.batchSummary.handled}</strong>{" "}
                resueltas por tu IA ·{" "}
                <strong className="text-warning-600">
                  {sim.batchSummary.escalated}
                </strong>{" "}
                derivadas a ti
              </span>
              <button
                type="button"
                aria-label="Cerrar resumen de prueba"
                onClick={() => sim.clearSummary()}
                className="text-default-400 hover:text-foreground cursor-pointer"
              >
                <Icon icon="lucide:x" width={13} />
              </button>
            </div>
          )}
        </div>

        {/* Historial de mensajes */}
        <div
          ref={scrollRef}
          className="h-[46dvh] min-h-[260px] lg:h-[calc(100dvh-var(--app-navbar-height)-24rem)] overflow-y-auto p-4 flex flex-col gap-3 bg-default-50/60"
        >
          {(!sim.conversation || sim.conversation.messages.length === 0) && (
            <div className="my-auto text-center text-xs text-default-500 px-3">
              Escribe o graba un audio como cliente para ver cómo responde tu
              asistente con las tarifas, tono y reglas de este perfil.
            </div>
          )}
          {sim.conversation?.messages.map((msg, msgIdx, allMsgs) => {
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
                  <span className="text-xs opacity-80 mb-0.5 flex items-center gap-1">
                    <Icon icon="lucide:mic" width={12} /> Nota de voz transcrita
                  </span>
                )}
                <MessageAttachments items={msg.attachments} />
                <span>
                  {boldParts(msg.text).map((part, i) =>
                    part.bold ? <strong key={i}>{part.text}</strong> : part.text,
                  )}
                </span>
                {!isClientMsg && (
                  <div className="whitespace-normal">
                    <AssistantMessageTools
                      message={msg}
                      previousClientText={previousClientText}
                      profileId={sim.profileId}
                      allowCorrectWithoutTrace
                      onLearned={(question) =>
                        void sim.send(question)
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
          {sim.sending && (
            <div className="self-start bg-content1 border border-default-200 rounded-2xl px-3.5 py-2 text-xs text-default-500 flex items-center gap-2">
              <Spinner size="sm" /> Revisando agenda y calculando...
            </div>
          )}
        </div>

        {sim.conversation?.status === "needs_musician" && (
          <p
            role="status"
            className="border-t border-warning/30 bg-warning/10 px-3.5 py-2 text-xs text-warning-text"
          >
            Aquí te pasó el chat. En WhatsApp la IA dejaría de responder hasta
            que la reactives; en esta prueba puedes seguir escribiendo.
          </p>
        )}

        {/* Tarjeta del Link de Contrato generado en vivo */}
        {(sim.quoteSummary || sim.bookingUrl) && (
          <div className="px-3.5 py-2.5 bg-success/10 border-t border-success/30 flex flex-col gap-2">
            {sim.quoteSummary && (
              <p className="text-xs font-semibold text-foreground">
                📊 {sim.quoteSummary}
              </p>
            )}
            {sim.bookingUrl && (
              <div className="flex items-center justify-between gap-2 bg-content1 rounded-xl p-2 border border-success/40">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-success">
                    ¡Enlace de contrato creado!
                  </p>
                  <p className="text-xs truncate text-default-600">
                    {sim.bookingUrl}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    color="success"
                    variant="flat"
                    radius="full"
                    as="a"
                    href={sim.bookingUrl}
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
                      void navigator.clipboard.writeText(sim.bookingUrl ?? "");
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
            className="size-11 min-w-11"
            radius="full"
            color={sim.recording ? "danger" : "default"}
            variant={sim.recording ? "solid" : "flat"}
            aria-label={
              sim.recording
                ? "Detener grabación de voz"
                : "Enviar nota de voz al simulador"
            }
            onPress={() => void sim.toggleAudio()}
          >
            <Icon
              icon={sim.recording ? "lucide:square" : "lucide:mic"}
              width={16}
            />
          </Button>
          <input
            type="text"
            aria-label="Mensaje de prueba como cliente"
            placeholder="Escribe como cliente..."
            value={sim.input}
            onChange={(e) => sim.setInput(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void sim.send();
              }
            }}
            className="flex-1 min-w-0 bg-default-100 rounded-full min-h-11 px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <Button
            isIconOnly
            className="size-11 min-w-11"
            radius="full"
            color="primary"
            aria-label="Enviar mensaje al simulador"
            isLoading={sim.sending}
            onPress={() => void sim.send()}
          >
            <Icon icon="lucide:send" width={15} />
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
