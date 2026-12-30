"use client";

import type { ReactNode } from "react";
import { Button, Card, CardBody } from "@heroui/react";
import { Icon } from "@iconify/react";
import type { AssistantConversationOut } from "@/lib/assistant";

export type AssistantTabKey =
  | "home"
  | "flow"
  | "training"
  | "zones"
  | "knowledge"
  | "voice"
  | "pending"
  | "versions"
  | "conversations"
  | "whatsapp";

/** Texto legible de un error de API (el `detail` del servidor ya viene en español). */
export function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/** Conversaciones que esperan al músico (derivadas o con una respuesta que WhatsApp no entregó), del perfil seleccionado. */
export function conversationsNeedingMusician(
  conversations: AssistantConversationOut[],
  profileId: string | null,
): AssistantConversationOut[] {
  return conversations.filter(
    (c) =>
      c.channel !== "simulator" &&
      (c.status === "needs_musician" ||
        (c.unanswered === true &&
          !c.is_blocked &&
          c.messages[c.messages.length - 1]?.delivery === "failed")) &&
      (!profileId || !c.profile_id || c.profile_id === profileId),
  );
}

export const TONE_LABELS: Record<string, string> = {
  cercano: "Cercano",
  formal: "Formal",
  breve: "Breve",
};

export function formatShortDate(value?: string | null): string {
  if (!value) return "";
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Tarjeta de sección común a todas las pestañas del asistente. */
export function SectionCard({
  title,
  subtitle,
  icon,
  action,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  icon?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card className="border border-default-200 shadow-xs">
      <CardBody className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
              {icon && (
                <Icon
                  icon={icon}
                  className="text-primary"
                  width={18}
                  aria-hidden="true"
                />
              )}
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-default-500 sm:text-sm">
                {subtitle}
              </p>
            )}
          </div>
          {action}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}

/** Tarjeta plegada para los detalles avanzados: cerrada muestra un resumen de lo configurado. */
export function FoldedCard({
  title,
  summary,
  icon,
  children,
}: {
  title: string;
  summary?: ReactNode;
  icon?: string;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-2xl border border-default-200 bg-content1 shadow-xs">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-base font-bold text-foreground">
            {icon && (
              <Icon
                icon={icon}
                className="shrink-0 text-primary"
                width={18}
                aria-hidden="true"
              />
            )}
            {title}
          </span>
          {summary && (
            <span className="mt-0.5 block text-xs text-default-500 sm:text-sm">
              {summary}
            </span>
          )}
        </span>
        <Icon
          icon="lucide:chevron-down"
          width={18}
          className="shrink-0 text-default-500 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col gap-4 border-t border-default-200 p-5">
        {children}
      </div>
    </details>
  );
}

/** Error al cargar una parte de la pantalla: nunca se muestra vacía ni editable. */
export function LoadErrorCard({
  title,
  message,
  retrying = false,
  onRetry,
}: {
  title: string;
  message: string;
  retrying?: boolean;
  onRetry: () => void;
}) {
  return (
    <Card className="border border-danger-200 shadow-xs">
      <CardBody
        role="alert"
        className="flex flex-col items-center gap-3 px-5 py-10 text-center"
      >
        <Icon
          icon="lucide:cloud-off"
          width={28}
          className="text-danger"
          aria-hidden="true"
        />
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        <p className="max-w-md text-sm text-default-600">{message}</p>
        <Button
          color="primary"
          radius="full"
          className="min-h-11 font-semibold"
          isLoading={retrying}
          onPress={onRetry}
        >
          Reintentar
        </Button>
      </CardBody>
    </Card>
  );
}

/** Barra de progreso simple (0 a 1). */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="mt-1.5 h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-default-200"
    >
      <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Aviso de error o información dentro de una tarjeta. */
export function InlineNotice({
  tone = "danger",
  children,
}: {
  tone?: "danger" | "warning" | "info";
  children: ReactNode;
}) {
  const classes = {
    danger: "border-danger-200 bg-danger-50 text-danger-700",
    warning: "border-warning-200 bg-warning-50 text-warning-700",
    info: "border-default-200 bg-default-50 text-default-600",
  }[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`rounded-xl border px-3 py-2 text-xs sm:text-sm ${classes}`}
    >
      {children}
    </div>
  );
}
