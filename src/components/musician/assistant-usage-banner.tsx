"use client";

import { useEffect, useState } from "react";
import { Button, Popover, PopoverContent, PopoverTrigger } from "@heroui/react";
import { Icon } from "@iconify/react";
import { getAssistantUsage, type AssistantUsage } from "@/lib/assistant";

function UsageMeter({
  label,
  used,
  limit,
  icon,
}: {
  label: string;
  used: number;
  limit: number;
  icon: string;
}) {
  const ratio = limit > 0 ? Math.min(1, used / limit) : 1;
  const pct = Math.round(ratio * 100);
  const barColor =
    used >= limit
      ? "bg-danger"
      : ratio >= 0.8
        ? "bg-warning"
        : "bg-primary";

  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-default-200/70 bg-content1/80 px-3 py-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-foreground truncate">
          <Icon icon={icon} width={14} className="shrink-0 text-default-500" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        <span className="font-bold tabular-nums text-default-700 shrink-0">
          {used}/{limit}
        </span>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-default-200/80"
        role="progressbar"
        aria-label={label}
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={limit}
      >
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** Aviso del cupo mensual de IA. `refreshKey` vuelve a pedir el uso cuando cambia (p. ej. tras un mensaje del simulador). */
export default function AssistantUsageBanner({
  refreshKey = 0,
  variant = "banner",
}: {
  refreshKey?: number;
  variant?: "banner" | "pill";
}) {
  const [usage, setUsage] = useState<AssistantUsage | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getAssistantUsage();
        if (!cancelled) setUsage(data);
      } catch {
        if (!cancelled) setUsage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!usage) return null;

  const simUsed = usage.sim_calls_used ?? 0;
  const simLimit = usage.sim_calls_limit ?? 60;
  const adminPaused = Boolean(usage.admin_paused);

  const aiOut = usage.ai_calls_used >= usage.ai_calls_limit;
  const audioOut = usage.audio_used >= usage.audio_limit;
  const simOut = simLimit > 0 && simUsed >= simLimit;
  const nearLimit =
    (usage.ai_calls_limit > 0 && usage.ai_calls_used / usage.ai_calls_limit >= 0.8) ||
    (simLimit > 0 && simUsed / simLimit >= 0.8);
  const tone =
    adminPaused || aiOut ? "danger" : nearLimit || audioOut || simOut ? "warning" : "neutral";
  const toneClass = {
    danger: "border-danger-200 bg-danger-50/90 text-danger-700",
    warning: "border-warning-200 bg-warning-50/90 text-warning-800",
    neutral: "border-default-200/80 bg-content1 text-default-600",
  }[tone];

  if (variant === "pill") {
    const tooltip = adminPaused
      ? `Asistente pausado por administración${usage.admin_pause_reason ? `: ${usage.admin_pause_reason}` : "."}`
      : aiOut
        ? "Llegaste al límite mensual de WhatsApp IA. El asistente sigue cotizando con tus tarifas. Se reinicia el día 1."
        : audioOut
          ? "Llegaste al límite mensual de audios. Tus clientes deberán escribir. Se reinicia el día 1."
          : `Consumo este mes — WhatsApp: ${usage.ai_calls_used}/${usage.ai_calls_limit} · Audios: ${usage.audio_used}/${usage.audio_limit} · Simulador: ${simUsed}/${simLimit}. Se reinicia el día 1.`;

    return (
      <Popover placement="bottom" showArrow>
        <PopoverTrigger>
          <Button
            variant="bordered"
            radius="full"
            className={`min-h-11 gap-1.5 border px-3 text-xs font-semibold shadow-xs tabular-nums ${toneClass}`}
          >
        <Icon
          icon={adminPaused ? "lucide:shield-alert" : "material-symbols:smart-toy-outline"}
          width={15}
          aria-hidden="true"
        />
        {adminPaused ? (
          <span>IA pausada por admin</span>
        ) : (
          <>
            <span>
              {usage.ai_calls_used}/{usage.ai_calls_limit} respuestas
            </span>
            <span aria-hidden="true" className="hidden opacity-45 sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">
              {usage.audio_used}/{usage.audio_limit} audios
            </span>
            <span aria-hidden="true" className="hidden sm:inline opacity-45">
              ·
            </span>
            <span className="hidden sm:inline">
              {simUsed}/{simLimit} pruebas
            </span>
          </>
        )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="max-w-xs p-3 text-sm">{tooltip}</PopoverContent>
      </Popover>
    );
  }

  return (
    <div
      role="status"
      className={`flex flex-col gap-3 rounded-2xl border px-4 py-3.5 text-sm ${toneClass}`}
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 font-bold text-foreground">
          <Icon
            icon={adminPaused ? "lucide:shield-alert" : "material-symbols:smart-toy-outline"}
            width={18}
            className="shrink-0"
            aria-hidden="true"
          />
          {adminPaused
            ? "Tu Asistente IA está pausado por administración"
            : "Tu consumo de IA este mes (se reinicia el día 1)"}
        </p>
        <span className="text-xs font-medium opacity-85">
          {adminPaused
            ? usage.admin_pause_reason || "Contacta a soporte si necesitas reactivarlo."
            : aiOut
              ? "Límite de WhatsApp alcanzado: sigue cotizando gratis con tus tarifas."
              : nearLimit
                ? "Te estás acercando al 80% de tu cupo mensual."
                : "El Simulador tiene cupo aparte para que pruebes sin gastar tu WhatsApp."}
        </span>
      </div>

      {!adminPaused && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <UsageMeter
            label="WhatsApp real"
            used={usage.ai_calls_used}
            limit={usage.ai_calls_limit}
            icon="mdi:whatsapp"
          />
          <UsageMeter
            label="Notas de voz"
            used={usage.audio_used}
            limit={usage.audio_limit}
            icon="lucide:mic"
          />
          <UsageMeter
            label="Pruebas simulador"
            used={simUsed}
            limit={simLimit}
            icon="lucide:flask-conical"
          />
        </div>
      )}
    </div>
  );
}
