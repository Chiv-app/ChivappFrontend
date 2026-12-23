"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Chip, Input, Spinner, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
  deleteAssistantKnowledge,
  type AssistantKnowledgeEntry,
} from "@/lib/assistant";
import SmartImportCard from "./smart-import-card";
import {
  DEFAULT_CANCELLATION_POLICY,
  fetchCancellationPolicy,
  getPartialRefundMaxDays,
  type CancellationPolicy,
} from "@/lib/cancellation-policy";
import { FoldedCard, InlineNotice, SectionCard, errorText } from "./shared";
import {
  MAX_ANSWER,
  MAX_KNOWLEDGE,
  MAX_QUESTION,
  MIN_TEXT,
  type KnowledgeDraft,
} from "./training-draft";
import type { Training } from "./use-training";

const SOURCE_LABELS: Record<string, string> = {
  tu: "Tú",
  conversacion: "Conversación",
  entrevista: "Entrevista",
};

const INTERVIEW: { question: string; placeholder: string }[] = [
  {
    question: "¿Pueden pedir canciones especiales?",
    placeholder: "Ej. Sí, hasta 3 canciones, avisando con 3 días.",
  },
  {
    question: "¿Tocan en matrimonios y eventos grandes?",
    placeholder: "Ej. Sí, hasta 100 personas con nuestro propio sonido.",
  },
  {
    question: "¿Qué NO haces o no ofreces?",
    placeholder: "Ej. No tocamos en discotecas ni en eventos políticos.",
  },
  {
    question: "¿Cuánto tiempo antes conviene reservar?",
    placeholder: "Ej. Con 2 semanas de anticipación.",
  },
];

const SOURCES: { title: string; hint: string }[] = [
  { title: "Tus reglas de precio", hint: "Paquetes, zonas, recargos y descuento." },
  { title: "Tu agenda", hint: "Chivapp y Google Calendar." },
  { title: "Tu perfil", hint: "Biografía, repertorio, qué incluye y video." },
  {
    title: "Tu contrata y la política de Chivapp",
    hint: "Pago, cancelación, llegada y equipo.",
  },
  {
    title: "Respuestas que le diste",
    hint: "Lo que escribes aquí, en las pruebas o en Pendientes.",
  },
];

type KnowledgeProps = {
  draft: KnowledgeDraft;
  onChange: Training["setKnowledge"];
  errors: Record<string, string>;
};

function SourcesCard() {
  return (
    <FoldedCard
      title="De dónde responde tu asistente"
      icon="material-symbols:info-outline"
      summary="Usa tus datos y los redacta con sus palabras. Si no sabe algo, no inventa: te lo pregunta."
    >
      <ol className="flex flex-col gap-3">
        {SOURCES.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary"
            >
              {i + 1}
            </span>
            <div>
              <p className="text-sm font-bold text-foreground">{s.title}</p>
              <p className="text-xs text-default-500">{s.hint}</p>
            </div>
          </li>
        ))}
      </ol>
    </FoldedCard>
  );
}

function ContractCard() {
  const [policy, setPolicy] = useState<CancellationPolicy>(
    DEFAULT_CANCELLATION_POLICY,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await fetchCancellationPolicy();
      if (!cancelled) setPolicy(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const facts = [
    "Pago: 100 % en un solo pago por Chivapp",
    `Cancelación: ${policy.full_refund_min_days} días o más, 100 %; de ${policy.partial_refund_min_days} a ${getPartialRefundMaxDays(policy)} días, ${policy.partial_refund_percent} %`,
    "Llegada y montaje: según tu contrata",
    "Equipo y logística: según tu contrata",
  ];

  return (
    <SectionCard
      title="De tu contrata"
      icon="material-symbols:contract-outline"
      subtitle="El asistente lee tu contrata y la política de Chivapp tal cual. Si cambias tu contrata, cambia lo que responde. No hay que copiarla aquí."
      action={
        <Button
          as={Link}
          href="/musician/profile"
          className="min-h-11"
          variant="flat"
          startContent={
            <Icon icon="material-symbols:edit-outline" width={16} />
          }
        >
          Editar mi contrata
        </Button>
      }
    >
      <ul className="flex flex-wrap gap-2">
        {facts.map((fact) => (
          <li key={fact}>
            <Chip size="sm" variant="flat" color="primary">
              {fact}
            </Chip>
          </li>
        ))}
      </ul>
      <p className="text-xs text-default-500">
        Solo lectura. Por eso no puedes enseñarle respuestas sobre pago,
        cancelación, anticipo, reembolso o llegada.
      </p>
    </SectionCard>
  );
}

function InterviewCard({
  entries,
  draft,
  onChange,
  errors,
}: KnowledgeProps & { entries: AssistantKnowledgeEntry[] }) {
  const index = draft.interviewIndex;
  const current = INTERVIEW[index];
  const setIndex = (interviewIndex: number) =>
    onChange((k) => ({ ...k, interviewIndex }));
  const answerOf = (question: string) =>
    draft.interview[question] ??
    entries.find((e) => e.question === question)?.answer ??
    "";
  const answered = INTERVIEW.filter(
    (q) => answerOf(q.question).trim().length >= MIN_TEXT,
  ).length;

  return (
    <SectionCard
      title="Entrevista guiada"
      icon="material-symbols:chat"
      subtitle="Cuatro preguntas que casi todos los clientes hacen. Responde las que quieras; puedes volver a cualquiera."
      action={
        <Chip size="sm" variant="flat" color="primary">
          {answered} de {INTERVIEW.length} respondidas
        </Chip>
      }
    >
      {current ? (
        <div className="flex flex-col gap-3">
          <p className="text-xs font-bold text-default-600">
            Pregunta {index + 1} de {INTERVIEW.length}
          </p>
          <h3 className="text-base font-bold text-foreground">
            {current.question}
          </h3>
          <Textarea
            aria-label={current.question}
            placeholder={current.placeholder}
            minRows={3}
            variant="bordered"
            maxLength={MAX_ANSWER}
            value={answerOf(current.question)}
            onValueChange={(text) =>
              onChange((k) => ({
                ...k,
                interview: { ...k.interview, [current.question]: text },
              }))
            }
          />
          {errors[`interview:${current.question}`] && (
            <InlineNotice>
              {errors[`interview:${current.question}`]}
            </InlineNotice>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {index > 0 && (
              <Button
                variant="light"
                className="min-h-11"
                onPress={() => setIndex(index - 1)}
              >
                Pregunta anterior
              </Button>
            )}
            <Button
              variant="flat"
              color="primary"
              className="min-h-11 font-semibold"
              onPress={() => setIndex(index + 1)}
            >
              {answerOf(current.question).trim()
                ? index + 1 < INTERVIEW.length
                  ? "Siguiente pregunta"
                  : "Terminar"
                : "Saltar"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-default-600">
            Terminaste la entrevista. Lo que respondiste se guarda con «Guardar
            y probar».
          </p>
          <Button
            variant="flat"
            className="min-h-11"
            onPress={() => setIndex(0)}
          >
            Revisar mis respuestas
          </Button>
        </div>
      )}
    </SectionCard>
  );
}

function EntryRow({
  entry,
  profileId,
  draft,
  onChange,
  errors,
  onRemoved,
}: KnowledgeProps & {
  entry: AssistantKnowledgeEntry;
  profileId: string | null;
  onRemoved: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = draft.edits[entry.id];
  const shownError = errors[`edit:${entry.id}`] ?? error;

  const setEdit = (next: { question: string; answer: string } | null) =>
    onChange((k) => {
      const edits = { ...k.edits };
      if (next) edits[entry.id] = next;
      else delete edits[entry.id];
      return { ...k, edits };
    });

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAssistantKnowledge(entry.id, profileId);
      onRemoved(entry.id);
      addToast({ title: "Respuesta quitada", color: "success" });
    } catch (err: unknown) {
      setError(errorText(err, "No se pudo quitar la respuesta."));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (edit) {
    return (
      <li className="flex flex-col gap-3 border-t border-default-200 py-4 first:border-t-0">
        <Input
          label="Pregunta del cliente"
          size="sm"
          variant="bordered"
          maxLength={MAX_QUESTION}
          value={edit.question}
          onValueChange={(question) => setEdit({ ...edit, question })}
        />
        <Textarea
          label="Tu respuesta"
          minRows={3}
          variant="bordered"
          maxLength={MAX_ANSWER}
          value={edit.answer}
          onValueChange={(answer) => setEdit({ ...edit, answer })}
        />
        {shownError && <InlineNotice>{shownError}</InlineNotice>}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="flat"
            className="min-h-11"
            onPress={() => setEdit(null)}
          >
            Descartar este cambio
          </Button>
          <span className="text-xs text-default-500">
            Se guarda con «Guardar y probar».
          </span>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 border-t border-default-200 py-4 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">{entry.question}</p>
          <p className="mt-1 whitespace-pre-line text-sm text-default-600">
            {entry.answer}
          </p>
        </div>
        <Chip size="sm" variant="flat">
          {SOURCE_LABELS[entry.source] ?? entry.source}
        </Chip>
      </div>
      {shownError && <InlineNotice>{shownError}</InlineNotice>}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-default-600">
            ¿Quitar esta respuesta? El asistente dejará de usarla.
          </span>
          <Button
            color="danger"
            className="min-h-11"
            isLoading={busy}
            onPress={() => void remove()}
          >
            Sí, quitar
          </Button>
          <Button
            variant="light"
            className="min-h-11"
            isDisabled={busy}
            onPress={() => setConfirming(false)}
          >
            No
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button
            variant="flat"
            className="min-h-11"
            aria-label={`Editar: ${entry.question}`}
            onPress={() =>
              setEdit({ question: entry.question, answer: entry.answer })
            }
            startContent={
              <Icon icon="material-symbols:edit-outline" width={16} />
            }
          >
            Editar
          </Button>
          <Button
            variant="light"
            color="danger"
            className="min-h-11"
            aria-label={`Quitar: ${entry.question}`}
            onPress={() => setConfirming(true)}
          >
            Quitar
          </Button>
        </div>
      )}
    </li>
  );
}

function AddEntryForm({
  draft,
  onChange,
  errors,
  disabled,
}: KnowledgeProps & { disabled: boolean }) {
  const { question, answer } = draft.form;
  const valid =
    question.trim().length >= MIN_TEXT && answer.trim().length >= MIN_TEXT;
  const setForm = (patch: Partial<KnowledgeDraft["form"]>) =>
    onChange((k) => ({ ...k, form: { ...k.form, ...patch } }));

  return (
    <div className="flex flex-col gap-3 border-t border-default-200 pt-4">
      <h3 className="text-sm font-bold text-foreground">Agregar una respuesta</h3>
      <Input
        label="Pregunta del cliente"
        placeholder="Ej. ¿Tocan en matrimonios civiles?"
        size="sm"
        variant="bordered"
        maxLength={MAX_QUESTION}
        isDisabled={disabled}
        value={question}
        onValueChange={(value) => setForm({ question: value })}
      />
      <Textarea
        label="Tu respuesta"
        placeholder="Escribe como se lo dirías al cliente"
        minRows={3}
        variant="bordered"
        maxLength={MAX_ANSWER}
        isDisabled={disabled}
        value={answer}
        onValueChange={(value) => setForm({ answer: value })}
      />
      {errors.form && <InlineNotice>{errors.form}</InlineNotice>}
      <div>
        <Button
          variant="flat"
          color="primary"
          className="min-h-11 font-semibold"
          isDisabled={!valid || disabled}
          onPress={() =>
            onChange((k) => ({
              ...k,
              form: { question: "", answer: "" },
              newEntries: [
                ...k.newEntries,
                {
                  id: `tuya-${Date.now()}`,
                  question: question.trim(),
                  answer: answer.trim(),
                  source: "tu",
                  selected: true,
                },
              ],
            }))
          }
          startContent={<Icon icon="material-symbols:add" width={18} />}
        >
          Agregar otra
        </Button>
      </div>
    </div>
  );
}

export default function AssistantKnowledgeTab({
  training,
}: {
  training: Pick<
    Training,
    | "profileId"
    | "knowledge"
    | "setKnowledge"
    | "entries"
    | "entriesError"
    | "opErrors"
    | "removeEntry"
    | "reloadEntries"
  >;
}) {
  const { entries, entriesError, profileId } = training;
  const props: KnowledgeProps = {
    draft: training.knowledge,
    onChange: training.setKnowledge,
    errors: training.opErrors,
  };
  const count = entries?.length ?? 0;
  const pendingCount = training.knowledge.newEntries.filter(
    (e) => e.selected,
  ).length;
  const full = count + pendingCount >= MAX_KNOWLEDGE;

  return (
    <div className="flex flex-col gap-4">
      <SmartImportCard {...props} profileId={profileId} disabled={full} />
      <InterviewCard {...props} entries={entries ?? []} />

      <SectionCard
        title="Respuestas que le diste"
        icon="material-symbols:library-music-outline"
        subtitle={`${count} de ${MAX_KNOWLEDGE}. No son preguntas exactas: el asistente las usa como datos y responde aunque el cliente pregunte con otras palabras.`}
      >
        {entriesError && (
          <div className="flex flex-col items-start gap-2">
            <InlineNotice>{entriesError}</InlineNotice>
            <Button
              variant="flat"
              className="min-h-11"
              onPress={training.reloadEntries}
            >
              Reintentar
            </Button>
          </div>
        )}
        {!entries && !entriesError && (
          <div className="flex justify-center py-6">
            <Spinner size="sm" label="Cargando tus respuestas..." />
          </div>
        )}
        {entries && entries.length === 0 && (
          <p className="py-4 text-center text-sm text-default-500">
            Todavía no le enseñaste ninguna respuesta. Empieza con la entrevista
            o agrega una abajo.
          </p>
        )}
        {entries && entries.length > 0 && (
          <ul>
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                {...props}
                entry={entry}
                profileId={profileId}
                onRemoved={training.removeEntry}
              />
            ))}
          </ul>
        )}
        {full && (
          <InlineNotice tone="warning">
            Llegaste al máximo de {MAX_KNOWLEDGE} respuestas. Quita alguna para
            agregar otra.
          </InlineNotice>
        )}
        <AddEntryForm {...props} disabled={full} />
      </SectionCard>

      <ContractCard />
      <SourcesCard />
    </div>
  );
}
