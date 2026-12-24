"use client";

import { formatRate } from "@/lib/booking-labels";
import { formatClock } from "@/lib/event-duration";
import type { ReactNode } from "react";
import { Button, Input, Switch } from "@heroui/react";
import { Icon } from "@iconify/react";
import type {
  AssistantNegotiationRules,
  MusicianAssistantConfigOut,
} from "@/lib/assistant";
import { FoldedCard, SectionCard } from "./shared";
import {
  ChangesPreviewCard,
  QuotePreviewCard,
  pricingDiffersFromSaved,
} from "./training-previews";
import {
  MAX_PACKAGES,
  previewPayload,
  type PackageDraft,
  type TrainingDraft,
} from "./training-draft";

type NumericField =
  | "additional_hour_price"
  | "night_surcharge_amount"
  | "night_surcharge_start_hour"
  | "special_date_surcharge_percent"
  | "max_discount_amount"
  | "max_discount_percent";

const RULES: {
  key: Exclude<keyof AssistantNegotiationRules, "extra_offer_text">;
  title: string;
  hint: string;
}[] = [
  {
    key: "stepped_discount",
    title: "Negociar en 3 pasos",
    hint: "Primero defiende tu precio, luego ofrece la mitad del descuento y al final el máximo.",
  },
  {
    key: "offer_extra_before_discount",
    title: "Ofrecer un extra antes de bajar el precio",
    hint: "Propone un detalle sin costo en vez de descontar.",
  },
  {
    key: "require_same_day_booking",
    title: "Descuento solo si reserva hoy",
    hint: "Ayuda a cerrar la reserva el mismo día.",
  },
  {
    key: "weekday_only_discount",
    title: "Descuento solo de lunes a jueves",
    hint: "Viernes, sábados y domingos mantiene tu precio completo.",
  },
];

/** Interruptor con título y explicación, del alto mínimo para el dedo. */
export function SettingSwitch({
  title,
  hint,
  selected,
  disabled = false,
  onChange,
}: {
  title: string;
  hint: ReactNode;
  selected: boolean;
  disabled?: boolean;
  onChange?: (value: boolean) => void;
}) {
  return (
    <Switch
      size="sm"
      isSelected={selected}
      isDisabled={disabled}
      onValueChange={onChange}
      classNames={{ base: "min-h-11 max-w-full", label: "min-w-0" }}
    >
      <span className="flex flex-col">
        <span className="text-sm font-semibold text-foreground">{title}</span>
        <span className="text-xs text-default-500">{hint}</span>
      </span>
    </Switch>
  );
}

export default function PricingSection({
  draft,
  config,
  onChange,
}: {
  draft: TrainingDraft;
  config: MusicianAssistantConfigOut;
  onChange: (patch: Partial<TrainingDraft>) => void;
}) {
  const setPackage = (index: number, patch: Partial<PackageDraft>) =>
    onChange({
      packages: draft.packages.map((p, i) =>
        i === index ? { ...p, ...patch } : p,
      ),
    });

  const numberInput = (
    field: NumericField,
    label: string,
    extra: { max?: number; placeholder?: string; description?: string } = {},
  ) => (
    <Input
      label={label}
      type="number"
      inputMode="decimal"
      min={0}
      max={extra.max}
      size="sm"
      variant="bordered"
      placeholder={extra.placeholder}
      description={extra.description}
      value={draft[field]}
      onValueChange={(value) => onChange({ [field]: value })}
    />
  );

  const payload = previewPayload(draft, config.enabled);
  const night = Number(draft.night_surcharge_amount) || 0;
  const special = Number(draft.special_date_surcharge_percent) || 0;
  const discount =
    (Number(draft.max_discount_amount) || 0) > 0 ||
    (Number(draft.max_discount_percent) || 0) > 0;
  const rules = draft.negotiation_rules;

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Tus paquetes"
        icon="lucide:users"
        subtitle="Cuánto cobras según los músicos y las horas de show. El precio siempre lo calcula el sistema con estos datos."
      >
        <ul className="flex flex-col gap-3">
          {draft.packages.map((pkg, index) => (
            <li
              key={pkg.id}
              className="flex flex-col gap-3 rounded-xl border border-default-200 bg-default-50/50 p-3.5"
            >
              <div className="flex items-center gap-2">
                <Input
                  label="Nombre del paquete"
                  size="sm"
                  variant="bordered"
                  maxLength={120}
                  value={pkg.name}
                  onValueChange={(name) => setPackage(index, { name })}
                />
                <Button
                  isIconOnly
                  color="danger"
                  variant="light"
                  className="size-11 min-w-11"
                  aria-label={`Eliminar paquete ${pkg.name || index + 1}`}
                  isDisabled={draft.packages.length <= 1}
                  onPress={() =>
                    onChange({
                      packages: draft.packages.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Icon icon="lucide:trash-2" width={17} />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <Input
                  label="Músicos"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={60}
                  size="sm"
                  variant="bordered"
                  value={pkg.members_count}
                  onValueChange={(members_count) =>
                    setPackage(index, { members_count })
                  }
                />
                <Input
                  label="Horas"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min={0.5}
                  max={24}
                  size="sm"
                  variant="bordered"
                  value={pkg.duration_hours}
                  onValueChange={(duration_hours) =>
                    setPackage(index, { duration_hours })
                  }
                />
                <Input
                  label="Precio"
                  aria-label="Precio en soles"
                  startContent={<span className="text-sm text-default-600">S/</span>}
                  type="number"
                  inputMode="decimal"
                  min={10}
                  size="sm"
                  variant="bordered"
                  value={pkg.price}
                  onValueChange={(price) => setPackage(index, { price })}
                />
              </div>
              <Input
                label="Qué incluye (opcional)"
                size="sm"
                variant="bordered"
                maxLength={300}
                value={pkg.description}
                onValueChange={(description) =>
                  setPackage(index, { description })
                }
              />
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
          <Button
            variant="flat"
            color="primary"
            className="min-h-12 font-semibold"
            isDisabled={draft.packages.length >= MAX_PACKAGES}
            startContent={<Icon icon="lucide:plus" width={16} />}
            onPress={() =>
              onChange({
                packages: [
                  ...draft.packages,
                  {
                    id: `pkg-${Date.now()}`,
                    name: "",
                    members_count: "",
                    duration_hours: "1",
                    price: "",
                    description: "",
                  },
                ],
              })
            }
          >
            Agregar paquete
          </Button>
          {numberInput("additional_hour_price", "Hora adicional (S/)", {
            placeholder: "Ej. 250",
          })}
        </div>
      </SectionCard>

      <FoldedCard
        title="Horario nocturno y fechas especiales"
        icon="lucide:calendar-clock"
        summary={
          night || special
            ? [
                night
                  ? `${formatRate(night)} desde las ${formatClock(`${draft.night_surcharge_start_hour || "23"}:00`)}`
                  : null,
                special ? `${special} % en fechas especiales` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "Sin recargos por hora ni por fecha"
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {numberInput("night_surcharge_amount", "Recargo nocturno (S/)")}
          {numberInput("night_surcharge_start_hour", "Desde qué hora (0 a 23)", {
            max: 23,
          })}
          {numberInput(
            "special_date_surcharge_percent",
            "Recargo por fecha especial (%)",
            { max: 200 },
          )}
        </div>
        <p className="text-xs text-default-500">
          Las fechas especiales son días como el Día de la Madre o Navidad.
        </p>
      </FoldedCard>

      <FoldedCard
        title="Descuentos y negociación"
        icon="lucide:handshake"
        summary={
          discount
            ? `Hasta ${[
                Number(draft.max_discount_amount)
                  ? formatRate(draft.max_discount_amount)
                  : null,
                Number(draft.max_discount_percent)
                  ? `${draft.max_discount_percent} %`
                  : null,
              ]
                .filter(Boolean)
                .join(" o ")} si el cliente pide rebaja`
            : "Tu asistente no ofrece descuentos"
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {numberInput("max_discount_amount", "Descuento máximo (S/)")}
          {numberInput("max_discount_percent", "Descuento máximo (%)", {
            max: 50,
          })}
        </div>
        <p className="text-xs text-default-500">
          Si llenas los dos, se usa el que dé el descuento mayor.
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {RULES.map((rule) => (
            <SettingSwitch
              key={rule.key}
              title={rule.title}
              hint={rule.hint}
              selected={rules[rule.key]}
              disabled={
                rule.key !== "stepped_discount" && !rules.stepped_discount
              }
              onChange={(value) =>
                onChange({ negotiation_rules: { ...rules, [rule.key]: value } })
              }
            />
          ))}
        </div>
        {!rules.stepped_discount && (
          <p className="text-xs text-default-500">
            Sin los 3 pasos, tu asistente da el descuento máximo a la primera y
            las demás reglas no se aplican.
          </p>
        )}
        {rules.stepped_discount && rules.offer_extra_before_discount && (
          <Input
            label="Qué extra ofrece"
            size="sm"
            variant="bordered"
            maxLength={200}
            placeholder="Ej. 1 canción especial sin costo adicional"
            value={rules.extra_offer_text}
            onValueChange={(extra_offer_text) =>
              onChange({ negotiation_rules: { ...rules, extra_offer_text } })
            }
          />
        )}
      </FoldedCard>

      <QuotePreviewCard payload={payload} profileId={config.profile_id} />
      {pricingDiffersFromSaved(payload, config) && (
        <ChangesPreviewCard payload={payload} profileId={config.profile_id} />
      )}
    </div>
  );
}
