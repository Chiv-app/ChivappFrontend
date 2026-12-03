"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AdminPageHeader from "@/components/admin/admin-page-header";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { ApiError } from "@/lib/api";
import {
    getAdminAssistantLimits,
    listAdminAssistantMusicians,
    updateAdminAssistantLimits,
    updateAdminAssistantMusician,
    type AdminAssistantLimits,
    type AdminMusicianAssistantRow,
} from "@/lib/admin";
import { UI } from "@/lib/ui-classes";

type Draft = {
    monthlyAi: string;
    monthlyAudio: string;
    monthlySim: string;
    maxMsgsPerContactHour: string;
    dailyGlobal: string;
};

type OverrideDraft = {
    ai: string;
    audio: string;
    sim: string;
    reason: string;
};

const MAX_LIMIT = 1_000_000;
const MAX_SPAM_LIMIT = 500;
const DEFAULT_GLOBAL_RESTORE = 3000;

function toDraft(limits: AdminAssistantLimits): Draft {
    return {
        monthlyAi: String(limits.monthly_ai_calls_per_musician),
        monthlyAudio: String(limits.monthly_audio_per_musician),
        monthlySim: String(limits.monthly_sim_calls_per_musician ?? 60),
        maxMsgsPerContactHour: String(limits.max_messages_per_contact_per_hour ?? 20),
        dailyGlobal: String(limits.daily_ai_calls_global),
    };
}

function parseLimit(value: string, max = MAX_LIMIT): number | null {
    if (!/^\d+$/.test(value.trim())) return null;
    const parsed = Number(value);
    return parsed >= 0 && parsed <= max ? parsed : null;
}

function parseOptionalLimit(value: string): number | null | "invalid" {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!/^\d+$/.test(trimmed)) return "invalid";
    const parsed = Number(trimmed);
    return parsed >= 0 && parsed <= MAX_LIMIT ? parsed : "invalid";
}

export default function AdminAssistantPage() {
    const [limits, setLimits] = useState<AdminAssistantLimits | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [confirmKillSwitch, setConfirmKillSwitch] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    // Tabla de músicos
    const [musicians, setMusicians] = useState<AdminMusicianAssistantRow[]>([]);
    const [loadingMusicians, setLoadingMusicians] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

    // Modal de ajuste individual
    const [editingMusician, setEditingMusician] = useState<AdminMusicianAssistantRow | null>(null);
    const [overrideDraft, setOverrideDraft] = useState<OverrideDraft>({
        ai: "",
        audio: "",
        sim: "",
        reason: "",
    });
    const [savingOverride, setSavingOverride] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const data = await getAdminAssistantLimits();
                if (cancelled) return;
                setLimits(data);
                setDraft(toDraft(data));
            } catch {
                if (!cancelled) setLoadFailed(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    const loadMusicians = useCallback(async (q?: string) => {
        setLoadingMusicians(true);
        try {
            const rows = await listAdminAssistantMusicians(q);
            setMusicians(rows);
        } catch {
            addToast({
                title: "No pudimos cargar el consumo por músico",
                color: "warning",
            });
        } finally {
            setLoadingMusicians(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadMusicians(searchQuery);
        }, 250);
        return () => clearTimeout(timer);
    }, [searchQuery, reloadKey, loadMusicians]);

    const parsed = draft
        ? {
              monthly_ai_calls_per_musician: parseLimit(draft.monthlyAi),
              monthly_audio_per_musician: parseLimit(draft.monthlyAudio),
              monthly_sim_calls_per_musician: parseLimit(draft.monthlySim),
              max_messages_per_contact_per_hour: parseLimit(
                  draft.maxMsgsPerContactHour,
                  MAX_SPAM_LIMIT,
              ),
              daily_ai_calls_global: parseLimit(draft.dailyGlobal),
          }
        : null;
    const valid = parsed !== null && Object.values(parsed).every((value) => value !== null);
    const dirty =
        limits !== null &&
        parsed !== null &&
        valid &&
        (parsed.monthly_ai_calls_per_musician !== limits.monthly_ai_calls_per_musician ||
            parsed.monthly_audio_per_musician !== limits.monthly_audio_per_musician ||
            parsed.monthly_sim_calls_per_musician !==
                (limits.monthly_sim_calls_per_musician ?? 60) ||
            parsed.max_messages_per_contact_per_hour !==
                (limits.max_messages_per_contact_per_hour ?? 20) ||
            parsed.daily_ai_calls_global !== limits.daily_ai_calls_global);

    async function save(event: FormEvent) {
        event.preventDefault();
        if (!parsed || !valid || saving) return;
        setSaving(true);
        try {
            const saved = await updateAdminAssistantLimits({
                monthly_ai_calls_per_musician: parsed.monthly_ai_calls_per_musician as number,
                monthly_audio_per_musician: parsed.monthly_audio_per_musician as number,
                monthly_sim_calls_per_musician: parsed.monthly_sim_calls_per_musician as number,
                max_messages_per_contact_per_hour:
                    parsed.max_messages_per_contact_per_hour as number,
                daily_ai_calls_global: parsed.daily_ai_calls_global as number,
            });
            setLimits(saved);
            setDraft(toDraft(saved));
            addToast({
                title: "Topes guardados",
                description: "Rigen desde la próxima llamada al modelo.",
                color: "success",
            });
            void loadMusicians(searchQuery);
        } catch (error) {
            const description =
                error instanceof ApiError && error.message
                    ? error.message
                    : "No pudimos guardar. Inténtalo de nuevo.";
            addToast({ title: "No se pudo guardar", description, color: "danger" });
        } finally {
            setSaving(false);
        }
    }

    async function handleToggleGlobalKillSwitch() {
        if (!limits || saving) return;
        const isStopped = limits.daily_ai_calls_global === 0;
        const nextGlobal = isStopped ? DEFAULT_GLOBAL_RESTORE : 0;
        setSaving(true);
        try {
            const saved = await updateAdminAssistantLimits({
                monthly_ai_calls_per_musician: limits.monthly_ai_calls_per_musician,
                monthly_audio_per_musician: limits.monthly_audio_per_musician,
                monthly_sim_calls_per_musician: limits.monthly_sim_calls_per_musician ?? 60,
                max_messages_per_contact_per_hour: limits.max_messages_per_contact_per_hour ?? 20,
                daily_ai_calls_global: nextGlobal,
            });
            setLimits(saved);
            setDraft(toDraft(saved));
            setConfirmKillSwitch(false);
            addToast({
                title: isStopped ? "IA global reactivada" : "Freno de emergencia activado",
                description: isStopped
                    ? `Tope diario restaurado a ${DEFAULT_GLOBAL_RESTORE.toLocaleString("es-PE")} llamadas.`
                    : "Todas las llamadas al modelo quedaron detenidas de inmediato.",
                color: isStopped ? "success" : "warning",
            });
        } catch (error) {
            addToast({
                title: "No se pudo actualizar el freno global",
                description: error instanceof ApiError ? error.message : "Intenta nuevamente.",
                color: "danger",
            });
        } finally {
            setSaving(false);
        }
    }

    function openOverrideModal(row: AdminMusicianAssistantRow) {
        setEditingMusician(row);
        setOverrideDraft({
            ai: row.ai_calls_limit_override != null ? String(row.ai_calls_limit_override) : "",
            audio: row.audio_limit_override != null ? String(row.audio_limit_override) : "",
            sim: row.sim_calls_limit_override != null ? String(row.sim_calls_limit_override) : "",
            reason: row.admin_pause_reason || "",
        });
    }

    async function handleSaveOverride() {
        if (!editingMusician || savingOverride) return;
        const aiVal = parseOptionalLimit(overrideDraft.ai);
        const audioVal = parseOptionalLimit(overrideDraft.audio);
        const simVal = parseOptionalLimit(overrideDraft.sim);
        if (aiVal === "invalid" || audioVal === "invalid" || simVal === "invalid") {
            addToast({
                title: "Revisa los valores",
                description: "Usa números enteros entre 0 y 1,000,000 o deja vacío para usar el tope global.",
                color: "warning",
            });
            return;
        }
        setSavingOverride(true);
        try {
            const updated = await updateAdminAssistantMusician(editingMusician.user_id, {
                ai_calls_limit_override: aiVal,
                audio_limit_override: audioVal,
                sim_calls_limit_override: simVal,
                admin_pause_reason: overrideDraft.reason.trim() || null,
            });
            setMusicians((prev) =>
                prev.map((m) => (m.user_id === updated.user_id ? updated : m)),
            );
            setEditingMusician(null);
            addToast({
                title: "Cupo individual actualizado",
                description: `Cambios aplicados para ${updated.stage_name || updated.fullname}.`,
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo guardar el ajuste",
                description: error instanceof ApiError ? error.message : "Intenta nuevamente.",
                color: "danger",
            });
        } finally {
            setSavingOverride(false);
        }
    }

    async function handleToggleMusicianPause(row: AdminMusicianAssistantRow) {
        setTogglingUserId(row.user_id);
        const nextPaused = !row.admin_paused;
        try {
            const updated = await updateAdminAssistantMusician(row.user_id, {
                admin_paused: nextPaused,
                admin_pause_reason: nextPaused
                    ? "Pausado preventivamente por administración"
                    : null,
            });
            setMusicians((prev) =>
                prev.map((m) => (m.user_id === updated.user_id ? updated : m)),
            );
            addToast({
                title: nextPaused ? "IA pausada para este músico" : "IA reactivada para este músico",
                description: updated.stage_name || updated.fullname,
                color: nextPaused ? "warning" : "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo cambiar el estado",
                description: error instanceof ApiError ? error.message : "Intenta nuevamente.",
                color: "danger",
            });
        } finally {
            setTogglingUserId(null);
        }
    }

    const field = (
        label: string,
        description: string,
        key: keyof Draft,
        value: number | null,
        max = MAX_LIMIT,
    ) => (
        <Input
            label={label}
            description={description}
            inputMode="numeric"
            variant="bordered"
            radius="lg"
            classNames={UI.input}
            value={draft?.[key] ?? ""}
            onValueChange={(next) =>
                setDraft((current) => (current ? { ...current, [key]: next } : current))
            }
            isInvalid={value === null}
            errorMessage={`Escribe un número entero entre 0 y ${max.toLocaleString("es-PE")}.`}
        />
    );

    const globalRatio =
        limits && limits.daily_ai_calls_global > 0
            ? Math.min(1, limits.global_calls_today / limits.daily_ai_calls_global)
            : 1;
    const globalPct = Math.round(globalRatio * 100);
    const isGlobalStopped = limits?.daily_ai_calls_global === 0;

    return (
        <div className="grid gap-6 min-w-0">
            <AdminPageHeader
                title="Asistente IA"
                description="Controla el consumo global del modelo, topes por músico, protección anti-spam y pausas de emergencia."
            />

            {loadFailed ? (
                <Card className={UI.surfaceCard}>
                    <CardBody className="flex flex-col items-start gap-3 p-6">
                        <p className="text-sm text-default-600">No pudimos cargar los topes.</p>
                        <Button
                            variant="bordered"
                            radius="lg"
                            onPress={() => {
                                setLoadFailed(false);
                                setReloadKey((key) => key + 1);
                            }}
                        >
                            Reintentar
                        </Button>
                    </CardBody>
                </Card>
            ) : !limits || !draft ? (
                <div className={`${UI.skeleton} h-72`} />
            ) : (
                <>
                    {/* Fila 1: Consumo global hoy + Freno de emergencia (simétricos 2 columnas) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Card className={UI.surfaceCard}>
                            <CardBody className="flex flex-col justify-between gap-3 p-5 sm:p-6">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-wide text-default-500">
                                            Consumo global hoy
                                        </p>
                                        <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">
                                            {limits.global_calls_today.toLocaleString("es-PE")}
                                            <span className="text-base font-medium text-default-500">
                                                {" "}
                                                / {limits.daily_ai_calls_global.toLocaleString("es-PE")}
                                            </span>
                                        </p>
                                    </div>
                                    <Chip
                                        size="sm"
                                        variant="flat"
                                        color={
                                            isGlobalStopped
                                                ? "danger"
                                                : globalPct >= 80
                                                  ? "warning"
                                                  : "success"
                                        }
                                    >
                                        {isGlobalStopped
                                            ? "Detenido"
                                            : globalPct >= 80
                                              ? `${globalPct}% usado`
                                              : "Operando"}
                                    </Chip>
                                </div>
                                <div className="space-y-1">
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-default-200/80">
                                        <div
                                            className={`h-full rounded-full transition-all ${
                                                isGlobalStopped
                                                    ? "bg-danger"
                                                    : globalPct >= 80
                                                      ? "bg-warning"
                                                      : "bg-primary"
                                            }`}
                                            style={{ width: `${isGlobalStopped ? 100 : globalPct}%` }}
                                        />
                                    </div>
                                    <p className="text-xs text-default-500">
                                        Se reinicia cada medianoche (hora de Lima).
                                    </p>
                                </div>
                            </CardBody>
                        </Card>

                        <Card
                            className={`${UI.surfaceCard} ${
                                isGlobalStopped ? "border-danger/40 bg-danger-50/40" : ""
                            }`}
                        >
                            <CardBody className="flex flex-col justify-between gap-3 p-5 sm:p-6">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-default-500 flex items-center gap-1.5">
                                        <Icon
                                            icon="lucide:shield-alert"
                                            width={15}
                                            className={isGlobalStopped ? "text-danger" : "text-warning"}
                                        />
                                        Freno de emergencia global
                                    </p>
                                    <p className="mt-1 text-sm text-default-700">
                                        {isGlobalStopped
                                            ? "El modelo de IA está apagado para toda la plataforma. Los músicos siguen cotizando gratis por reglas."
                                            : "Si detectas un pico inusual o abuso masivo, detén todas las llamadas al modelo en 1 clic."}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {confirmKillSwitch ? (
                                        <>
                                            <Button
                                                size="sm"
                                                color={isGlobalStopped ? "success" : "danger"}
                                                radius="full"
                                                className="font-bold"
                                                isLoading={saving}
                                                onPress={() => void handleToggleGlobalKillSwitch()}
                                            >
                                                {isGlobalStopped
                                                    ? "Sí, reactivar IA global"
                                                    : "Sí, detener IA ahora"}
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="light"
                                                radius="full"
                                                isDisabled={saving}
                                                onPress={() => setConfirmKillSwitch(false)}
                                            >
                                                Cancelar
                                            </Button>
                                        </>
                                    ) : (
                                        <Button
                                            size="sm"
                                            color={isGlobalStopped ? "success" : "danger"}
                                            variant={isGlobalStopped ? "solid" : "flat"}
                                            radius="full"
                                            className="font-semibold"
                                            startContent={
                                                <Icon
                                                    icon={
                                                        isGlobalStopped
                                                            ? "lucide:play"
                                                            : "lucide:octagon-x"
                                                    }
                                                    width={15}
                                                />
                                            }
                                            onPress={() => setConfirmKillSwitch(true)}
                                        >
                                            {isGlobalStopped
                                                ? "Reactivar IA global"
                                                : "Apagar IA global ahora"}
                                        </Button>
                                    )}
                                </div>
                            </CardBody>
                        </Card>
                    </div>

                    {/* Fila 2: Topes globales */}
                    <Card className={UI.surfaceCard}>
                        <CardBody className="p-5 sm:p-6">
                            <h2 className="text-base font-bold text-foreground mb-4">
                                Topes globales y protección anti-spam
                            </h2>
                            <form onSubmit={save} className="grid gap-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {field(
                                        "WhatsApp IA por músico al mes",
                                        "Respuestas IA reales a clientes por WhatsApp.",
                                        "monthlyAi",
                                        parsed?.monthly_ai_calls_per_musician ?? null,
                                    )}
                                    {field(
                                        "Notas de voz por músico al mes",
                                        "Audios transcritos (cuentan también como llamada).",
                                        "monthlyAudio",
                                        parsed?.monthly_audio_per_musician ?? null,
                                    )}
                                    {field(
                                        "Pruebas en Simulador por músico al mes",
                                        "Cupo separado para entrenar sin gastar su WhatsApp.",
                                        "monthlySim",
                                        parsed?.monthly_sim_calls_per_musician ?? null,
                                    )}
                                    {field(
                                        "Anti-spam: máx. mensajes por contacto/hora",
                                        "Al superarlo, se pausa el chat y se avisa al músico (0 = sin límite).",
                                        "maxMsgsPerContactHour",
                                        parsed?.max_messages_per_contact_per_hour ?? null,
                                        MAX_SPAM_LIMIT,
                                    )}
                                </div>
                                {field(
                                    "Tope diario de toda la plataforma",
                                    "Freno de emergencia: al llegar, el modelo se detiene para todos hasta el día siguiente.",
                                    "dailyGlobal",
                                    parsed?.daily_ai_calls_global ?? null,
                                )}
                                <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm text-default-500">
                                    <li>Con 0 se apaga esa vía por completo.</li>
                                    <li>
                                        Al agotar el cupo, el asistente sigue cotizando con las tarifas del músico sin usar el modelo.
                                    </li>
                                    <li>El conteo mensual se reinicia el día 1 (hora de Lima).</li>
                                </ul>
                                <div className="flex flex-wrap items-center justify-end gap-3">
                                    {!dirty ? (
                                        <span className="text-sm text-default-500">
                                            Sin cambios por guardar
                                        </span>
                                    ) : null}
                                    <Button
                                        type="submit"
                                        color="primary"
                                        radius="full"
                                        className="font-semibold px-6"
                                        isLoading={saving}
                                        isDisabled={!dirty}
                                    >
                                        Guardar topes
                                    </Button>
                                </div>
                            </form>
                        </CardBody>
                    </Card>

                    {/* Fila 3: Consumo y overrides por músico (responsive cards/rows) */}
                    <Card className={UI.surfaceCard}>
                        <CardBody className="flex flex-col gap-4 p-5 sm:p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-foreground">
                                        Consumo del mes por músico
                                    </h2>
                                    <p className="text-xs text-default-500">
                                        Ajusta cupos individuales (VIP o pruebas) o pausa la IA de un músico específico.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 w-full sm:w-auto">
                                    <Input
                                        aria-label="Buscar músico"
                                        placeholder="Buscar nombre o correo..."
                                        size="sm"
                                        variant="bordered"
                                        radius="full"
                                        className="w-full sm:w-64"
                                        startContent={
                                            <Icon icon="lucide:search" width={15} className="text-default-400" />
                                        }
                                        value={searchQuery}
                                        onValueChange={setSearchQuery}
                                    />
                                    <Button
                                        isIconOnly
                                        size="sm"
                                        variant="flat"
                                        radius="full"
                                        aria-label="Actualizar lista"
                                        isLoading={loadingMusicians}
                                        onPress={() => void loadMusicians(searchQuery)}
                                    >
                                        <Icon icon="lucide:refresh-cw" width={15} />
                                    </Button>
                                </div>
                            </div>

                            {loadingMusicians && musicians.length === 0 ? (
                                <div className={`${UI.skeleton} h-40`} />
                            ) : musicians.length === 0 ? (
                                <p className="py-8 text-center text-sm text-default-500">
                                    No se encontraron músicos con ese criterio.
                                </p>
                            ) : (
                                <div className="flex flex-col divide-y divide-default-200/70">
                                    {musicians.map((m) => {
                                        const hasOverride =
                                            m.ai_calls_limit_override != null ||
                                            m.audio_limit_override != null ||
                                            m.sim_calls_limit_override != null;
                                        return (
                                            <div
                                                key={m.user_id}
                                                className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="text-sm font-bold text-foreground truncate">
                                                            {m.stage_name || m.fullname}
                                                        </p>
                                                        {m.whatsapp_connected && (
                                                            <Chip size="sm" color="success" variant="flat">
                                                                WhatsApp activo
                                                            </Chip>
                                                        )}
                                                        {hasOverride && (
                                                            <Chip size="sm" color="secondary" variant="flat">
                                                                Cupo personalizado
                                                            </Chip>
                                                        )}
                                                        {m.admin_paused && (
                                                            <Chip size="sm" color="danger" variant="flat">
                                                                Pausado por Admin
                                                            </Chip>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-default-500 truncate mt-0.5">
                                                        {m.fullname} · {m.email}
                                                    </p>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                                                    <span className="rounded-lg border border-default-200/80 bg-default-50 px-2.5 py-1 font-semibold">
                                                        WA: {m.ai_calls_used}/{m.ai_calls_limit}
                                                    </span>
                                                    <span className="rounded-lg border border-default-200/80 bg-default-50 px-2.5 py-1 font-semibold">
                                                        Audios: {m.audio_used}/{m.audio_limit}
                                                    </span>
                                                    <span className="rounded-lg border border-default-200/80 bg-default-50 px-2.5 py-1 font-semibold">
                                                        Sim: {m.sim_calls_used}/{m.sim_calls_limit}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                    <Button
                                                        size="sm"
                                                        variant="bordered"
                                                        radius="full"
                                                        className="font-semibold text-xs"
                                                        onPress={() => openOverrideModal(m)}
                                                    >
                                                        Ajustar cupo
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        color={m.admin_paused ? "success" : "danger"}
                                                        variant="flat"
                                                        radius="full"
                                                        className="font-semibold text-xs"
                                                        isLoading={togglingUserId === m.user_id}
                                                        onPress={() => void handleToggleMusicianPause(m)}
                                                    >
                                                        {m.admin_paused ? "Reactivar IA" : "Pausar IA"}
                                                    </Button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </CardBody>
                    </Card>
                </>
            )}

            {/* Modal de ajuste de cupo individual */}
            <Modal
                isOpen={editingMusician !== null}
                onOpenChange={(open) => {
                    if (!open) setEditingMusician(null);
                }}
                closeButton={<ModalCloseButton aria-label="Cerrar ajuste de cupo" />}
                size="md"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalHeader className="flex flex-col gap-0.5">
                        <span>Ajustar cupo individual</span>
                        {editingMusician && (
                            <span className="text-xs font-normal text-default-500">
                                {editingMusician.stage_name || editingMusician.fullname} ·{" "}
                                {editingMusician.email}
                            </span>
                        )}
                    </ModalHeader>
                    <ModalBody className="flex flex-col gap-3">
                        <p className="text-xs text-default-500">
                            Deja un campo vacío para que use el tope global de la plataforma.
                        </p>
                        <Input
                            label="WhatsApp IA / mes"
                            placeholder={`Global actual: ${limits?.monthly_ai_calls_per_musician ?? 300}`}
                            inputMode="numeric"
                            variant="bordered"
                            radius="lg"
                            value={overrideDraft.ai}
                            onValueChange={(v) => setOverrideDraft((d) => ({ ...d, ai: v }))}
                        />
                        <Input
                            label="Audios / mes"
                            placeholder={`Global actual: ${limits?.monthly_audio_per_musician ?? 60}`}
                            inputMode="numeric"
                            variant="bordered"
                            radius="lg"
                            value={overrideDraft.audio}
                            onValueChange={(v) => setOverrideDraft((d) => ({ ...d, audio: v }))}
                        />
                        <Input
                            label="Pruebas en Simulador / mes"
                            placeholder={`Global actual: ${limits?.monthly_sim_calls_per_musician ?? 60}`}
                            inputMode="numeric"
                            variant="bordered"
                            radius="lg"
                            value={overrideDraft.sim}
                            onValueChange={(v) => setOverrideDraft((d) => ({ ...d, sim: v }))}
                        />
                        <Input
                            label="Motivo de pausa (opcional)"
                            placeholder="Visible para el músico si la IA está pausada"
                            variant="bordered"
                            radius="lg"
                            maxLength={255}
                            value={overrideDraft.reason}
                            onValueChange={(v) => setOverrideDraft((d) => ({ ...d, reason: v }))}
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button
                            variant="light"
                            radius="full"
                            onPress={() => setEditingMusician(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            color="primary"
                            radius="full"
                            className="font-semibold"
                            isLoading={savingOverride}
                            onPress={() => void handleSaveOverride()}
                        >
                            Guardar ajuste
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
