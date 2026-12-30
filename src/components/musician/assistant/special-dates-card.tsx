"use client";

import { useState } from "react";
import { Button, Input, Select, SelectItem, Switch, Textarea } from "@heroui/react";
import { Icon } from "@iconify/react";
import type { AssistantSpecialDateAction, AssistantSurchargeKind } from "@/lib/assistant";
import { SectionCard } from "./shared";
import {
  HOLIDAYS,
  MAX_SPECIAL_DATES,
  newSpecialDate,
  specialDateRule,
  specialDateWhen,
  type SpecialDateDraft,
} from "./special-dates";
import type { TrainingDraft } from "./training-draft";

const ACTIONS: { key: AssistantSpecialDateAction; label: string }[] = [
  { key: "quote", label: "Atender y cotizar" },
  { key: "handoff", label: "Pasarme la conversación" },
  { key: "closed", label: "No atiendo: ofrecer otra fecha" },
];

const SURCHARGES: { key: AssistantSurchargeKind; label: string }[] = [
  { key: "general", label: "El recargo general" },
  { key: "none", label: "Sin recargo" },
  { key: "percent", label: "Un porcentaje (%)" },
  { key: "amount", label: "Un monto fijo (S/)" },
];

function DateEditor({
  item,
  onChange,
}: {
  item: SpecialDateDraft;
  onChange: (patch: Partial<SpecialDateDraft>) => void;
}) {
  const hasValue = item.surcharge_kind === "percent" || item.surcharge_kind === "amount";
  return (
    <div className="flex flex-col gap-3 border-t border-default-200 p-3.5">
      {!item.holiday && (
        <>
          <Input
            label="Nombre"
            size="sm"
            variant="bordered"
            maxLength={80}
            placeholder="Ej. Aniversario de mi ciudad"
            value={item.name}
            onValueChange={(name) => onChange({ name })}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <Input
              label="Desde"
              type="date"
              size="sm"
              variant="bordered"
              value={item.start_date ?? ""}
              onValueChange={(v) => onChange({ start_date: v || null })}
            />
            <Input
              label="Hasta (opcional)"
              type="date"
              size="sm"
              variant="bordered"
              min={item.start_date ?? undefined}
              value={item.end_date ?? ""}
              onValueChange={(v) => onChange({ end_date: v || null })}
            />
          </div>
          <Switch
            size="sm"
            isSelected={item.yearly}
            onValueChange={(yearly) => onChange({ yearly })}
            classNames={{ base: "min-h-11 max-w-full" }}
          >
            <span className="text-sm font-semibold">Se repite cada año</span>
          </Switch>
        </>
      )}
      <Select
        label="Qué hace tu asistente"
        size="sm"
        variant="bordered"
        disallowEmptySelection
        selectedKeys={[item.action]}
        onSelectionChange={(keys) =>
          onChange({ action: Array.from(keys)[0] as AssistantSpecialDateAction })
        }
      >
        {ACTIONS.map((a) => (
          <SelectItem key={a.key}>{a.label}</SelectItem>
        ))}
      </Select>
      {item.action === "quote" && (
        <div className={`grid gap-2.5 ${hasValue ? "grid-cols-[minmax(0,1fr)_7rem]" : ""}`}>
          <Select
            label="Recargo de ese día"
            size="sm"
            variant="bordered"
            disallowEmptySelection
            selectedKeys={[item.surcharge_kind]}
            onSelectionChange={(keys) =>
              onChange({ surcharge_kind: Array.from(keys)[0] as AssistantSurchargeKind })
            }
          >
            {SURCHARGES.map((s) => (
              <SelectItem key={s.key}>{s.label}</SelectItem>
            ))}
          </Select>
          {hasValue && (
            <Input
              label={item.surcharge_kind === "percent" ? "%" : "S/"}
              aria-label={
                item.surcharge_kind === "percent" ? "Recargo en porcentaje" : "Recargo en soles"
              }
              type="number"
              inputMode="decimal"
              min={1}
              size="sm"
              variant="bordered"
              value={item.surcharge_value}
              onValueChange={(surcharge_value) => onChange({ surcharge_value })}
            />
          )}
        </div>
      )}
      <Textarea
        label="Qué debe saber (opcional)"
        size="sm"
        variant="bordered"
        minRows={2}
        maxLength={300}
        placeholder="Ej. Solo hacemos serenatas de 30 minutos, desde las 6 a. m."
        value={item.note}
        onValueChange={(note) => onChange({ note })}
      />
    </div>
  );
}

export default function SpecialDatesCard({
  draft,
  onChange,
}: {
  draft: TrainingDraft;
  onChange: (patch: Partial<TrainingDraft>) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const items = draft.special_dates;
  const percent = Number(draft.special_date_surcharge_percent) || 0;
  const known = HOLIDAYS.filter((h) => !items.some((i) => i.holiday === h.key));
  const full = items.length >= MAX_SPECIAL_DATES;

  const add = (item: SpecialDateDraft) => {
    onChange({ special_dates: [...items, item] });
    setOpenId(item.id);
  };

  return (
    <SectionCard
      title="Fechas especiales"
      icon="lucide:calendar-heart"
      subtitle="Define qué días cobras distinto, cuáles atiendes tú y cuáles no trabajas. Tu asistente lo tiene en cuenta al responder."
    >
      <Input
        label="Recargo general (%)"
        type="number"
        inputMode="decimal"
        min={0}
        max={200}
        size="sm"
        variant="bordered"
        className="sm:max-w-60"
        description="Se aplica a las fechas que no ajustes."
        value={draft.special_date_surcharge_percent}
        onValueChange={(special_date_surcharge_percent) =>
          onChange({ special_date_surcharge_percent })
        }
      />

      {items.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Fechas que definiste">
          {items.map((item) => {
            const open = openId === item.id;
            return (
              <li key={item.id} className="rounded-xl border border-default-200 bg-default-50/50">
                <div className="flex items-center gap-1 pr-1">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : item.id)}
                    className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-foreground">
                        {item.name.trim() || "Nueva fecha"}
                      </span>
                      <span className="block text-xs text-default-600">
                        {specialDateWhen(item)} · {specialDateRule(item, percent)}
                      </span>
                    </span>
                    <Icon
                      icon="lucide:chevron-down"
                      width={18}
                      aria-hidden="true"
                      className={`shrink-0 text-default-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                    />
                  </button>
                  <Button
                    isIconOnly
                    color="danger"
                    variant="light"
                    className="size-11 min-w-11"
                    aria-label={`Quitar ${item.name.trim() || "nueva fecha"}`}
                    onPress={() =>
                      onChange({ special_dates: items.filter((i) => i.id !== item.id) })
                    }
                  >
                    <Icon icon="lucide:trash-2" width={17} />
                  </Button>
                </div>
                {open && (
                  <DateEditor
                    item={item}
                    onChange={(patch) =>
                      onChange({
                        special_dates: items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)),
                      })
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Button
        variant="flat"
        color="primary"
        className="min-h-12 self-start font-semibold"
        isDisabled={full}
        startContent={<Icon icon="lucide:plus" width={16} />}
        onPress={() => add(newSpecialDate())}
      >
        Agregar una fecha
      </Button>

      {known.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-foreground">Fechas que ya conoce</h3>
          <p className="text-xs text-default-600">
            Hoy usan{" "}
            {percent > 0 ? `el recargo general de ${percent} %` : "tu precio normal"}. Toca una para
            ajustarla.
          </p>
          <div className="flex flex-wrap gap-2">
            {known.map((h) => (
              <Button
                key={h.key}
                size="sm"
                variant="bordered"
                className="min-h-11"
                isDisabled={full}
                aria-label={`Ajustar ${h.name}, ${h.when}`}
                onPress={() => add(newSpecialDate({ holiday: h.key, name: h.name }))}
              >
                {h.name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
