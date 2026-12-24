"use client";

import { useEffect, useState } from "react";
import { Button, Chip, Spinner } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
  getAssistantReadiness,
  type AssistantReadiness,
  type AssistantReadinessItem,
  type AssistantTrace,
} from "@/lib/assistant";
import AssistantUsageBanner from "@/components/musician/assistant-usage-banner";
import {
  InlineNotice,
  ProgressBar,
  SectionCard,
  errorText,
  type AssistantTabKey,
} from "./shared";

export function scoreMessage(score: number): string {
  if (score >= 85) return "Tu asistente está listo para atender solo.";
  if (score >= 60) {
    return "Ya responde bien lo básico. Lo que falta son dudas que hoy te deriva a ti.";
  }
  return "Todavía te derivará muchas consultas.";
}

function ScoreRing({ score }: { score: number }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, score));
  const offset = circumference * (1 - clamped / 100);
  return (
    <div className="relative h-[100px] w-[100px] shrink-0">
      <svg
        viewBox="0 0 100 100"
        className="h-[100px] w-[100px] -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          className="text-default-200"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-primary transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums text-foreground"
        role="img"
        aria-label={`Preparación del asistente: ${clamped} por ciento`}
      >
        {clamped}%
      </span>
    </div>
  );
}

type FlowNodeId = "channel" | "voice" | "brain" | "closing" | "fallback";

function activeNodesFromTrace(trace: AssistantTrace | null | undefined): Set<FlowNodeId> {
  const active = new Set<FlowNodeId>();
  if (!trace) return active;
  active.add("channel");
  active.add("voice");
  const tools = new Set(trace.tools ?? []);
  const sources = new Set((trace.knowledge ?? []).map((k) => k.source));
  if (
    tools.has("quote") ||
    tools.has("check_availability") ||
    tools.has("search_knowledge") ||
    sources.size > 0
  ) {
    active.add("brain");
  }
  if (
    tools.has("create_booking_link") ||
    tools.has("update_reservation") ||
    tools.has("send_portfolio_photos")
  ) {
    active.add("closing");
  }
  if (tools.has("ask_musician") || tools.has("handoff_to_musician")) {
    active.add("fallback");
  }
  return active;
}

function FlowConnector({ lit }: { lit: boolean }) {
  return (
    <div className="flex flex-col items-center py-0.5" aria-hidden="true">
      <div
        className={`h-5 w-0.5 transition-colors duration-300 ${
          lit ? "bg-primary" : "bg-default-200"
        }`}
      />
      <Icon
        icon="material-symbols:keyboard-arrow-down-rounded"
        width={18}
        className={`-mt-1.5 transition-colors duration-300 ${
          lit ? "text-primary" : "text-default-300"
        }`}
      />
    </div>
  );
}

function FlowBlock({
  stepNumber,
  icon,
  title,
  detail,
  status,
  pendingLabel = "Por configurar",
  lit,
  ctaLabel,
  onPress,
  progress,
  children,
}: {
  stepNumber: number;
  icon: string;
  title: string;
  detail: string;
  status: "ready" | "partial" | "pending";
  pendingLabel?: string;
  lit: boolean;
  ctaLabel?: string;
  onPress?: () => void;
  progress?: number;
  children?: React.ReactNode;
}) {
  const statusChip =
    status === "ready"
      ? { label: "Listo", color: "success" as const }
      : status === "partial"
        ? { label: "En progreso", color: "warning" as const }
        : { label: pendingLabel, color: "default" as const };

  return (
    <div
      className={`rounded-2xl border p-4 transition-all duration-300 ${
        lit
          ? "border-primary bg-primary/[0.06] shadow-sm ring-1 ring-primary/25"
          : "border-default-200 bg-content1 hover:border-default-300"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              lit
                ? "bg-primary text-primary-foreground"
                : status === "ready"
                  ? "bg-success/15 text-success"
                  : "bg-default-100 text-default-600"
            }`}
          >
            <Icon icon={icon} width={20} aria-hidden="true" />
            <span className="absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-background border border-default-200 text-[10px] font-bold text-default-600">
              {stepNumber}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-foreground">{title}</p>
              <Chip size="sm" color={statusChip.color} variant="flat" className="h-5 text-[11px]">
                {statusChip.label}
              </Chip>
              {lit && (
                <Chip
                  size="sm"
                  color="primary"
                  variant="flat"
                  className="h-5 text-[11px] font-semibold"
                >
                  Activo en tu prueba
                </Chip>
              )}
            </div>
            <p className="mt-0.5 text-xs text-default-500">{detail}</p>
            {typeof progress === "number" && progress < 1 && (
              <div className="mt-2 max-w-xs">
                <ProgressBar value={progress} label={title} />
              </div>
            )}
          </div>
        </div>
        {ctaLabel && onPress && (
          <Button
            size="sm"
            variant={lit ? "solid" : "flat"}
            color={lit ? "primary" : "default"}
            radius="full"
            className="min-h-11 shrink-0 font-semibold"
            onPress={onPress}
          >
            {ctaLabel}
          </Button>
        )}
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}

export default function AssistantHomeTab({
  profileId,
  usageRefreshKey,
  onGoTo,
  lastTrace,
}: {
  profileId: string | null;
  usageRefreshKey: number;
  onGoTo: (tab: AssistantTabKey) => void;
  lastTrace?: AssistantTrace | null;
}) {
  const [readiness, setReadiness] = useState<AssistantReadiness | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getAssistantReadiness(profileId);
        if (cancelled) return;
        setReadiness(data);
        setError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(errorText(err, "No se pudo calcular la preparación."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const itemByKey = (key: string): AssistantReadinessItem | undefined =>
    readiness?.items.find((i) => i.key === key);

  const pricingItem = itemByKey("pricing");
  const knowledgeItem = itemByKey("knowledge");
  const voiceItem = itemByKey("voice");
  const pendingItem = itemByKey("pending");
  const whatsappItem = itemByKey("whatsapp");
  const testsItem = itemByKey("tests");

  const statusOf = (item?: AssistantReadinessItem): "ready" | "partial" | "pending" => {
    if (!item) return "pending";
    if (item.progress >= 1) return "ready";
    if (item.progress > 0) return "partial";
    return "pending";
  };

  const litNodes = activeNodesFromTrace(lastTrace);
  const brainProgress =
    ((pricingItem?.progress ?? 0) + (knowledgeItem?.progress ?? 0)) / 2;
  const brainStatus: "ready" | "partial" | "pending" =
    brainProgress >= 1 ? "ready" : brainProgress > 0 ? "partial" : "pending";

  return (
    <div className="flex flex-col gap-5">
      {error && <InlineNotice>{error}</InlineNotice>}

      {!readiness && !error && (
        <div className="flex justify-center py-10">
          <Spinner label="Revisando qué tan preparado está tu asistente..." />
        </div>
      )}

      {readiness && (
        <>
          <SectionCard title="Qué tan preparado está tu asistente">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <ScoreRing score={readiness.score} />
              <div className="flex flex-col gap-1.5 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {scoreMessage(readiness.score)}
                </p>
                <p className="text-xs text-default-500 sm:text-sm">
                  Cuenta tu entrenamiento, las pruebas, las dudas pendientes y WhatsApp.
                  Toca cualquier bloque del flujo para entrenarlo. Cuando escribas
                  en el simulador, verás iluminarse los bloques que usó tu asistente.
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Cómo piensa tu asistente"
            icon="mdi:sitemap-outline"
            subtitle="Flujo conectado paso a paso: desde que llega un mensaje hasta que cierra la reserva."
          >
            <div className="flex flex-col">
              {/* 1. Canal de entrada */}
              <FlowBlock
                stepNumber={1}
                icon="mdi:whatsapp"
                title="Cuando escribe un cliente"
                detail={
                  whatsappItem?.detail ||
                  "Atiende por WhatsApp o en el Simulador en vivo."
                }
                status={statusOf(whatsappItem)}
                lit={litNodes.has("channel")}
                ctaLabel={whatsappItem && whatsappItem.progress >= 1 ? "Configurar" : "Conectar"}
                onPress={() => onGoTo("whatsapp")}
              />

              <FlowConnector lit={litNodes.has("voice")} />

              {/* 2. Tu voz y saludo */}
              <FlowBlock
                stepNumber={2}
                icon="material-symbols:chat"
                title="Cómo habla"
                detail={voiceItem?.detail || "Define tono cercano, formal o breve y ejemplos tuyos."}
                status={statusOf(voiceItem)}
                lit={litNodes.has("voice")}
                progress={voiceItem?.progress}
                ctaLabel={voiceItem && voiceItem.progress >= 1 ? "Editar" : "Agregar"}
                onPress={() => onGoTo("voice")}
              />

              <FlowConnector lit={litNodes.has("brain")} />

              {/* 3. Cerebro y fuentes (Tarifario + Conocimiento + Agenda) */}
              <FlowBlock
                stepNumber={3}
                icon="mdi:brain"
                title="Consulta tus fuentes"
                detail="Combina tus tarifas, tu agenda y lo que le enseñaste (sin inventar datos)."
                status={brainStatus}
                lit={litNodes.has("brain")}
                progress={brainProgress}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onGoTo("training")}
                    className="flex items-start justify-between gap-2 rounded-xl border border-default-200 bg-default-50/70 p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">
                        Precios y zonas
                      </p>
                      <p className="mt-0.5 text-xs text-default-600">
                        {pricingItem?.detail || "Paquetes, recargos y zonas."}
                      </p>
                    </div>
                    <Icon
                      icon="material-symbols:arrow-forward-rounded"
                      width={16}
                      className="mt-0.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoTo("knowledge")}
                    className="flex items-start justify-between gap-2 rounded-xl border border-default-200 bg-default-50/70 p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">
                        Lo que sabe
                      </p>
                      <p className="mt-0.5 text-xs text-default-600">
                        {knowledgeItem?.detail || "Preguntas frecuentes y plantillas."}
                      </p>
                    </div>
                    <Icon
                      icon="material-symbols:arrow-forward-rounded"
                      width={16}
                      className="mt-0.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </FlowBlock>

              <FlowConnector lit={litNodes.has("closing")} />

              {/* 4. Cómo atiende y cierra */}
              <FlowBlock
                stepNumber={4}
                icon="material-symbols:support-agent"
                title="Cómo atiende"
                detail={
                  testsItem?.detail ||
                  "Envía cotización, fotos y enlace de pago protegido de Chivapp."
                }
                status={statusOf(testsItem)}
                pendingLabel="Sin probar"
                lit={litNodes.has("closing")}
                ctaLabel="Ajustar"
                onPress={() => onGoTo("flow")}
              />

              <FlowConnector lit={litNodes.has("fallback")} />

              {/* 5. Si no sabe la respuesta */}
              <FlowBlock
                stepNumber={5}
                icon="material-symbols:pending-actions"
                title="Si no sabe o es un caso especial"
                detail={
                  pendingItem?.detail ||
                  "No inventa: guarda la duda para que la respondas una vez y la aprenda."
                }
                status={statusOf(pendingItem)}
                lit={litNodes.has("fallback")}
                ctaLabel={pendingItem && pendingItem.progress < 1 ? "Responder" : "Ver"}
                onPress={() => onGoTo("pending")}
              />
            </div>
          </SectionCard>
        </>
      )}

      <AssistantUsageBanner refreshKey={usageRefreshKey} />
    </div>
  );
}
