"use client";

import { useRef, useState } from "react";
import { Button, Checkbox, Chip, Input, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
  createAssistantKnowledge,
  extractAssistantTraining,
  saveAssistantConfigChange,
  type AssistantKnowledgeEntry,
  type MusicianAssistantConfigOut,
} from "@/lib/assistant";
import { startVoiceDictation, type VoiceDictationSession } from "@/lib/voice-dictation";
import { InlineNotice, SectionCard, errorText } from "./shared";

type DraftItem = {
  id: string;
  question: string;
  answer: string;
  selected: boolean;
};

type DraftVoice = {
  id: string;
  text: string;
  selected: boolean;
};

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

export default function SmartImportCard({
  profileId,
  config,
  disabled,
  onConfigSaved,
  onEntriesAdded,
}: {
  profileId: string | null;
  config?: MusicianAssistantConfigOut | null;
  disabled: boolean;
  onConfigSaved?: (config: MusicianAssistantConfigOut) => void;
  onEntriesAdded: (entries: AssistantKnowledgeEntry[]) => void;
}) {
  const [rawText, setRawText] = useState("");
  const [recording, setRecording] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [draftVoices, setDraftVoices] = useState<DraftVoice[]>([]);
  const [activeRubro, setActiveRubro] = useState<string | null>(null);
  const dictationRef = useRef<VoiceDictationSession | null>(null);

  const toggleRecording = async () => {
    if (recording) {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setRecording(false);
      return;
    }
    setError(null);
    try {
      const session = await startVoiceDictation({
        initialText: rawText,
        onTranscriptChange: (text) => setRawText(text),
        onComplete: (res) => {
          if (res.transcriptText.trim()) setRawText(res.transcriptText.trim());
          setRecording(false);
        },
      });
      dictationRef.current = session;
      setRecording(true);
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo iniciar el micrófono."));
      setRecording(false);
    }
  };

  const handleExtract = async () => {
    const clean = rawText.trim();
    if (clean.length < 15) {
      setError("Escribe o dicta al menos una frase completa (15 caracteres o más).");
      return;
    }
    setExtracting(true);
    setError(null);
    setActiveRubro(null);
    try {
      const res = await extractAssistantTraining(clean, profileId);
      setDraftItems(
        res.knowledge_items.map((item, idx) => ({
          id: `ext-${idx}-${Date.now()}`,
          question: item.question,
          answer: item.answer,
          selected: true,
        })),
      );
      setDraftVoices(
        res.voice_examples.map((text, idx) => ({
          id: `v-${idx}-${Date.now()}`,
          text,
          selected: true,
        })),
      );
      if (res.knowledge_items.length === 0 && res.voice_examples.length === 0) {
        setError("No encontramos datos claros para extraer. Prueba agregando más detalles de tu show.");
      }
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo analizar el texto. Intenta nuevamente."));
    } finally {
      setExtracting(false);
    }
  };

  const loadRubroTemplate = (key: string) => {
    const pack = RUBRO_TEMPLATES.find((r) => r.key === key);
    if (!pack) return;
    setActiveRubro(key);
    setError(null);
    setDraftVoices([]);
    setDraftItems(
      pack.items.map((item, idx) => ({
        id: `tpl-${key}-${idx}`,
        question: item.question,
        answer: item.answer,
        selected: true,
      })),
    );
  };

  const selectedItems = draftItems.filter((i) => i.selected && i.question.trim().length >= 3 && i.answer.trim().length >= 3);
  const selectedVoices = draftVoices.filter((v) => v.selected && v.text.trim().length >= 3);
  const totalSelected = selectedItems.length + selectedVoices.length;

  const saveSelected = async () => {
    if (totalSelected === 0 || savingAll) return;
    setSavingAll(true);
    setError(null);
    const created: AssistantKnowledgeEntry[] = [];
    let failedCount = 0;

    try {
      for (const item of selectedItems) {
        try {
          const saved = await createAssistantKnowledge(
            {
              question: item.question.trim(),
              answer: item.answer.trim(),
              source: "tu",
            },
            profileId,
          );
          created.push(saved);
        } catch {
          failedCount += 1;
        }
      }

      if (created.length > 0) {
        onEntriesAdded(created);
      }

      if (selectedVoices.length > 0 && config && onConfigSaved) {
        const merged = [
          ...(config.voice_examples ?? []),
          ...selectedVoices.map((v) => v.text.trim()),
        ].slice(0, 10);
        try {
          const updated = await saveAssistantConfigChange(
            config,
            { voice_examples: merged },
            profileId,
          );
          onConfigSaved(updated);
        } catch {
          // No bloquear si falló el guardado de voz
        }
      }

      setDraftItems([]);
      setDraftVoices([]);
      setRawText("");
      setActiveRubro(null);

      addToast({
        title: "Entrenamiento guardado",
        description:
          failedCount > 0
            ? `Se guardaron ${created.length} respuestas (${failedCount} se omitieron por ser temas de contrato).`
            : `Tu asistente aprendió ${created.length} respuestas nuevas${selectedVoices.length ? ` y ${selectedVoices.length} ejemplos de voz` : ""}.`,
        color: "success",
      });
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <SectionCard
      title="Entrenamiento inteligente (voz, WhatsApp o plantilla)"
      icon="material-symbols:auto-awesome-outline"
      subtitle="Dicta cómo trabajas, pega tu mensaje típico de WhatsApp o elige una plantilla de tu rubro. La IA organiza todo para que solo apruebes en 1 clic."
    >
      <div className="flex flex-col gap-3">
        {/* Plantillas por rubro */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-default-500">
            Plantillas por rubro:
          </span>
          {RUBRO_TEMPLATES.map((pack) => (
            <Button
              key={pack.key}
              size="sm"
              radius="full"
              variant={activeRubro === pack.key ? "solid" : "flat"}
              color={activeRubro === pack.key ? "primary" : "default"}
              isDisabled={disabled || savingAll}
              startContent={<Icon icon={pack.icon} width={15} aria-hidden="true" />}
              onPress={() => loadRubroTemplate(pack.key)}
            >
              {pack.label}
            </Button>
          ))}
        </div>

        {/* Texto o dictado por voz */}
        <Textarea
          aria-label="Dicta o pega información de tu servicio"
          placeholder="Ej. Hola, somos Mariachi América. La serenata incluye 8 canciones con 6 integrantes en traje de charro y sonido propio. Aceptamos canciones especiales avisando 3 días antes..."
          minRows={3}
          maxLength={4000}
          variant="bordered"
          value={rawText}
          onValueChange={setRawText}
          isDisabled={disabled || extracting || savingAll}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            radius="full"
            variant={recording ? "solid" : "bordered"}
            color={recording ? "danger" : "default"}
            isDisabled={disabled || extracting || savingAll}
            startContent={
              <Icon
                icon={recording ? "material-symbols:stop-circle-outline" : "material-symbols:mic-outline"}
                width={18}
                aria-hidden="true"
              />
            }
            onPress={() => void toggleRecording()}
          >
            {recording ? "Detener dictado" : "Dictar por voz"}
          </Button>
          <Button
            type="button"
            size="sm"
            radius="full"
            color="primary"
            isLoading={extracting}
            isDisabled={disabled || rawText.trim().length < 15 || savingAll}
            startContent={
              !extracting ? (
                <Icon icon="material-symbols:auto-awesome" width={16} aria-hidden="true" />
              ) : undefined
            }
            onPress={() => void handleExtract()}
          >
            Organizar con IA
          </Button>
        </div>

        {error && <InlineNotice>{error}</InlineNotice>}

        {/* Vista previa editable con checkboxes */}
        {(draftItems.length > 0 || draftVoices.length > 0) && (
          <div className="mt-1 flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/[0.04] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-foreground">
                Revisa y aprueba lo que aprenderá tu asistente
              </p>
              <Chip size="sm" color="primary" variant="flat">
                {totalSelected} seleccionados
              </Chip>
            </div>

            {draftItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 rounded-xl border border-default-200 bg-content1 p-3"
              >
                <div className="flex items-start gap-2">
                  <Checkbox
                    isSelected={item.selected}
                    onValueChange={(checked) =>
                      setDraftItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, selected: checked } : x)),
                      )
                    }
                    aria-label={item.question}
                  />
                  <div className="flex flex-1 flex-col gap-2">
                    <Input
                      size="sm"
                      variant="bordered"
                      aria-label="Pregunta propuesta"
                      value={item.question}
                      onValueChange={(val) =>
                        setDraftItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, question: val } : x)),
                        )
                      }
                    />
                    <Textarea
                      size="sm"
                      minRows={1}
                      variant="bordered"
                      aria-label="Respuesta propuesta"
                      value={item.answer}
                      onValueChange={(val) =>
                        setDraftItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, answer: val } : x)),
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            ))}

            {draftVoices.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-default-600">
                  Ejemplos de tu forma de saludar / escribir (se suman a «Cómo habla»)
                </p>
                {draftVoices.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-2 rounded-xl border border-default-200 bg-content1 px-3 py-2"
                  >
                    <Checkbox
                      isSelected={v.selected}
                      onValueChange={(checked) =>
                        setDraftVoices((prev) =>
                          prev.map((x) => (x.id === v.id ? { ...x, selected: checked } : x)),
                        )
                      }
                      aria-label={v.text}
                    />
                    <span className="text-xs text-foreground">«{v.text}»</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                color="primary"
                size="sm"
                radius="full"
                className="font-semibold"
                isLoading={savingAll}
                isDisabled={totalSelected === 0}
                onPress={() => void saveSelected()}
              >
                Guardar seleccionados ({totalSelected})
              </Button>
              <Button
                variant="light"
                size="sm"
                isDisabled={savingAll}
                onPress={() => {
                  setDraftItems([]);
                  setDraftVoices([]);
                  setActiveRubro(null);
                }}
              >
                Descartar
              </Button>
            </div>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
