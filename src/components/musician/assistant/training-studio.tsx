"use client";

import { useRef, useState } from "react";
import { Button, Modal, ModalBody, ModalContent, Spinner, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import type {
  MusicianWhatsAppChannelOut,
  MusicianWhatsAppChannelUpdate,
} from "@/lib/assistant";
import AssistantFlowTab from "./flow-tab";
import AssistantKnowledgeTab from "./knowledge-tab";
import PricingSection from "./pricing-section";
import SimulatorCard, { type Simulator } from "./simulator-card";
import AssistantVersionsTab from "./versions-tab";
import AssistantVoiceTab from "./voice-tab";
import ZonesSection from "./zones-section";
import { SECTION_LABELS, type TrainingSectionKey } from "./training-draft";
import type { Training } from "./use-training";
import { InlineNotice, errorText, type AssistantTabKey } from "./shared";

const SECTIONS: { key: TrainingSectionKey; icon: string; hint: string }[] = [
  {
    key: "training",
    icon: "lucide:banknote",
    hint: "Paquetes, horas extra, fechas especiales y descuentos.",
  },
  {
    key: "zones",
    icon: "lucide:map-pin",
    hint: "Dónde tocas y cuánto sumas por movilidad.",
  },
  {
    key: "knowledge",
    icon: "lucide:book-open",
    hint: "Las respuestas que tus clientes siempre piden.",
  },
  {
    key: "voice",
    icon: "lucide:message-circle",
    hint: "Tu saludo, tu tono y tus propias frases.",
  },
  {
    key: "flow",
    icon: "lucide:bell-ring",
    hint: "Qué hace en cada momento, cuándo te avisa y a quién atiende.",
  },
];

function joinLabels(keys: TrainingSectionKey[]): string {
  const labels = keys.map((k) => SECTION_LABELS[k]);
  return labels.length > 1
    ? `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`
    : (labels[0] ?? "");
}

export default function TrainingStudio({
  training,
  section,
  onGoTo,
  sim,
  channel,
  onChannelChange,
  pendingCount,
  onVersionRestored,
}: {
  training: Training;
  section: TrainingSectionKey | "versions";
  onGoTo: (tab: AssistantTabKey) => void;
  sim: Simulator;
  channel: MusicianWhatsAppChannelOut | null;
  onChannelChange: (patch: MusicianWhatsAppChannelUpdate) => Promise<void>;
  pendingCount: number;
  onVersionRestored: (restoredNumber: number) => Promise<void>;
}) {
  const [simOpen, setSimOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [merging, setMerging] = useState(false);
  const topRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<HTMLElement | null>(null);

  const { config, draft, dirtySections, failures, progress, saving } = training;
  if (!config || !draft) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Cargando tu asistente..." />
      </div>
    );
  }

  const index = SECTIONS.findIndex((s) => s.key === section);
  const current = index >= 0 ? SECTIONS[index] : null;
  const previous = index > 0 ? SECTIONS[index - 1] : null;
  const next = index >= 0 ? (SECTIONS[index + 1] ?? null) : null;
  const progressOf = (key: TrainingSectionKey) =>
    progress.find((p) => p.key === key);
  const readyCount = progress.filter((p) => p.progress >= 1).length;
  const currentMissing = current ? (progressOf(current.key)?.missing ?? []) : [];
  const dirty = dirtySections.length > 0;
  const rawText = Boolean(training.knowledge.rawText.trim());

  const goTo = (key: AssistantTabKey) => {
    onGoTo(key);
    topRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };

  const openTest = () => {
    const isDesktop =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(min-width: 1024px)").matches;
    if (isDesktop) {
      simRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    } else {
      setSimOpen(true);
    }
  };

  const saveAndTest = async () => {
    if (!dirty) {
      openTest();
      return;
    }
    const result = await training.save();
    if (result.ok) {
      addToast({
        title: "Tu asistente ya usa estos cambios",
        description: "Pruébalo escribiendo como cliente.",
        color: "success",
      });
      openTest();
    }
  };

  const merge = async () => {
    setMerging(true);
    try {
      await training.mergeLatest();
      addToast({
        title: "Listo, trajimos lo último",
        description: "Tus cambios siguen aquí. Revísalos y guarda.",
        color: "success",
      });
    } catch (err: unknown) {
      addToast({
        title: "No se pudo traer lo último",
        description: errorText(err, "Intenta nuevamente."),
        color: "danger",
      });
    } finally {
      setMerging(false);
    }
  };

  return (
    <div
      ref={topRef}
      className="flex min-w-0 scroll-mt-[calc(var(--app-navbar-height)+1rem)] flex-col gap-4"
    >
      {/* Progreso y secciones */}
      <section
        aria-label="Secciones para entrenar la IA"
        className="flex flex-col gap-3 rounded-3xl border border-default-200/80 bg-content1 p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-foreground">
              Entrena tu asistente
            </h2>
            <p className="text-xs text-default-500 sm:text-sm">
              Avanza en el orden que quieras. Todo se guarda con un solo botón.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pendingCount > 0 && (
              <Button
                variant="flat"
                color="warning"
                radius="full"
                className="min-h-11 font-semibold"
                onPress={() => onGoTo("pending")}
              >
                Aún no sabe responder ({pendingCount})
              </Button>
            )}
            <Button
              variant={section === "versions" ? "solid" : "flat"}
              color={section === "versions" ? "primary" : "default"}
              radius="full"
              className="min-h-11 font-semibold"
              aria-pressed={section === "versions"}
              startContent={<Icon icon="lucide:history" width={16} />}
              onPress={() => goTo("versions")}
            >
              Versiones
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Avance del entrenamiento"
            aria-valuemin={0}
            aria-valuemax={SECTIONS.length}
            aria-valuenow={readyCount}
            aria-valuetext={`${readyCount} de ${SECTIONS.length} secciones listas`}
            className="h-2 flex-1 overflow-hidden rounded-full bg-default-200"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
              style={{ width: `${(readyCount / SECTIONS.length) * 100}%` }}
            />
          </div>
          <span className="text-sm font-bold tabular-nums text-foreground">
            {readyCount} de {SECTIONS.length} listas
          </span>
        </div>

        <nav
          aria-label="Secciones"
          className="grid grid-cols-6 gap-2 md:grid-cols-5"
        >
          {SECTIONS.map((item, i) => {
            const state = progressOf(item.key);
            const complete = (state?.progress ?? 0) >= 1;
            const selected = item.key === section;
            const unsaved = dirtySections.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                aria-current={selected ? "step" : undefined}
                onClick={() => goTo(item.key)}
                className={`${i < 3 ? "col-span-2" : "col-span-3"} flex min-h-14 min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-2xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:col-span-1 ${
                  selected
                    ? "border-primary bg-primary/10"
                    : "border-default-200 hover:bg-default-100/60"
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <Icon
                    icon={complete ? "lucide:check-circle-2" : item.icon}
                    width={16}
                    className={`hidden shrink-0 sm:block ${complete ? "text-success" : "text-default-500"}`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold leading-tight text-foreground sm:text-sm">
                    {SECTION_LABELS[item.key]}
                  </span>
                </span>
                <span
                  className={`text-[11px] leading-tight ${unsaved ? "font-semibold text-warning-text" : "text-default-500"}`}
                >
                  {unsaved
                    ? "Sin guardar"
                    : complete
                      ? "Listo"
                      : "Por completar"}
                </span>
              </button>
            );
          })}
        </nav>
      </section>

      {training.recovered && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-default-200 bg-default-50 px-4 py-2 text-sm text-default-700">
          <span>Recuperamos los cambios que no habías guardado.</span>
          <Button
            variant="light"
            className="min-h-11"
            onPress={training.dismissRecovered}
          >
            Entendido
          </Button>
        </div>
      )}

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          {current && (
            <div>
              <h3 className="text-base font-bold text-foreground">
                {index + 1}. {SECTION_LABELS[current.key]}
              </h3>
              <p className="text-sm text-default-600">{current.hint}</p>
              {currentMissing.length > 0 && (
                <p className="mt-1 text-sm text-default-700">
                  <strong>Te falta:</strong> {currentMissing.join(" · ")}
                </p>
              )}
            </div>
          )}

          {section === "training" && (
            <PricingSection
              draft={draft}
              config={config}
              onChange={training.setDraft}
            />
          )}
          {section === "zones" && (
            <ZonesSection
              draft={draft}
              city={config.profile_city || ""}
              onChange={training.setDraft}
            />
          )}
          {section === "knowledge" && (
            <AssistantKnowledgeTab training={training} />
          )}
          {section === "voice" && (
            <AssistantVoiceTab draft={draft} onChange={training.setDraft} />
          )}
          {section === "flow" && (
            <AssistantFlowTab
              draft={draft}
              onChange={training.setDraft}
              channel={channel}
              contactPhone={config.contact_phone}
              onChannelChange={onChannelChange}
              onGoTo={onGoTo}
            />
          )}
          {section === "versions" && (
            <AssistantVersionsTab
              profileId={config.profile_id}
              onRestored={onVersionRestored}
            />
          )}

          {current && (
            <div className="grid grid-cols-2 gap-3">
              {previous ? (
                <Button
                  variant="flat"
                  className="min-h-12 font-semibold"
                  startContent={<Icon icon="lucide:arrow-left" width={16} />}
                  onPress={() => goTo(previous.key)}
                >
                  {SECTION_LABELS[previous.key]}
                </Button>
              ) : (
                <span aria-hidden="true" />
              )}
              {next && (
                <Button
                  variant="flat"
                  className="min-h-12 font-semibold"
                  endContent={<Icon icon="lucide:arrow-right" width={16} />}
                  onPress={() => goTo(next.key)}
                >
                  {SECTION_LABELS[next.key]}
                </Button>
              )}
            </div>
          )}

          {/* Un solo guardado para todas las secciones */}
          <div className="sticky bottom-[calc(var(--bottom-nav-h,0px)+var(--cookie-h,0px)+0.5rem)] z-30 flex flex-col gap-2 rounded-2xl border border-default-200 bg-content1 p-3 shadow-elevated lg:bottom-[calc(var(--cookie-h,0px)+1rem)]">
            {failures.length > 0 && (
              <div
                role="alert"
                className="flex max-h-40 flex-col gap-1.5 overflow-y-auto rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700"
              >
                <p className="font-bold">
                  No se guardó esta parte. Lo que escribiste sigue aquí.
                </p>
                <ul className="flex flex-col gap-1">
                  {failures.map((f, i) => (
                    <li key={`${f.section}-${i}`}>
                      <button
                        type="button"
                        onClick={() => goTo(f.section)}
                        className="cursor-pointer py-1 text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
                      >
                        <strong>{SECTION_LABELS[f.section]}:</strong> {f.message}
                      </button>
                    </li>
                  ))}
                </ul>
                {training.conflict && (
                  <Button
                    color="danger"
                    variant="flat"
                    className="min-h-11 self-start font-semibold"
                    isLoading={merging}
                    onPress={() => void merge()}
                  >
                    Traer lo último y conservar mis cambios
                  </Button>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                role="status"
                className="min-w-0 flex-1 basis-40 text-xs text-default-600 sm:text-sm"
              >
                {dirty ? (
                  <>
                    <strong className="text-foreground">
                      Tienes cambios sin guardar
                    </strong>{" "}
                    en {joinLabels(dirtySections)}.
                  </>
                ) : rawText ? (
                  "Tienes un texto por organizar en «Lo que sabe»."
                ) : (
                  "Todo está guardado."
                )}
              </p>
              <div className="flex items-center gap-2">
                {dirty && (
                  <Button
                    variant="light"
                    className="min-h-11"
                    isDisabled={saving}
                    onPress={() => setConfirmDiscard(true)}
                  >
                    Descartar
                  </Button>
                )}
                <Button
                  color="primary"
                  radius="full"
                  className="min-h-11 px-5 font-bold"
                  isLoading={saving}
                  onPress={() => void saveAndTest()}
                >
                  {dirty ? "Guardar y probar" : "Probar"}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Prueba al lado, solo en escritorio */}
        <aside
          ref={simRef}
          aria-label="Prueba tu asistente"
          className="sticky top-[calc(var(--app-navbar-height)+1rem)] hidden lg:block"
        >
          <SimulatorCard sim={sim} hasUnsaved={dirty} />
        </aside>
      </div>

      <Modal
        closeButton={<ModalCloseButton aria-label="Cerrar simulador" />}
        isOpen={simOpen}
        onOpenChange={setSimOpen}
        size="xl"
        scrollBehavior="inside"
        placement="bottom"
        backdrop="blur"
      >
        <ModalContent aria-label="Prueba tu asistente">
          <ModalBody className="p-0">
            {dirty && (
              <InlineNotice tone="info">
                Todavía no guardas tus cambios: esta prueba usa lo anterior.
              </InlineNotice>
            )}
            <SimulatorCard sim={sim} hasUnsaved={dirty} inModal />
          </ModalBody>
        </ModalContent>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => {
          training.discard();
          setConfirmDiscard(false);
        }}
        title="¿Descartar tus cambios?"
        description={`Se perderá lo que cambiaste en ${joinLabels(dirtySections)}. Tu asistente seguirá como estaba guardado.`}
        confirmLabel="Sí, descartar"
        cancelLabel="Seguir editando"
      />
    </div>
  );
}
