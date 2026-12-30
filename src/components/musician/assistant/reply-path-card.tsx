"use client";

import type { ReactNode } from "react";
import { Button, Input, Select, SelectItem, Textarea } from "@heroui/react";
import { Icon } from "@iconify/react";
import type {
  AssistantPathAction,
  AssistantPathCase,
  AssistantPathStep,
  AssistantPathStepKey,
  AssistantReplyPath,
} from "@/lib/assistant";
import {
  CASE_OPTIONS,
  MAX_CASES,
  PATH_PRESETS,
  PATH_STEPS,
  bookingFollowsPrice,
  currentPreset,
  normalizeUrl,
  sampleReply,
  usesPhone,
} from "./path-options";
import { FoldedCard, SectionCard } from "./shared";

/** Qué hace el asistente en un momento: opción, lo que haga falta escribir y cómo lo verá el cliente. */
function ActionFields({
  label,
  step,
  options,
  path,
  onChange,
}: {
  label: string;
  step: AssistantPathStep;
  options: { action: AssistantPathAction; label: string }[];
  path: AssistantReplyPath;
  onChange: (patch: Partial<AssistantPathStep>) => void;
}) {
  const sample = sampleReply(step, path);
  return (
    <div className="flex flex-col gap-2.5">
      <Select
        aria-label={label}
        variant="bordered"
        classNames={{ trigger: "min-h-11" }}
        disallowEmptySelection
        selectedKeys={[step.action]}
        onSelectionChange={(keys) =>
          onChange({ action: Array.from(keys)[0] as AssistantPathAction })
        }
      >
        {options.map((o) => (
          <SelectItem key={o.action}>{o.label}</SelectItem>
        ))}
      </Select>
      {step.action === "link" && (
        <Input
          label="Tu enlace"
          type="url"
          inputMode="url"
          size="sm"
          variant="bordered"
          maxLength={500}
          placeholder="https://tuweb.pe/precios"
          value={step.url ?? ""}
          onValueChange={(url) => onChange({ url })}
          onBlur={() => step.url && onChange({ url: normalizeUrl(step.url) })}
        />
      )}
      {step.action !== "auto" && (
        <Textarea
          label={step.action === "message" ? "Tu mensaje" : "Tu mensaje (opcional)"}
          size="sm"
          variant="bordered"
          minRows={1}
          maxLength={500}
          value={step.message ?? ""}
          onValueChange={(message) => onChange({ message })}
        />
      )}
      {sample && (
        <div className="rounded-xl bg-default-100 px-3 py-2">
          <p className="text-xs font-semibold text-default-600">Tu cliente recibirá:</p>
          <p className="whitespace-pre-line break-words text-sm text-foreground">{sample}</p>
        </div>
      )}
    </div>
  );
}

function PathStep({
  index,
  title,
  last,
  children,
}: {
  index: number;
  title: string;
  last: boolean;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[30px_minmax(0,1fr)] gap-3">
      <div className="flex flex-col items-center" aria-hidden="true">
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
          {index}
        </span>
        {!last && <span className="min-h-3 w-0.5 flex-1 bg-default-200" />}
      </div>
      <div className="min-w-0 pb-5">
        <h3 className="mb-2 pt-1 text-sm font-bold text-foreground">{title}</h3>
        {children}
      </div>
    </li>
  );
}

export default function ReplyPathCard({
  path,
  contactPhone,
  onChange,
}: {
  path: AssistantReplyPath;
  /** Teléfono de su cuenta: se propone al elegir «que me llamen», a la vista y editable. */
  contactPhone?: string | null;
  onChange: (path: AssistantReplyPath) => void;
}) {
  const preset = currentPreset(path);
  const bookingByMusician = bookingFollowsPrice(path);

  const commit = (next: AssistantReplyPath) =>
    onChange(usesPhone(next) && !next.phone && contactPhone ? { ...next, phone: contactPhone } : next);
  const setStep = (key: AssistantPathStepKey, patch: Partial<AssistantPathStep>) =>
    commit({ ...path, steps: { ...path.steps, [key]: { ...path.steps[key], ...patch } } });
  const setCase = (id: string, patch: Partial<AssistantPathCase>) =>
    commit({ ...path, cases: path.cases.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  return (
    <>
      <SectionCard
        title="El camino de tus clientes"
        icon="lucide:route"
        subtitle="Elige cómo quieres trabajar. Después puedes cambiar cualquier paso."
      >
        <div role="group" aria-label="Forma de trabajar" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PATH_PRESETS.map((p) => {
            const selected = preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  commit({ ...path, steps: { ...p.steps, start: path.steps.start } })
                }
                className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${
                  selected
                    ? "border-primary-text bg-primary/10"
                    : "border-default-200 hover:bg-default-100/60"
                }`}
              >
                <Icon icon={p.icon} width={20} className="shrink-0 text-primary-text" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-foreground">{p.title}</span>
                  <span className="block text-xs text-default-600">{p.hint}</span>
                </span>
                {selected && (
                  <Icon icon="lucide:check" width={18} className="shrink-0 text-primary-text" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        {!preset && (
          <p className="text-sm text-default-700">
            <strong>Camino personalizado:</strong> usas tu propia combinación de pasos.
          </p>
        )}

        {usesPhone(path) && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-default-200 bg-default-50/50 p-3.5">
            <h3 className="text-sm font-bold text-foreground">Cuándo te pueden llamar</h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem]">
              <Input
                label="Tu teléfono"
                type="tel"
                inputMode="tel"
                size="sm"
                variant="bordered"
                className="col-span-2 sm:col-span-1"
                maxLength={20}
                value={path.phone ?? ""}
                onValueChange={(phone) => onChange({ ...path, phone })}
              />
              <Input
                label="Desde"
                type="time"
                size="sm"
                variant="bordered"
                value={path.call_from}
                onValueChange={(call_from) => onChange({ ...path, call_from })}
              />
              <Input
                label="Hasta"
                type="time"
                size="sm"
                variant="bordered"
                value={path.call_to}
                onValueChange={(call_to) => onChange({ ...path, call_to })}
              />
            </div>
            <p className="text-xs text-default-600">
              Tus clientes verán este número. Fuera de ese horario, tu asistente les pregunta cuándo
              llamarlos y te avisa.
            </p>
          </div>
        )}

        <ol>
          {PATH_STEPS.map((s, i) => (
            <PathStep key={s.key} index={i + 1} title={s.title} last={i === PATH_STEPS.length - 1}>
              <ActionFields
                label={s.title}
                step={path.steps[s.key]}
                options={s.options}
                path={path}
                onChange={(patch) => setStep(s.key, patch)}
              />
              {s.key === "booking" && bookingByMusician && (
                <p className="mt-2 text-xs text-warning-text">
                  Como el precio lo das tú, aquí te pasará la conversación en vez de enviar el enlace
                  de pago.
                </p>
              )}
            </PathStep>
          ))}
        </ol>
      </SectionCard>

      <FoldedCard
        title="Tus propios casos"
        icon="lucide:split"
        summary={
          path.cases.length > 0
            ? `${path.cases.length} ${path.cases.length === 1 ? "caso definido" : "casos definidos"}`
            : "Ej. si es una empresa, que te pase la conversación"
        }
      >
        <ul className="flex flex-col gap-3">
          {path.cases.map((c, i) => (
            <li key={c.id} className="flex flex-col gap-2.5 rounded-xl border border-default-200 bg-default-50/50 p-3.5">
              <div className="flex items-start gap-2">
                <Input
                  label="Cuándo se aplica"
                  size="sm"
                  variant="bordered"
                  maxLength={200}
                  placeholder="Ej. El cliente es una empresa"
                  value={c.when}
                  onValueChange={(when) => setCase(c.id, { when })}
                />
                <Button
                  isIconOnly
                  color="danger"
                  variant="light"
                  className="size-11 min-w-11"
                  aria-label={`Quitar caso ${i + 1}`}
                  onPress={() => onChange({ ...path, cases: path.cases.filter((x) => x.id !== c.id) })}
                >
                  <Icon icon="lucide:trash-2" width={17} />
                </Button>
              </div>
              <ActionFields
                label={`Qué hace en el caso ${i + 1}`}
                step={c}
                options={CASE_OPTIONS}
                path={path}
                onChange={(patch) => setCase(c.id, patch)}
              />
            </li>
          ))}
        </ul>
        <Button
          variant="flat"
          color="primary"
          className="min-h-12 self-start font-semibold"
          isDisabled={path.cases.length >= MAX_CASES}
          startContent={<Icon icon="lucide:plus" width={16} />}
          onPress={() =>
            onChange({
              ...path,
              cases: [
                ...path.cases,
                { id: `c-${Date.now().toString(36)}`, when: "", action: "handoff", message: null, url: null },
              ],
            })
          }
        >
          Agregar un caso
        </Button>
      </FoldedCard>
    </>
  );
}
