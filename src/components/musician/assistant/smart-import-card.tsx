"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Chip, Input, Textarea } from "@heroui/react";
import { Icon } from "@iconify/react";
import { extractAssistantTraining } from "@/lib/assistant";
import { startVoiceDictation, type VoiceDictationSession } from "@/lib/voice-dictation";
import { InlineNotice, SectionCard, errorText } from "./shared";
import {
  MAX_ANSWER,
  MAX_QUESTION,
  type KnowledgeDraft,
  type NewEntryDraft,
} from "./training-draft";
import type { Training } from "./use-training";

const RUBRO_TEMPLATES: {
  key: string;
  label: string;
  icon: string;
  items: { question: string; answer: string }[];
}[] = [
  {
    key: "mariachi",
    label: "Mariachi",
    icon: "mdi:guitar-acoustic",
    items: [
      {
        question: "¿Cuántas canciones incluye una serenata?",
        answer: "La serenata estándar incluye entre 8 y 10 canciones completas (aprox. 35 a 45 minutos).",
      },
      {
        question: "¿Van con traje de charro y sombreros?",
        answer: "Sí, todos los integrantes asisten uniformados con traje de charro de gala y sombrero.",
      },
      {
        question: "¿Pueden entrar a un departamento o casa pequeña?",
        answer: "Sí, nos adaptamos a departamentos, casas, terrazas y locales sin problema.",
      },
      {
        question: "¿Aceptan canciones especiales o dedicatorias?",
        answer: "Sí, puedes pedirnos canciones especiales avisando con al menos 3 días de anticipación.",
      },
    ],
  },
  {
    key: "banda",
    label: "Banda / Orquesta",
    icon: "mdi:account-group-outline",
    items: [
      {
        question: "¿Llevan equipo de sonido e iluminación?",
        answer: "Sí, contamos con sonido propio para eventos medianos y opción de sonido profesional para salones grandes.",
      },
      {
        question: "¿Cuánto tiempo antes llegan a armar el equipo?",
        answer: "Llegamos entre 1 y 2 horas antes del inicio para montar y hacer prueba de sonido.",
      },
      {
        question: "¿Qué géneros musicales tocan durante el evento?",
        answer: "Tocamos repertorio variado bailable (salsa, cumbia, merengue, rock y pachanga) adaptado al público.",
      },
      {
        question: "¿Pueden presentarse en formato reducido?",
        answer: "Sí, podemos ajustar el número de integrantes según el tamaño del evento y el presupuesto.",
      },
    ],
  },
  {
    key: "dj",
    label: "DJ",
    icon: "mdi:disc",
    items: [
      {
        question: "¿Qué equipo lleva el DJ al evento?",
        answer: "Llevamos consola profesional, cabina, parlantes activos, micrófono inalámbrico e iluminación básica.",
      },
      {
        question: "¿Podemos enviar una lista de canciones favoritas?",
        answer: "Sí, nos puedes compartir una playlist de Spotify o lista de géneros antes del evento.",
      },
      {
        question: "¿El DJ también anima o hace hora loca?",
        answer: "Podemos incluir animación básica con micrófono y coordinar la música para la hora loca.",
      },
      {
        question: "¿Qué necesitan en el local para instalar?",
        answer: "Solo una mesa estable, un punto de corriente cercano y techo si es al aire libre.",
      },
    ],
  },
  {
    key: "solista",
    label: "Solista / Dúo",
    icon: "mdi:microphone-variant",
    items: [
      {
        question: "¿Qué tipo de eventos animan mejor?",
        answer: "Somos ideales para cenas, matrimonios civiles, cócteles, aniversarios, cumpleaños íntimos y restaurantes.",
      },
      {
        question: "¿Llevan su propio amplificador y micrófono?",
        answer: "Sí, llevamos equipo compacto propio listo para sonar nítido sin ocupar mucho espacio.",
      },
      {
        question: "¿Tocan con pistas o instrumentos en vivo?",
        answer: "Interpretamos en vivo y, si el cliente lo solicita, complementamos con pistas profesionales.",
      },
      {
        question: "¿Pueden aprender una canción especial para un momento clave?",
        answer: "Sí, preparamos hasta 2 canciones especiales avisando con una semana de anticipación.",
      },
    ],
  },
];

/** Suma propuestas sin repetir preguntas ni pisar lo que ya se revisó. */
function addProposals(
  list: NewEntryDraft[],
  items: { question: string; answer: string }[],
  prefix: string,
): NewEntryDraft[] {
  const known = new Set(list.map((e) => e.question.trim().toLowerCase()));
  const stamp = Date.now();
  return [
    ...list,
    ...items
      .filter((i) => !known.has(i.question.trim().toLowerCase()))
      .map((i, idx) => ({
        id: `${prefix}-${stamp}-${idx}`,
        question: i.question,
        answer: i.answer,
        source: "tu" as const,
        selected: true,
      })),
  ];
}

export default function SmartImportCard({
  profileId,
  disabled,
  draft,
  onChange,
  errors,
}: {
  profileId: string | null;
  disabled: boolean;
  draft: KnowledgeDraft;
  onChange: Training["setKnowledge"];
  errors: Record<string, string>;
}) {
  const [recording, setRecording] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dictationRef = useRef<VoiceDictationSession | null>(null);

  useEffect(() => () => dictationRef.current?.stop(), []);

  const setRawText = (rawText: string) => onChange((k) => ({ ...k, rawText }));
  const setEntry = (id: string, patch: Partial<NewEntryDraft>) =>
    onChange((k) => ({
      ...k,
      newEntries: k.newEntries.map((e) =>
        e.id === id ? { ...e, ...patch } : e,
      ),
    }));

  const toggleRecording = async () => {
    if (recording) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setRecording(false);
      return;
    }
    setError(null);
    try {
      dictationRef.current = await startVoiceDictation({
        initialText: draft.rawText,
        onTranscriptChange: setRawText,
        onComplete: (res) => {
          if (res.transcriptText.trim()) setRawText(res.transcriptText.trim());
          setRecording(false);
        },
      });
      setRecording(true);
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo iniciar el micrófono."));
      setRecording(false);
    }
  };

  const extract = async () => {
    const clean = draft.rawText.trim();
    setExtracting(true);
    setError(null);
    try {
      const res = await extractAssistantTraining(clean, profileId);
      if (res.knowledge_items.length === 0 && res.voice_examples.length === 0) {
        setError(
          "No encontramos datos claros en el texto. Agrega más detalles de tu show y prueba otra vez.",
        );
        return;
      }
      onChange((k) => ({
        ...k,
        // El texto ya se convirtió en propuestas; si se siguió escribiendo, se conserva.
        rawText: k.rawText.trim() === clean ? "" : k.rawText,
        newEntries: addProposals(k.newEntries, res.knowledge_items, "ia"),
        voices: [
          ...k.voices,
          ...res.voice_examples
            .filter((text) => !k.voices.some((v) => v.text === text))
            .map((text, idx) => ({
              id: `voz-${Date.now()}-${idx}`,
              text,
              selected: true,
            })),
        ],
      }));
    } catch (err: unknown) {
      setError(
        errorText(err, "No se pudo analizar el texto. Intenta nuevamente."),
      );
    } finally {
      setExtracting(false);
    }
  };

  const total =
    draft.newEntries.filter((e) => e.selected).length +
    draft.voices.filter((v) => v.selected).length;

  return (
    <SectionCard
      title="Enséñale rápido"
      icon="material-symbols:auto-awesome-outline"
      subtitle="Dicta cómo trabajas, pega el mensaje que sueles enviar por WhatsApp o parte de una plantilla. Tú revisas todo antes de guardar."
    >
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label="Dicta o pega información de tu servicio"
          placeholder="Ej. Tocamos 1 hora con 4 músicos y sonido propio. Aceptamos canciones especiales avisando 3 días antes..."
          minRows={3}
          maxLength={4000}
          variant="bordered"
          value={draft.rawText}
          onValueChange={setRawText}
          isDisabled={disabled || extracting}
        />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button
            variant={recording ? "solid" : "bordered"}
            color={recording ? "danger" : "default"}
            className="min-h-11"
            isDisabled={disabled || extracting}
            startContent={
              <Icon
                icon={recording ? "material-symbols:stop-circle-outline" : "material-symbols:mic-outline"}
                width={18}
                aria-hidden="true"
              />
            }
            onPress={() => void toggleRecording()}
          >
            {recording ? "Detener" : "Dictar"}
          </Button>
          <Button
            color="primary"
            variant="flat"
            className="min-h-11 font-semibold"
            isLoading={extracting}
            isDisabled={disabled || recording || draft.rawText.trim().length < 15}
            onPress={() => void extract()}
          >
            Organizar con IA
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-default-600">
            O parte de una plantilla y corrígela
          </p>
          <div className="flex flex-wrap gap-2">
            {RUBRO_TEMPLATES.map((pack) => (
              <Button
                key={pack.key}
                radius="full"
                variant="flat"
                className="min-h-11"
                isDisabled={disabled}
                startContent={<Icon icon={pack.icon} width={16} aria-hidden="true" />}
                onPress={() =>
                  onChange((k) => ({
                    ...k,
                    newEntries: addProposals(k.newEntries, pack.items, pack.key),
                  }))
                }
              >
                {pack.label}
              </Button>
            ))}
          </div>
        </div>

        {error && <InlineNotice>{error}</InlineNotice>}

        {(draft.newEntries.length > 0 || draft.voices.length > 0) && (
          <div className="mt-1 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-foreground">
                Revisa lo que aprenderá tu asistente
              </p>
              <Chip size="sm" color="primary" variant="flat">
                {total} por guardar
              </Chip>
            </div>
            <p className="text-xs text-default-600">
              Corrige lo que no sea tuyo y desmarca lo que no quieras. Se guarda
              con «Guardar y probar».
            </p>

            {draft.newEntries.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-xl border border-default-200 bg-content1 p-3"
              >
                <div className="flex items-start gap-2">
                  <Checkbox
                    className="min-h-11"
                    isSelected={item.selected}
                    onValueChange={(selected) => setEntry(item.id, { selected })}
                    aria-label={`Guardar: ${item.question}`}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Input
                      variant="bordered"
                      classNames={{ inputWrapper: "min-h-11" }}
                      aria-label="Pregunta propuesta"
                      maxLength={MAX_QUESTION}
                      value={item.question}
                      onValueChange={(question) =>
                        setEntry(item.id, { question })
                      }
                    />
                    <Textarea
                      minRows={1}
                      variant="bordered"
                      aria-label="Respuesta propuesta"
                      maxLength={MAX_ANSWER}
                      value={item.answer}
                      onValueChange={(answer) => setEntry(item.id, { answer })}
                    />
                  </div>
                </div>
                {errors[`new:${item.id}`] && (
                  <InlineNotice>{errors[`new:${item.id}`]}</InlineNotice>
                )}
              </div>
            ))}

            {draft.voices.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-default-600">
                  Mensajes con tu estilo (se suman a «Cómo habla»)
                </p>
                {draft.voices.map((v) => (
                  <Checkbox
                    key={v.id}
                    className="min-h-11"
                    isSelected={v.selected}
                    onValueChange={(selected) =>
                      onChange((k) => ({
                        ...k,
                        voices: k.voices.map((x) =>
                          x.id === v.id ? { ...x, selected } : x,
                        ),
                      }))
                    }
                  >
                    <span className="text-sm">«{v.text}»</span>
                  </Checkbox>
                ))}
              </div>
            )}

            <div>
              <Button
                variant="light"
                className="min-h-11"
                onPress={() =>
                  onChange((k) => ({ ...k, newEntries: [], voices: [] }))
                }
              >
                Descartar estas propuestas
              </Button>
            </div>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
