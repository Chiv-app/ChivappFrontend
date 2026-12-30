"use client";

import { useState, type ReactNode } from "react";
import { Button, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import type {
  AssistantEscalationRules,
  MusicianWhatsAppChannelOut,
  MusicianWhatsAppChannelUpdate,
} from "@/lib/assistant";
import { SettingSwitch } from "./pricing-section";
import { FoldedCard, SectionCard, type AssistantTabKey } from "./shared";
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

function Step({
  index,
  title,
  description,
  last = false,
  highlight = false,
  children,
}: {
  index: number;
  title: string;
  description: string;
  last?: boolean;
  highlight?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[34px_minmax(0,1fr)] gap-3">
      <div className="flex flex-col items-center">
        <span
          aria-hidden="true"
          className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            highlight
              ? "border-2 border-warning bg-warning-50 text-warning-700"
              : "bg-primary text-primary-foreground"
          }`}
        >
          {index}
        </span>
        {!last && <span className="min-h-[14px] w-0.5 flex-1 bg-default-200" />}
      </div>
      <div className="min-w-0 pb-4">
        <div
          className={`rounded-xl border bg-content1 px-4 py-3 ${
            highlight ? "border-warning-200" : "border-default-200"
          }`}
        >
          <h3 className="text-sm font-bold text-foreground">
            <span className="sr-only">Paso {index}: </span>
            {title}
          </h3>
          <p className="text-xs text-default-500 sm:text-sm">{description}</p>
          {children && <div className="mt-3 flex flex-col gap-3">{children}</div>}
        </div>
      </div>
    </li>
  );
}

export default function AssistantFlowTab({
  draft,
  onChange,
  channel,
  onChannelChange,
  onGoTo,
}: {
  draft: TrainingDraft;
  onChange: (patch: Partial<TrainingDraft>) => void;
  channel: MusicianWhatsAppChannelOut | null;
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
          hint="Fechas como Navidad o el Día de la Madre pasan a ti antes de cotizar."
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

      <FoldedCard
        title="Así atiende paso a paso"
        icon="material-symbols:support-agent"
        summary="El recorrido de cada conversación, desde el primer mensaje hasta el enlace de pago."
      >
        <ol>
          <Step
            index={1}
            title="El cliente escribe primero"
            description="El asistente nunca abre una conversación ni usa plantillas: solo responde."
          />
          <Step
            index={2}
            title="Revisa si debe atender el chat"
            description="Omite a tus personas bloqueadas y los chats donde ya intervienes tú."
          />
          <Step
            index={3}
            title="Entiende el pedido"
            description="Saca fecha, hora, lugar, tipo de evento y datos del cliente de lo que escribe o dicta."
          />
          <Step
            index={4}
            title="Revisa tu agenda"
            description="Cruza tu agenda de Chivapp y Google Calendar. Si ese horario está ocupado, propone otro."
          />
          <Step
            index={5}
            title="Cotiza con tus reglas"
            description="El precio lo calcula el sistema con tus paquetes, zonas y recargos. La IA no lo inventa."
          >
            <div>
              <Button
                variant="flat"
                className="min-h-11"
                onPress={() => onGoTo("training")}
                endContent={
                  <Icon icon="material-symbols:arrow-forward" width={16} />
                }
              >
                Editar precios
              </Button>
            </div>
          </Step>
          <Step
            index={6}
            title="Crea tu enlace de pago"
            description="Cuando tiene los datos y el horario está libre, genera el enlace con todo precargado."
          />
          <Step
            index={7}
            title="Te avisa cuando hace falta"
            description="Se detiene en los casos que elegiste arriba y te pasa la conversación."
            last
            highlight
          />
        </ol>
      </FoldedCard>
    </div>
  );
}
