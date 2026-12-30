"use client";

import { useState } from "react";
import { Button, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import type {
  AssistantEscalationRules,
  MusicianWhatsAppChannelOut,
  MusicianWhatsAppChannelUpdate,
} from "@/lib/assistant";
import { SettingSwitch } from "./pricing-section";
import ReplyPathCard from "./reply-path-card";
import { SectionCard, type AssistantTabKey } from "./shared";
import { MAX_GUESTS, MIN_GUESTS, type TrainingDraft } from "./training-draft";

type ProtectionKey = "is_active" | "auto_pause_on_human_reply";

const PROTECTIONS: { key: ProtectionKey; title: string; hint: string }[] = [
  {
    key: "is_active",
    title: "Responder automáticamente en WhatsApp",
    hint: "Puedes apagarlo un rato cuando quieras.",
  },
  {
    key: "auto_pause_on_human_reply",
    title: "Pausar cuando envío un mensaje desde mi celular",
    hint: "Si escribes en un chat, la IA calla ahí y vuelve sola a los 10 minutos.",
  },
];

export default function AssistantFlowTab({
  draft,
  onChange,
  channel,
  contactPhone,
  onChannelChange,
  onGoTo,
}: {
  draft: TrainingDraft;
  onChange: (patch: Partial<TrainingDraft>) => void;
  channel: MusicianWhatsAppChannelOut | null;
  contactPhone?: string | null;
  /** Ajustes del canal de WhatsApp: son los mismos de la pestaña WhatsApp y se aplican al instante. */
  onChannelChange: (patch: MusicianWhatsAppChannelUpdate) => Promise<void>;
  onGoTo: (tab: AssistantTabKey) => void;
}) {
  const [busyKey, setBusyKey] = useState<ProtectionKey | null>(null);
  const rules = draft.escalation_rules;
  const setRules = (patch: Partial<AssistantEscalationRules>) =>
    onChange({ escalation_rules: { ...rules, ...patch } });

  const guests = Number(draft.big_event_guests);
  const guestsValid =
    /^\d+$/.test(draft.big_event_guests.trim()) &&
    guests >= MIN_GUESTS &&
    guests <= MAX_GUESTS;

  const toggleProtection = async (key: ProtectionKey, value: boolean) => {
    setBusyKey(key);
    try {
      await onChannelChange({ [key]: value });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ReplyPathCard
        path={draft.reply_path}
        contactPhone={contactPhone}
        onChange={(reply_path) => onChange({ reply_path })}
      />

      <SectionCard
        title="Cuándo te pasa la conversación"
        icon="lucide:bell-ring"
        subtitle="En estos casos tu asistente avisa al cliente que tú responderás, te notifica y no escribe más en ese chat hasta que lo reactives."
      >
        <SettingSwitch
          title="Evento fuera de tus zonas de cobertura"
          hint="Siempre te avisa; no se puede desactivar."
          selected
          disabled
        />
        <div className="flex flex-col gap-2">
          <SettingSwitch
            title="Evento grande"
            hint="Si piden para más invitados que este número, te lo pasa a ti."
            selected={rules.big_event_on}
            onChange={(big_event_on) => setRules({ big_event_on })}
          />
          <div className="flex items-start gap-2 pl-[52px]">
            <Input
              type="number"
              inputMode="numeric"
              variant="bordered"
              className="max-w-[140px]"
              classNames={{ inputWrapper: "min-h-11" }}
              aria-label="Número de invitados que activa el aviso"
              min={MIN_GUESTS}
              max={MAX_GUESTS}
              isDisabled={!rules.big_event_on}
              value={draft.big_event_guests}
              onValueChange={(big_event_guests) =>
                onChange({ big_event_guests })
              }
              isInvalid={rules.big_event_on && !guestsValid}
              errorMessage={`Entre ${MIN_GUESTS} y ${MAX_GUESTS}`}
            />
            <span className="pt-3 text-xs text-default-500">invitados</span>
          </div>
        </div>
        <SettingSwitch
          title="Fecha especial"
          hint="Las que no ajustaste, como Navidad, pasan a ti antes de cotizar. Las demás siguen lo que definiste en «Precios»."
          selected={rules.special_date_on}
          onChange={(special_date_on) => setRules({ special_date_on })}
        />
        <SettingSwitch
          title="Si piden algo que no sé"
          hint="Te lo deja en «Pendientes» para que lo respondas una sola vez."
          selected={rules.unknown_question_on}
          onChange={(unknown_question_on) => setRules({ unknown_question_on })}
        />
      </SectionCard>

      <SectionCard
        title="A quién atiende"
        icon="lucide:shield-check"
        subtitle="Responde a todos los que te escriben, menos a las personas que bloquees. Estos ajustes se aplican al instante."
        action={
          <Button
            variant="flat"
            className="min-h-11"
            onPress={() => onGoTo("whatsapp")}
            startContent={<Icon icon="lucide:shield-ban" width={16} />}
          >
            Personas bloqueadas
            {channel?.ignored_phones?.length
              ? ` (${channel.ignored_phones.length})`
              : ""}
          </Button>
        }
      >
        {channel ? (
          PROTECTIONS.map((p) => (
            <SettingSwitch
              key={p.key}
              title={p.title}
              hint={p.hint}
              selected={channel[p.key]}
              disabled={busyKey !== null}
              onChange={(value) => void toggleProtection(p.key, value)}
            />
          ))
        ) : (
          <p className="text-sm text-default-500">
            No se pudieron cargar los ajustes de WhatsApp. Ábrelos en la pestaña
            WhatsApp para reintentar.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
