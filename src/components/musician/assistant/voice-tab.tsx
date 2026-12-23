"use client";

import { Button, Input, Textarea } from "@heroui/react";
import { Icon } from "@iconify/react";
import type { AssistantTone } from "@/lib/assistant";
import { SectionCard } from "./shared";
import {
  MAX_VOICE_EXAMPLES,
  MAX_VOICE_LENGTH,
  RECOMMENDED_VOICE_EXAMPLES,
  type TrainingDraft,
} from "./training-draft";

const TONES: {
  key: AssistantTone;
  name: string;
  description: string;
  sample: string;
}[] = [
  {
    key: "cercano",
    name: "Cercano",
    description: "Cálido, de tú a tú y con frases cortas.",
    sample:
      "¡Hola! Qué gusto saludarte. Cuéntame para qué fecha, hora y lugar es tu evento.",
  },
  {
    key: "formal",
    name: "Formal",
    description: "Trato de usted, sin exclamaciones.",
    sample:
      "Buenas tardes. Indíquenos fecha, hora, lugar y tipo de evento para enviarle la cotización.",
  },
  {
    key: "breve",
    name: "Breve",
    description: "Directo, una o dos líneas.",
    sample: "Hola. ¿Fecha, hora y lugar del evento?",
  },
];

export default function AssistantVoiceTab({
  draft,
  onChange,
}: {
  draft: TrainingDraft;
  onChange: (patch: Partial<TrainingDraft>) => void;
}) {
  const examples = draft.voice_examples;
  const typed = draft.new_voice_example.trim();
  const full = examples.length >= MAX_VOICE_EXAMPLES;

  const addExample = () => {
    if (!typed || full) return;
    onChange({ voice_examples: [...examples, typed], new_voice_example: "" });
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Tono"
        icon="material-symbols:chat"
        subtitle="Cómo suena tu asistente al redactar. El precio y las condiciones no cambian."
      >
        <div
          role="group"
          aria-label="Tono del asistente"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {TONES.map((t) => {
            const selected = draft.tone === t.key;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ tone: t.key })}
                className={`flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-3.5 text-left transition-colors ${
                  selected
                    ? "border-primary bg-primary/10"
                    : "border-default-200 bg-content1 hover:bg-default-100/60"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {t.name}
                  </span>
                  {selected && (
                    <Icon
                      icon="material-symbols:check-circle-outline"
                      className="text-primary"
                      width={18}
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="text-xs text-default-500">{t.description}</span>
                <span className="text-xs italic text-default-700">
                  «{t.sample}»
                </span>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="Saludo inicial"
        icon="lucide:hand"
        subtitle="Lo primero que lee un cliente nuevo."
      >
        <Textarea
          label="Tu saludo"
          minRows={2}
          variant="bordered"
          maxLength={500}
          placeholder="Ej. ¡Hola! Soy el asistente de… ¿Para qué fecha es tu evento?"
          value={draft.greeting_message}
          onValueChange={(greeting_message) => onChange({ greeting_message })}
        />
      </SectionCard>

      <SectionCard
        title="Así escribo yo"
        icon="material-symbols:edit-note-outline-rounded"
        subtitle={`Mensajes tuyos que el asistente imita, sin copiarlos. Con ${RECOMMENDED_VOICE_EXAMPLES} basta; puedes agregar hasta ${MAX_VOICE_EXAMPLES}.`}
      >
        <p className="text-xs font-semibold text-default-600">
          {examples.length} de {MAX_VOICE_EXAMPLES}
        </p>
        {examples.length > 0 && (
          <ul className="flex flex-col">
            {examples.map((example, i) => (
              <li
                key={`${i}-${example}`}
                className="flex items-center justify-between gap-3 border-t border-default-200 py-2 first:border-t-0"
              >
                <span className="min-w-0 break-words text-sm text-foreground">
                  «{example}»
                </span>
                <Button
                  variant="light"
                  color="danger"
                  className="min-h-11 shrink-0"
                  onPress={() =>
                    onChange({
                      voice_examples: examples.filter((_, j) => j !== i),
                    })
                  }
                  aria-label={`Quitar el ejemplo: ${example}`}
                >
                  Quitar
                </Button>
              </li>
            ))}
          </ul>
        )}
        {full ? (
          <p className="text-xs text-default-500">
            Llegaste al máximo de {MAX_VOICE_EXAMPLES} ejemplos. Quita alguno
            para agregar otro.
          </p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              aria-label="Nuevo mensaje de ejemplo"
              placeholder="Pega un mensaje que sueles enviar"
              variant="bordered"
              classNames={{ inputWrapper: "min-h-11" }}
              maxLength={MAX_VOICE_LENGTH}
              value={draft.new_voice_example}
              onValueChange={(new_voice_example) =>
                onChange({ new_voice_example })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addExample();
                }
              }}
            />
            <Button
              variant="flat"
              className="min-h-11 shrink-0"
              isDisabled={!typed}
              onPress={addExample}
              startContent={<Icon icon="material-symbols:add" width={18} />}
            >
              Agregar otro
            </Button>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Instrucciones con tus palabras"
        icon="lucide:notebook-pen"
        subtitle="Lo que siempre debe tener en cuenta. Los precios y descuentos se configuran en «Precios»."
      >
        <Textarea
          label="Tus instrucciones"
          placeholder="Ej. Menciona siempre que vamos con vestuario completo y equipo de sonido propio."
          minRows={4}
          maxLength={4000}
          variant="bordered"
          value={draft.custom_instructions}
          onValueChange={(custom_instructions) =>
            onChange({ custom_instructions })
          }
        />
      </SectionCard>
    </div>
  );
}
