"use client";

import { useCallback, useEffect, useState } from "react";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Modal,
    ModalBody,
    ModalContent,
    ModalHeader,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import {
    AGENDA_SUB_NAV,
    DashboardKpiStrip,
    DashboardModuleHeader,
} from "@/components/dashboard/dashboard-module-header";
import MusicianCreateLinkForm from "@/components/booking/musician-create-link-form";
import CircularStepper from "@/components/ui/circular-stepper";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    BookingLinkOut,
    getMyBookingLinks,
    resetBookingLinkExpiration,
    switchBookingLinkMode,
} from "@/lib/booking-links";
import { formatCurrency } from "@/lib/booking-labels";
import { parseUtcDate } from "@/lib/date-utils";
import { formatDateTime, formatPeruDate } from "@/lib/date-utils";
import { formatClock } from "@/lib/event-duration";
import { useConfirm } from "@/hooks/use-confirm";

const FUNNEL_STEPS = [
    { step: 1, short: "Evento", label: "Datos del evento" },
    { step: 2, short: "Confirmación", label: "Datos y confirmación" },
] as const;

function getEffectiveStepInfo(link: BookingLinkOut): {
    step: number;
    maxStep: number;
    headline: string;
    tone: "default" | "primary" | "warning" | "success";
} {
    const draft = link.draft_data ?? {};
    const isDirect = draft.payment_mode === "direct";
    if (link.status === "completed") {
        return {
            step: 2,
            maxStep: 2,
            headline: isDirect
                ? "Completado: ubicación, datos y acuerdo confirmados (Pago directo)"
                : "Completado: acuerdo confirmado y pago acreditado",
            tone: "success",
        };
    }

    const openCount = Number(link.open_count ?? 0);
    const currentStep = Number(link.current_step ?? 0);
    const maxStep = Math.max(
        Number(link.max_step_reached ?? 0),
        currentStep,
        draft.payment_modal_opened || link.booking_id ? 2 : 0,
    );

    if (openCount === 0 && maxStep === 0) {
        return {
            step: 0,
            maxStep: 0,
            headline: "Sin abrir: el cliente aún no ha entrado al enlace",
            tone: "default",
        };
    }

    const active = currentStep || maxStep || 1;
    if (active >= 2 || draft.payment_modal_opened) {
        return {
            step: 2,
            maxStep: 2,
            headline: draft.payment_modal_opened
                ? "En Paso 2: abrió la pasarela de pago para completar la reserva"
                : isDirect
                  ? "En Paso 2: completando sus datos y confirmando el acuerdo directo"
                  : "En Paso 2: completando sus datos para confirmar y pagar",
            tone: draft.payment_modal_opened ? "primary" : "warning",
        };
    }
    return {
        step: 1,
        maxStep: Math.max(1, maxStep),
        headline: "En Paso 1: revisando fecha y ubicación del evento",
        tone: "warning",
    };
}

function buildWhatsAppFollowupUrl(
    phoneRaw: string,
    clientName: string | null | undefined,
    step: number,
    linkUrl: string,
): string | null {
    const digits = phoneRaw.replace(/\D/g, "");
    if (digits.length < 9) return null;
    const intlPhone = digits.length === 9 ? `51${digits}` : digits;
    const greeting = clientName ? `Hola ${clientName.split(" ")[0]}` : "Hola";
    const stepHint =
        step >= 2
            ? "vi que avanzaste hasta el último paso de la reserva y solo falta confirmar"
            : step >= 1
              ? "vi que abriste el enlace de reserva y tus datos quedaron guardados automáticamente"
              : "te comparto nuevamente el enlace seguro de reserva";
    const msg = `${greeting}, ${stepHint}. ¿Tienes alguna duda para ayudarte a finalizar la reserva? Aquí puedes retomarla donde te quedaste: ${linkUrl}`;
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`;
}

export default function MusicianLinksView() {
    const [links, setLinks] = useState<BookingLinkOut[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [renewingToken, setRenewingToken] = useState<string | null>(null);
    const { confirm, confirmDialog } = useConfirm();
    const [switchingToken, setSwitchingToken] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());

    useEffect(() => {
        const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
        return () => window.clearInterval(id);
    }, []);

    const loadLinks = useCallback(async (options?: { silent?: boolean }) => {
        if (options?.silent) {
            setIsRefreshing(true);
        } else {
            setIsLoading(true);
            setLoadError(null);
        }
        try {
            const data = await getMyBookingLinks();
            setLinks(data);
            setNowMs(Date.now());
        } catch (error: unknown) {
            if (!options?.silent) {
                const message =
                    error instanceof Error && error.message
                        ? error.message
                        : "No se pudieron cargar los enlaces de pago.";
                setLoadError(message);
                addToast({
                    title: "No se pudieron cargar los enlaces",
                    description: message,
                    color: "danger",
                });
            }
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void Promise.resolve().then(() => loadLinks());
    }, [loadLinks]);

    // Auto-refresco cada 15s para ver en vivo el avance del cliente
    useEffect(() => {
        const timer = window.setInterval(() => {
            void loadLinks({ silent: true });
        }, 15000);
        return () => window.clearInterval(timer);
    }, [loadLinks]);

    async function handleRenewLink(token: string) {
        setRenewingToken(token);
        try {
            const updated = await resetBookingLinkExpiration(token);
            setLinks((prev) =>
                prev.map((item) => (item.token === token ? updated : item)),
            );
            addToast({
                title: "Enlace renovado por 24 horas",
                description: "El cliente puede volver a entrar conservando todo su avance.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo renovar el enlace",
                description:
                    error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setRenewingToken(null);
        }
    }

    async function handleSwitchLinkMode(
        token: string,
        nextMode: "platform" | "direct",
    ) {
        const accepted = await confirm(
            nextMode === "direct"
                ? {
                      title: "¿Cobrar este enlace por fuera?",
                      description:
                          "El cliente confirmará solo con firmar y te pagará directamente a ti. Chivapp no cobra comisión, pero tampoco protege ese pago.",
                      confirmLabel: "Cobrar por fuera",
                      color: "warning",
                  }
                : {
                      title: "¿Cobrar este enlace por Chivapp?",
                      description: "El cliente tendrá que pagar con tarjeta o Yape al firmar el contrato.",
                      confirmLabel: "Cobrar por Chivapp",
                      color: "primary",
                  },
        );
        if (!accepted) return;
        setSwitchingToken(token);
        try {
            const updated = await switchBookingLinkMode(token, {
                payment_mode: nextMode,
            });
            setLinks((prev) =>
                prev.map((item) => (item.token === token ? updated : item)),
            );
            addToast({
                title:
                    nextMode === "direct"
                        ? "Cambiado a Pago directo (0 % comisión)"
                        : "Cambiado a cobro con pasarela Chivapp",
                description:
                    nextMode === "direct"
                        ? "Ahora el cliente podrá confirmar la reserva al firmar el contrato, sin pasar por Mercado Pago."
                        : "Ahora el enlace solicitará el pago con tarjeta o Yape al firmar el contrato.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo cambiar la modalidad",
                description:
                    error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setSwitchingToken(null);
        }
    }

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-28 rounded-4xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-64 rounded-4xl bg-content1/60 border border-default-200/70 animate-pulse" />
            </div>
        );
    }

    const activeCount = links.filter(
        (l) =>
            l.status !== "completed" &&
            l.status !== "expired" &&
            parseUtcDate(l.expires_at).getTime() >= nowMs,
    ).length;
    const completedCount = links.filter((l) => l.status === "completed").length;
    const expiredCount = links.length - activeCount - completedCount;

    return (
        <div className="w-full flex flex-col gap-4">
            <DashboardModuleHeader
                title="Enlaces de pago"
                subNav={AGENDA_SUB_NAV}
                subNavAriaLabel="Secciones de Agenda"
                actions={
                    <>
                        <Button
                            variant="bordered"
                            radius="full"
                            size="sm"
                            className="font-semibold border-default-300"
                            isLoading={isRefreshing}
                            onPress={() => void loadLinks({ silent: true })}
                            startContent={
                                !isRefreshing ? (
                                    <Icon icon="material-symbols:refresh" width={16} />
                                ) : undefined
                            }
                        >
                            Actualizar avance
                        </Button>
                        <Button
                            color="primary"
                            radius="full"
                            className="font-bold shadow-soft px-4 sm:px-5"
                            startContent={<Icon icon="material-symbols:add" width={18} />}
                            onPress={() => setIsCreateOpen(true)}
                        >
                            Nuevo enlace de pago
                        </Button>
                    </>
                }
            />

            <DashboardKpiStrip
                items={[
                    {
                        key: "active",
                        label: "En avance / Vigentes",
                        value: activeCount,
                        dotClass: "bg-primary",
                    },
                    {
                        key: "completed",
                        label: "Completados",
                        value: completedCount,
                        dotClass: "bg-success",
                    },
                    {
                        key: "expired",
                        label: "Expirados",
                        value: expiredCount,
                        dotClass: "bg-warning",
                    },
                ]}
                summaryLabel="Total enlaces:"
                summaryValue={links.length}
            />

            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isCreateOpen}
                onOpenChange={setIsCreateOpen}
                size="xl"
                scrollBehavior="inside"
                placement="center"
                classNames={{
                    base: "mx-2 sm:mx-auto max-w-[calc(100vw-1rem)] sm:max-w-xl",
                    header: "px-4 sm:px-6",
                }}
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col items-start gap-1 pb-2">
                                <span className="text-xl font-bold">Nuevo enlace de pago</span>
                                <span className="text-sm font-normal text-default-500">
                                    Solo el monto es obligatorio. Tu cliente completa lo demás y confirma.
                                </span>
                            </ModalHeader>
                            <ModalBody className="pb-6">
                                <MusicianCreateLinkForm
                                    onCreated={() => void loadLinks({ silent: true })}
                                    onClose={onClose}
                                />
                            </ModalBody>
                        </>
                    )}
                </ModalContent>
            </Modal>

            {loadError ? (
                <Card className="border border-danger/30 bg-danger/5 shadow-soft">
                    <CardBody className="gap-3 p-8 text-center">
                        <Icon
                            icon="material-symbols:error-outline"
                            width={36}
                            className="mx-auto text-danger"
                        />
                        <p className="font-semibold text-danger">
                            No se pudieron cargar los enlaces de pago
                        </p>
                        <p className="text-sm text-default-600">{loadError}</p>
                        <div>
                            <Button
                                color="danger"
                                variant="flat"
                                radius="lg"
                                onPress={() => void loadLinks()}
                            >
                                Reintentar
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            ) : links.length === 0 ? (
                <Card className="border border-default-200/70 shadow-soft">
                    <CardBody className="gap-3 p-10 text-center">
                        <Icon
                            icon="lucide:link-2-off"
                            width={36}
                            className="mx-auto text-default-400"
                        />
                        <p className="font-semibold text-foreground">
                            No has creado ningún enlace todavía
                        </p>
                        <p className="text-sm text-default-500">
                            Genera un enlace pre-llenado para que tu cliente revise el contrato y pague con tarjeta o Yape.
                        </p>
                        <div>
                            <Button
                                color="primary"
                                radius="lg"
                                className="font-semibold mt-1"
                                startContent={<Icon icon="material-symbols:add" width={18} />}
                                onPress={() => setIsCreateOpen(true)}
                            >
                                Nuevo enlace de pago
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {links.map((link) => {
                        const isExpired =
                            link.status === "expired" ||
                            (link.status !== "completed" &&
                                parseUtcDate(link.expires_at).getTime() < nowMs);
                        const linkUrl =
                            typeof window !== "undefined"
                                ? `${window.location.origin}/p/${link.token}`
                                : "";
                        const draft = link.draft_data ?? {};
                        const isDirectMode = draft.payment_mode === "direct";
                        const openCount = Number(link.open_count ?? 0);
                        const stepInfo = getEffectiveStepInfo(link);

                        // Valores combinados (pre-llenados por el músico + auto-guardados por el cliente)
                        const mergedEventDate = link.event_date || draft.event_date || null;
                        const mergedStartTime = link.start_time || draft.start_time || null;
                        const mergedEventType = link.event_type || draft.event_type || null;
                        const mergedAddress =
                            link.location_address || draft.location_address || null;
                        const mergedFullname =
                            link.client_fullname || draft.client_fullname || null;
                        const mergedPhone = link.client_phone || draft.client_phone || null;
                        const mergedEmail = link.client_email || draft.client_email || null;
                        const isConfirmedLink = Boolean(
                            link.booking_id || link.status === "completed",
                        );

                        const fieldChecklist = [
                            {
                                key: "date",
                                label: "Fecha y hora",
                                done: Boolean(mergedEventDate && mergedStartTime),
                            },
                            {
                                key: "type",
                                label: "Tipo evento",
                                done: Boolean(mergedEventType),
                            },
                            {
                                key: "address",
                                label: "Ubicación",
                                done: Boolean(mergedAddress),
                            },
                            {
                                key: "name",
                                label: "Nombre",
                                done: Boolean(mergedFullname),
                            },
                            {
                                key: "phone",
                                label: "Celular",
                                done: Boolean(mergedPhone),
                            },
                            {
                                key: "email",
                                label: "Correo",
                                done: Boolean(mergedEmail),
                            },
                            {
                                key: "confirm",
                                label: "Confirmación",
                                done: isConfirmedLink,
                            },
                        ];
                        const completedFieldsCount = fieldChecklist.filter(
                            (f) => f.done,
                        ).length;

                        const whatsappUrl =
                            link.status !== "completed" &&
                            !isExpired &&
                            mergedPhone &&
                            linkUrl
                                ? buildWhatsAppFollowupUrl(
                                      mergedPhone,
                                      mergedFullname,
                                      stepInfo.step,
                                      linkUrl,
                                  )
                                : null;

                        return (
                            <Card
                                key={link.id}
                                className="border border-default-200/70 shadow-soft"
                            >
                                <CardBody className="p-5 flex flex-col gap-3.5 justify-between">
                                    <div className="flex flex-col gap-3.5">
                                        {/* Cabecera: Precio, fuente y estado */}
                                        <div className="flex justify-between items-start gap-2">
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <p className="text-xl font-bold text-primary">
                                                        {formatCurrency(link.price)}
                                                    </p>
                                                    <Chip
                                                        size="sm"
                                                        color={isDirectMode ? "secondary" : "primary"}
                                                        variant="flat"
                                                    >
                                                        {isDirectMode
                                                            ? "Pago directo · Sin pasarela (0 %)"
                                                            : "Con pasarela Chivapp"}
                                                    </Chip>
                                                    {(link.source === "whatsapp_ai" ||
                                                        link.source ===
                                                            "assistant_whatsapp") && (
                                                        <Chip
                                                            size="sm"
                                                            color="success"
                                                            variant="flat"
                                                        >
                                                            IA WhatsApp
                                                        </Chip>
                                                    )}
                                                    {(link.source === "voice_dictation" ||
                                                        link.source ===
                                                            "voice_autocomplete") && (
                                                        <Chip
                                                            size="sm"
                                                            color="secondary"
                                                            variant="flat"
                                                        >
                                                            Dictado IA
                                                        </Chip>
                                                    )}
                                                    {(link.source === "simulator" ||
                                                        link.source ===
                                                            "assistant_simulator") && (
                                                        <Chip
                                                            size="sm"
                                                            color="primary"
                                                            variant="flat"
                                                        >
                                                            Simulador IA
                                                        </Chip>
                                                    )}
                                                </div>
                                                <p className="text-xs text-default-500 mt-1">
                                                    Creado: {formatDateTime(link.created_at)}
                                                </p>
                                            </div>
                                            <Chip
                                                size="sm"
                                                color={
                                                    link.status === "completed"
                                                        ? "success"
                                                        : isExpired
                                                          ? "danger"
                                                          : "warning"
                                                }
                                                variant="flat"
                                            >
                                                {link.status === "completed"
                                                    ? isDirectMode
                                                        ? "Confirmado"
                                                        : "Pagado"
                                                    : isExpired
                                                      ? "Expirado"
                                                      : "Pendiente"}
                                            </Chip>
                                        </div>

                                        {/* Bloque de seguimiento de aperturas y paso actual */}
                                        <div className="rounded-2xl border border-default-200/80 bg-default-50/70 p-3 flex flex-col gap-2.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Chip
                                                    size="sm"
                                                    variant="flat"
                                                    color={openCount > 0 ? "primary" : "default"}
                                                    startContent={
                                                        <Icon
                                                            icon={
                                                                openCount > 0
                                                                    ? "material-symbols:visibility-outline"
                                                                    : "material-symbols:visibility-off-outline"
                                                            }
                                                            width={15}
                                                        />
                                                    }
                                                >
                                                    {openCount === 0
                                                        ? "Sin abrir aún"
                                                        : openCount === 1
                                                          ? "Abierto 1 vez"
                                                          : `Abierto ${openCount} veces`}
                                                </Chip>
                                                <span className="text-[11px] font-semibold text-default-500">
                                                    {completedFieldsCount}/{fieldChecklist.length}{" "}
                                                    campos listos
                                                </span>
                                            </div>

                                            {/* Stepper circular de 2 pasos del embudo */}
                                            <CircularStepper
                                                compact
                                                ariaLabel="Avance del cliente en el enlace de pago"
                                                steps={FUNNEL_STEPS.map((s) => ({
                                                    id: s.step,
                                                    title: s.short,
                                                    state:
                                                        link.status === "completed" ||
                                                        stepInfo.step > s.step
                                                            ? "done"
                                                            : stepInfo.step === s.step &&
                                                                stepInfo.step > 0
                                                              ? "current"
                                                              : "upcoming",
                                                }))}
                                            />

                                            <p className="text-xs font-semibold text-foreground leading-snug">
                                                {stepInfo.headline}
                                            </p>

                                            {link.last_activity_at || link.last_opened_at ? (
                                                <p className="text-[11px] text-default-500">
                                                    Última actividad del cliente:{" "}
                                                    {formatDateTime(
                                                        link.last_activity_at ||
                                                            link.last_opened_at,
                                                    )}
                                                </p>
                                            ) : null}

                                            {/* Chips de campos completados vs faltantes */}
                                            <div className="flex flex-wrap gap-1 pt-0.5">
                                                {fieldChecklist.map((field) => (
                                                    <span
                                                        key={field.key}
                                                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium border ${
                                                            field.done
                                                                ? "border-success/30 bg-success/10 text-success-text"
                                                                : "border-default-200 bg-content1 text-default-500"
                                                        }`}
                                                    >
                                                        <Icon
                                                            icon={
                                                                field.done
                                                                    ? "material-symbols:check-circle"
                                                                    : "material-symbols:radio-button-unchecked"
                                                            }
                                                            width={12}
                                                        />
                                                        {field.label}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Datos guardados (pre-llenados + auto-guardados por el cliente) */}
                                        {(mergedFullname ||
                                            mergedEventType ||
                                            mergedEventDate ||
                                            mergedAddress ||
                                            mergedPhone ||
                                            mergedEmail) && (
                                            <div className="text-xs text-default-600 bg-default-100/60 rounded-xl p-2.5 flex flex-col gap-1">
                                                {(mergedFullname || mergedEventType) && (
                                                    <p className="font-semibold text-foreground truncate">
                                                        {[mergedFullname, mergedEventType]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </p>
                                                )}
                                                {(mergedEventDate || mergedStartTime) && (
                                                    <p className="truncate">
                                                        📅{" "}
                                                        {[
                                                            mergedEventDate ? formatPeruDate(mergedEventDate) : null,
                                                            mergedStartTime ? formatClock(mergedStartTime) : null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" a las ")}
                                                    </p>
                                                )}
                                                {mergedAddress && (
                                                    <p className="truncate">
                                                        📍 {mergedAddress}
                                                    </p>
                                                )}
                                                {(mergedPhone || mergedEmail) && (
                                                    <p className="truncate text-default-500">
                                                        {[mergedPhone, mergedEmail]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-2 pt-1">
                                        <div className="bg-default-50 rounded-xl p-2.5 flex items-center justify-between border border-default-100">
                                            <div className="truncate text-xs font-medium mr-2">
                                                {linkUrl}
                                            </div>
                                            <Button
                                                isIconOnly
                                                aria-label="Copiar enlace de pago"
                                                size="sm"
                                                color="default"
                                                variant="flat"
                                                onPress={async () => {
                                                    try {
                                                        await navigator.clipboard.writeText(
                                                            linkUrl,
                                                        );
                                                        addToast({
                                                            title: "Enlace copiado",
                                                            color: "success",
                                                        });
                                                    } catch {
                                                        addToast({
                                                            title: "No se pudo copiar automáticamente",
                                                            description:
                                                                "Selecciona y copia el enlace manualmente.",
                                                            color: "warning",
                                                        });
                                                    }
                                                }}
                                                isDisabled={link.status !== "active" || isExpired}
                                            >
                                                <Icon icon="lucide:copy" width={16} />
                                            </Button>
                                        </div>

                                        <div className="flex flex-wrap gap-2">
                                            {whatsappUrl ? (
                                                <Button
                                                    as="a"
                                                    href={whatsappUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    color="success"
                                                    variant="flat"
                                                    size="sm"
                                                    radius="lg"
                                                    className="flex-1 font-semibold"
                                                    startContent={
                                                        <Icon
                                                            icon="mdi:whatsapp"
                                                            width={17}
                                                        />
                                                    }
                                                >
                                                    Seguimiento WhatsApp
                                                </Button>
                                            ) : null}

                                            {isExpired && link.status !== "completed" ? (
                                                <Button
                                                    size="sm"
                                                    color="warning"
                                                    variant="flat"
                                                    radius="lg"
                                                    className="flex-1 font-semibold"
                                                    isLoading={renewingToken === link.token}
                                                    onPress={() =>
                                                        void handleRenewLink(link.token)
                                                    }
                                                    startContent={
                                                        <Icon
                                                            icon="material-symbols:autorenew"
                                                            width={17}
                                                        />
                                                    }
                                                >
                                                    Reactivar 24 h
                                                </Button>
                                            ) : null}

                                            {link.status === "active" && !isExpired ? (
                                                <Button
                                                    size="sm"
                                                    color={isDirectMode ? "primary" : "secondary"}
                                                    variant="flat"
                                                    radius="lg"
                                                    className="h-auto min-h-11 w-full whitespace-normal py-2 font-semibold"
                                                    isLoading={switchingToken === link.token}
                                                    onPress={() =>
                                                        void handleSwitchLinkMode(
                                                            link.token,
                                                            isDirectMode ? "platform" : "direct",
                                                        )
                                                    }
                                                    startContent={
                                                        <Icon
                                                            icon={
                                                                isDirectMode
                                                                    ? "material-symbols:shield-lock-outline"
                                                                    : "material-symbols:draw-outline"
                                                            }
                                                            width={16}
                                                        />
                                                    }
                                                >
                                                    {isDirectMode
                                                        ? "Activar cobro con pasarela Chivapp"
                                                        : "¿Ya te pagó por fuera? Cambiar a solo datos y firma (0 %)"}
                                                </Button>
                                            ) : null}

                                            {link.status === "completed" && link.booking_id && (
                                                <Button
                                                    as="a"
                                                    href={`/musician/bookings/${link.booking_id}`}
                                                    color="primary"
                                                    variant="flat"
                                                    size="sm"
                                                    radius="lg"
                                                    className="w-full font-semibold"
                                                    startContent={
                                                        <Icon icon="lucide:arrow-right" />
                                                    }
                                                >
                                                    Ver reserva
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                </CardBody>
                            </Card>
                        );
                    })}
                </div>
            )}
            {confirmDialog}
        </div>
    );
}
