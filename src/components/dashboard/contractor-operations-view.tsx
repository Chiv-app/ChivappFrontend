"use client";

import LoadFailed from "@/components/ui/load-failed";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { DashboardModuleHeader } from "@/components/dashboard/dashboard-module-header";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    BOOKING_STATUS_LABELS,
    PAYMENT_STATUS_LABELS,
    formatBookingDate,
    formatCurrency,
} from "@/lib/booking-labels";
import { getContractorOperations } from "@/lib/payments";
import type {
    BookingStatus,
    ContractorOperationItem,
    ContractorOperationsSummary,
    PaymentStatus,
} from "@/types/api";

type ViewTab = "all" | "action" | "money" | "disputes";

const STATUS_LABELS: Record<string, string> = {
    pending_me: "Tu turno",
    pending_other: "En espera",
    done: "Listo",
    settled: "Liquidado",
    rejected: "Rechazado",
    cancelled: "Cancelado",
};

const STATUS_COLORS: Record<
    string,
    "default" | "primary" | "secondary" | "success" | "warning" | "danger"
> = {
    pending_me: "warning",
    pending_other: "secondary",
    done: "success",
    settled: "success",
    rejected: "danger",
    cancelled: "default",
};

const KIND_ICONS: Record<string, string> = {
    awaiting_quote: "material-symbols:hourglass-top",
    quote_review: "material-symbols:request-quote",
    contract_sign: "material-symbols:contract-edit",
    payment_review: "material-symbols:hourglass-top",
    payment_full: "material-symbols:payments",
    payment_out: "material-symbols:payments",
    change_pending: "material-symbols:edit-location",
    event_active: "material-symbols:celebration",
    finalize: "material-symbols:check-circle",
    dispute: "material-symbols:gavel",
    refund: "material-symbols:undo",
};

function emptySummary(): ContractorOperationsSummary {
    return {
        currency: "PEN",
        total_out: 0,
        total_in: 0,
        net_out: 0,
        total_quoted: 0,
        total_released: 0,
        total_retained: 0,
        total_pending: 0,
        pending_me_count: 0,
        pending_other_count: 0,
        dispute_count: 0,
        bookings_active: 0,
        bookings_completed: 0,
        bookings_cancelled: 0,
        items: [],
    };
}

function normalizeSummary(
    data: ContractorOperationsSummary,
): ContractorOperationsSummary {
    return {
        ...emptySummary(),
        ...data,
        items: Array.isArray(data.items) ? data.items : [],
        pending_me_count: data.pending_me_count ?? 0,
        pending_other_count: data.pending_other_count ?? 0,
        dispute_count: data.dispute_count ?? 0,
        total_out: data.total_out ?? 0,
        total_in: data.total_in ?? 0,
        net_out: data.net_out ?? 0,
        total_quoted: data.total_quoted ?? 0,
        total_released: data.total_released ?? 0,
        total_retained: data.total_retained ?? 0,
        total_pending: data.total_pending ?? 0,
    };
}

function matchesTab(item: ContractorOperationItem, tab: ViewTab): boolean {
    if (tab === "all") return true;
    if (tab === "action") {
        if (item.source === "payment") return false;
        return item.status === "pending_me" || item.status === "pending_other";
    }
    if (tab === "money") {
        // Un intento sin cobrar no tiene signo, pero sigue siendo un movimiento que el cliente busca aquí.
        return item.direction === "out" || item.direction === "in" || item.source === "payment";
    }
    if (tab === "disputes") return item.kind === "dispute" || item.kind === "refund";
    return true;
}

function formatSignedAmount(
    amount: number | null | undefined,
    direction: string,
): string | null {
    if (amount == null) return null;
    const formatted = formatCurrency(amount);
    if (direction === "in") return `+ ${formatted}`;
    if (direction === "out") return `− ${formatted}`;
    return formatted;
}

function paymentStatusLabel(status: PaymentStatus): string {
    return PAYMENT_STATUS_LABELS[status] || status;
}

function getIconTone(item: ContractorOperationItem) {
    if (item.status === "pending_me") return "bg-warning/15 text-warning-text";
    if (item.kind === "dispute") return "bg-danger/10 text-danger-text";
    if (item.direction === "in") return "bg-success/10 text-success-text";
    return "bg-primary/10 text-primary-text";
}

function OperationDetailContent({ item }: { item: ContractorOperationItem }) {
    const bookingStatus = item.booking_status as BookingStatus;
    const icon = KIND_ICONS[item.kind] || "material-symbols:receipt-long";
    const signed = formatSignedAmount(item.amount, item.direction);

    return (
        <div className="flex flex-col gap-5">
            {/* Cabecera */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-default-200/70">
                <div className="flex items-start gap-3.5 min-w-0">
                    <div
                        className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${getIconTone(item)}`}
                    >
                        <Icon icon={icon} width={24} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <Chip
                                size="sm"
                                variant="flat"
                                color={STATUS_COLORS[item.status] || "default"}
                            >
                                {STATUS_LABELS[item.status] || item.status}
                            </Chip>
                            {item.payment_status ? (
                                <Chip size="sm" variant="flat">
                                    {paymentStatusLabel(item.payment_status)}
                                </Chip>
                            ) : null}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-1.5 break-words">
                            {item.title}
                        </h2>
                        {item.subtitle ? (
                            <p className="text-xs sm:text-sm text-default-600 mt-1">
                                {item.subtitle}
                            </p>
                        ) : null}
                    </div>
                </div>

                {signed ? (
                    <div className="flex flex-col items-start sm:items-end shrink-0">
                        <span className="text-xs text-default-500">
                            {item.direction === "in"
                                ? "Reembolso / ingreso"
                                : "Monto de operación"}
                        </span>
                        <span
                            className={`text-2xl font-extrabold tabular-nums mt-0.5 ${
                                item.direction === "in"
                                    ? "text-success-text"
                                    : "text-foreground"
                            }`}
                        >
                            {signed}
                        </span>
                    </div>
                ) : null}
            </div>

            {/* Datos de la reserva asociada */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-default-200/80 bg-default-50/40 p-4">
                    <p className="text-xs font-medium text-default-500">Evento</p>
                    <p className="text-sm font-bold text-foreground mt-0.5">
                        {item.event_type}
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                        {item.event_date
                            ? formatBookingDate(item.event_date)
                            : "Fecha por confirmar"}
                        {item.location_city ? ` · ${item.location_city}` : ""}
                    </p>
                </div>

                <div className="rounded-2xl border border-default-200/80 bg-default-50/40 p-4">
                    <p className="text-xs font-medium text-default-500">
                        Músico / Agrupación
                    </p>
                    <p className="text-sm font-bold text-foreground mt-0.5">
                        {item.musician_stage_name || "Músico en Chivapp"}
                    </p>
                    <p className="text-xs text-default-500 mt-1">
                        Estado de reserva:{" "}
                        <span className="font-semibold text-foreground">
                            {BOOKING_STATUS_LABELS[bookingStatus] ??
                                item.booking_status}
                        </span>
                    </p>
                </div>
            </div>

            {/* Acción principal */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-default-200/70">
                <Button
                    as={Link}
                    href={`/contractor/bookings?id=${item.booking_id}`}
                    color="primary"
                    radius="full"
                    className="font-bold shadow-soft px-5"
                    endContent={<Icon icon="lucide:arrow-right" width={16} />}
                >
                    {item.cta_label || "Abrir reserva"}
                </Button>
            </div>
        </div>
    );
}

export default function ContractorOperationsView() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialUrlId = searchParams.get("id");

    const [summary, setSummary] =
        useState<ContractorOperationsSummary>(emptySummary());
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [tab, setTab] = useState<ViewTab>("all");
    const [query, setQuery] = useState("");
    const [selectedId, setSelectedId] = useState<string | null>(initialUrlId);
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
    const autoOpenedDeepLinkRef = useRef(false);

    useEffect(() => {
        if (
            !autoOpenedDeepLinkRef.current &&
            initialUrlId &&
            !isLoading &&
            summary.items.some((item) => item.id === initialUrlId)
        ) {
            autoOpenedDeepLinkRef.current = true;
            let cancelled = false;
            void Promise.resolve().then(() => {
                if (cancelled) return;
                setSelectedId(initialUrlId);
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                    setIsMobileSheetOpen(true);
                }
            });
            return () => {
                cancelled = true;
            };
        }
    }, [initialUrlId, isLoading, summary.items]);

    const load = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const data = await getContractorOperations();
            setSummary(normalizeSummary(data));
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Intenta de nuevo más tarde.";
            setLoadError(message);
            addToast({
                title: "No se pudieron cargar las operaciones",
                description: message,
                color: "danger",
            });
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void Promise.resolve().then(() => load());
    }, [load]);

    const counts = useMemo(() => {
        const all = summary.items.length;
        const action = summary.items.filter((i) => matchesTab(i, "action")).length;
        const money = summary.items.filter((i) => matchesTab(i, "money")).length;
        const disputes = summary.items.filter((i) =>
            matchesTab(i, "disputes"),
        ).length;
        return { all, action, money, disputes };
    }, [summary.items]);

    const filteredItems = useMemo(() => {
        const q = query.trim().toLowerCase();
        return summary.items.filter((item) => {
            if (!matchesTab(item, tab)) return false;
            if (!q) return true;
            const haystack = [
                item.title,
                item.subtitle,
                item.event_type,
                item.musician_stage_name,
                item.location_city,
                STATUS_LABELS[item.status],
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [summary.items, tab, query]);

    function handleSelectItem(id: string | null) {
        setSelectedId(id);
        if (typeof window !== "undefined") {
            const nextUrl = id
                ? `${pathname}?id=${encodeURIComponent(id)}`
                : pathname;
            window.history.replaceState(null, "", nextUrl);
        }
    }

    const activeSelectedItem = useMemo(() => {
        const targetId = selectedId ?? initialUrlId;
        if (!targetId) return null;
        return (
            filteredItems.find((i) => i.id === targetId) ??
            summary.items.find((i) => i.id === targetId) ??
            null
        );
    }, [filteredItems, summary.items, selectedId, initialUrlId]);

    const kpiFilters: Array<{
        key: ViewTab;
        label: string;
        count: number;
        dotClass?: string;
        activeClass: string;
    }> = [
        {
            key: "all",
            label: "Todas",
            count: counts.all,
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "action",
            label: "Por atender",
            count: counts.action,
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "money",
            label: "Dinero",
            count: counts.money,
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
        },
        {
            key: "disputes",
            label: "Reclamos",
            count: counts.disputes,
            dotClass: "bg-danger",
            activeClass:
                "bg-danger/15 border-danger/40 text-foreground shadow-xs",
        },
    ];

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-14 rounded-2xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            </div>
        );
    }

    if (loadError && summary.items.length === 0) {
        return (
            <div className="flex w-full flex-col gap-4">
                <DashboardModuleHeader title="Pagos y reembolsos" />
                <LoadFailed title="No se pudieron cargar tus pagos" message={loadError} onRetry={() => void load()} />
            </div>
        );
    }

    return (
        <div className="w-full flex flex-col gap-4">
            <DashboardModuleHeader
                title="Pagos y reembolsos"
                actions={
                    <Button
                        as={Link}
                        href="/contractor/bookings"
                        variant="bordered"
                        radius="full"
                        className="font-semibold border-default-300 shrink-0"
                        startContent={
                            <Icon
                                icon="material-symbols:event-available"
                                width={18}
                            />
                        }
                    >
                        <span className="hidden sm:inline">Ir a reservas</span>
                        <span className="sm:hidden">Reservas</span>
                    </Button>
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            No se pudieron cargar las operaciones
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        radius="full"
                        onPress={() => void load()}
                    >
                        Reintentar
                    </Button>
                </div>
            ) : null}

            {/* Barra única interactiva de filtros y KPI financiero */}
            <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-4">
                    <div
                        role="group"
                        aria-label="Filtrar operaciones por categoría"
                        className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                    >
                        {kpiFilters.map((item) => {
                            const isSelected = tab === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() =>
                                        setTab((prev) =>
                                            prev === item.key &&
                                            item.key !== "all"
                                                ? "all"
                                                : item.key,
                                        )
                                    }
                                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                                        isSelected
                                            ? item.activeClass
                                            : "border-default-200/70 sm:border-transparent bg-default-100/60 sm:bg-transparent hover:bg-default-100 text-default-700"
                                    }`}
                                >
                                    {item.dotClass ? (
                                        <span
                                            aria-hidden="true"
                                            className={`size-2 rounded-full shrink-0 ${item.dotClass}`}
                                        />
                                    ) : null}
                                    <span className="font-medium whitespace-nowrap">
                                        {item.label}
                                    </span>
                                    <span
                                        className={`font-extrabold tabular-nums ${
                                            isSelected && item.key === "all"
                                                ? "text-primary-foreground"
                                                : "text-foreground"
                                        }`}
                                    >
                                        {item.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 border-default-200/60 pt-2 sm:pt-0 px-1 sm:px-0 text-xs sm:text-sm">
                        {summary.total_retained > 0 ? (
                            <span className="text-default-500">
                                Protegido:{" "}
                                <strong className="text-foreground tabular-nums">
                                    {formatCurrency(summary.total_retained)}
                                </strong>
                            </span>
                        ) : null}
                        <div className="flex items-center gap-1.5">
                            <span className="text-default-600 font-medium">
                                Neto pagado:
                            </span>
                            <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                                {formatCurrency(summary.net_out)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Layout Maestro-Detalle */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                {/* Columna Izquierda */}
                <div className="flex flex-col gap-3 min-w-0">
                    <search aria-label="Buscar operaciones">
                        <Input
                            aria-label="Buscar por operación, músico o evento"
                            value={query}
                            onValueChange={setQuery}
                            placeholder="Buscar por operación, músico o evento..."
                            variant="bordered"
                            radius="full"
                            size="sm"
                            classNames={{
                                inputWrapper:
                                    "bg-content1 border-default-200/80 shadow-xs",
                            }}
                            startContent={
                                <Icon
                                    icon="material-symbols:search"
                                    width={18}
                                    className="text-default-400"
                                />
                            }
                        />
                    </search>

                    {filteredItems.length === 0 ? (
                        <Card className="border border-default-200/70 shadow-soft rounded-2xl">
                            <CardBody className="gap-3 p-8 text-center">
                                <Icon
                                    icon="material-symbols:task-alt"
                                    width={34}
                                    className="mx-auto text-default-400"
                                />
                                <p className="font-semibold text-foreground text-sm">
                                    No hay operaciones en esta vista
                                </p>
                                <p className="text-xs text-default-500">
                                    Cuando tengas cotizaciones, pagos o reclamos aparecerán aquí.
                                </p>
                            </CardBody>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {filteredItems.map((item) => {
                                const icon =
                                    KIND_ICONS[item.kind] ||
                                    "material-symbols:receipt-long";
                                const signed = formatSignedAmount(
                                    item.amount,
                                    item.direction,
                                );
                                const isSelected =
                                    activeSelectedItem?.id === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            handleSelectItem(item.id);
                                            if (
                                                typeof window !== "undefined" &&
                                                window.innerWidth < 1024
                                            ) {
                                                setIsMobileSheetOpen(true);
                                            }
                                        }}
                                        className={`w-full text-left rounded-2xl border p-3.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                                            isSelected
                                                ? "border-primary bg-primary/5 shadow-soft ring-1 ring-primary/30"
                                                : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div
                                                className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${getIconTone(item)}`}
                                            >
                                                <Icon icon={icon} width={18} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <p className="font-bold text-sm text-foreground truncate">
                                                        {item.title}
                                                    </p>
                                                    <Chip
                                                        size="sm"
                                                        variant="flat"
                                                        color={
                                                            STATUS_COLORS[
                                                                item.status
                                                            ] || "default"
                                                        }
                                                        className="shrink-0 h-5 text-[11px]"
                                                    >
                                                        {STATUS_LABELS[
                                                            item.status
                                                        ] || item.status}
                                                    </Chip>
                                                </div>
                                                <p className="text-xs text-default-500 truncate mt-0.5">
                                                    {item.event_type}
                                                    {item.musician_stage_name
                                                        ? ` · ${item.musician_stage_name}`
                                                        : ""}
                                                </p>
                                                <div className="flex items-center justify-between gap-2 mt-2 text-xs">
                                                    <span className="text-default-500 truncate">
                                                        {item.event_date
                                                            ? formatBookingDate(
                                                                  item.event_date,
                                                              )
                                                            : "—"}
                                                    </span>
                                                    {signed ? (
                                                        <span
                                                            className={`font-extrabold tabular-nums shrink-0 ${
                                                                item.direction ===
                                                                "in"
                                                                    ? "text-success-text"
                                                                    : "text-foreground"
                                                            }`}
                                                        >
                                                            {signed}
                                                        </span>
                                                    ) : null}
                                                </div>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Columna Derecha (Desktop) */}
                <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)] max-h-[calc(100dvh-var(--app-navbar-height)-2rem)] overflow-y-auto overscroll-contain rounded-3xl">
                    {activeSelectedItem ? (
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                <OperationDetailContent
                                    item={activeSelectedItem}
                                />
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="border border-dashed border-default-300/80 bg-content1/80 shadow-soft rounded-3xl">
                            <CardBody className="flex flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                                <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                    <Icon
                                        icon="material-symbols:receipt-long-outline"
                                        width={28}
                                        aria-hidden="true"
                                    />
                                </div>
                                <div className="space-y-1.5 max-w-sm">
                                    <h2 className="text-base font-bold text-foreground">
                                        Selecciona una operación para ver su detalle
                                    </h2>
                                    <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                        Haz clic en cualquier actividad de la lista para revisar el estado del pago, cotización o reclamo e ir directamente a la reserva.
                                    </p>
                                </div>
                                <Button
                                    as={Link}
                                    href="/musicians"
                                    color="primary"
                                    radius="full"
                                    className="font-bold shadow-soft px-5"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:add"
                                            width={18}
                                        />
                                    }
                                >
                                    Nueva reserva
                                </Button>
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>

            {/* Bottom Sheet (Mobile) */}
            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar detalle" />}
                isOpen={isMobileSheetOpen && Boolean(activeSelectedItem)}
                onOpenChange={setIsMobileSheetOpen}
                size="2xl"
                scrollBehavior="inside"
                placement="bottom"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalBody className="p-5">
                        {activeSelectedItem ? (
                            <OperationDetailContent item={activeSelectedItem} />
                        ) : null}
                    </ModalBody>
                </ModalContent>
            </Modal>
        </div>
    );
}
