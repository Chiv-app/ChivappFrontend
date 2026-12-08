"use client";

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
import {
    DashboardModuleHeader,
    EQUIPO_SUB_NAV,
} from "@/components/dashboard/dashboard-module-header";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    formatBookingDate,
    formatCurrency,
    getBookingStatusLabel,
} from "@/lib/booking-labels";
import {
    listMemberSettlements,
    markBookingMemberPayoutPaid,
    upsertBookingMemberPayouts,
} from "@/lib/ensemble-members";
import { useAuth } from "@/contexts/auth-context";
import { useProfileVerification } from "@/hooks/use-profile-verification";
import type {
    BookingStatus,
    MemberSettlementBookingOut,
} from "@/types/api";

type FilterKey = "all" | "pending" | "ready" | "paid";

function PayoutDetailContent({
    row,
    amounts,
    savingId,
    onAmountChange,
    onSplitEqual,
    onSaveRow,
    onMarkPaid,
}: {
    row: MemberSettlementBookingOut;
    amounts: Record<string, string>;
    savingId: string | null;
    onAmountChange: (memberId: string, value: string) => void;
    onSplitEqual: (row: MemberSettlementBookingOut) => void;
    onSaveRow: (row: MemberSettlementBookingOut, lock: boolean) => void;
    onMarkPaid: (bookingId: string, payoutId: string) => void;
}) {
    const statusLabel = getBookingStatusLabel(
        row.status as BookingStatus,
        "musician",
    );
    const isSaving = savingId === row.booking_id;

    return (
        <div className="flex flex-col gap-5">
            {/* Header del evento */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-default-200/70">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip size="sm" variant="flat">
                            {statusLabel}
                        </Chip>
                        {row.can_pay ? (
                            <Chip size="sm" color="success" variant="flat">
                                Puedes pagar
                            </Chip>
                        ) : !row.has_contractor_review ? (
                            <Chip size="sm" color="warning" variant="flat">
                                Falta reseña al contratista
                            </Chip>
                        ) : (
                            <Chip size="sm" variant="flat">
                                Aún no habilitado
                            </Chip>
                        )}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-1.5">
                        {row.event_type}
                    </h2>
                    <p className="text-xs sm:text-sm text-default-500 mt-0.5">
                        {formatBookingDate(row.event_date)}
                        {row.location_city ? ` · ${row.location_city}` : ""}
                    </p>
                </div>
                <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                    <span className="text-xs text-default-500">Tope del evento</span>
                    <span className="text-xl font-extrabold text-foreground tabular-nums">
                        {formatCurrency(Number(row.price_agreed || 0))}
                    </span>
                    <Button
                        as={Link}
                        href={`/musician/bookings?id=${row.booking_id}`}
                        size="sm"
                        variant="bordered"
                        radius="full"
                        className="font-semibold border-default-300 mt-1"
                        endContent={
                            <Icon icon="lucide:arrow-up-right" width={14} />
                        }
                    >
                        Ver reserva
                    </Button>
                </div>
            </div>

            {/* Resumen económico del reparto */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-default-200/80 bg-default-50/50 p-3.5 text-xs sm:text-sm">
                <div>
                    <p className="text-default-500">Asignado</p>
                    <p className="font-bold text-foreground tabular-nums mt-0.5">
                        {formatCurrency(Number(row.total_assigned || 0))}
                    </p>
                </div>
                <div>
                    <p className="text-default-500">Pendiente</p>
                    <p className="font-bold text-warning-text tabular-nums mt-0.5">
                        {formatCurrency(Number(row.total_pending || 0))}
                    </p>
                </div>
                <div>
                    <p className="text-default-500">Pagado</p>
                    <p className="font-bold text-success-text tabular-nums mt-0.5">
                        {formatCurrency(Number(row.total_paid || 0))}
                    </p>
                </div>
            </div>

            {/* Lista de integrantes y montos */}
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                        A quién pagar ({row.members.length})
                    </p>
                    {row.can_pay ? (
                        <Button
                            size="sm"
                            variant="flat"
                            color="primary"
                            radius="full"
                            className="font-semibold"
                            onPress={() => onSplitEqual(row)}
                        >
                            Dividir monto total
                        </Button>
                    ) : null}
                </div>

                {row.members.map((member) => (
                    <div
                        key={member.ensemble_member_id}
                        className="flex flex-col sm:flex-row sm:items-end gap-3 rounded-2xl border border-default-200/80 bg-default-50/30 p-3.5"
                    >
                        <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">
                                {member.member_fullname}
                            </p>
                            <p className="text-xs text-default-500 truncate">
                                {member.member_email}
                            </p>
                            <Chip
                                size="sm"
                                variant="flat"
                                className="mt-1.5"
                                color={
                                    member.payout_status === "paid"
                                        ? "success"
                                        : member.payout_status === "locked"
                                          ? "secondary"
                                          : "default"
                                }
                            >
                                {member.payout_status === "paid"
                                    ? "Pagado"
                                    : member.payout_status === "locked"
                                      ? "Confirmado"
                                      : member.payout_status
                                        ? "Borrador"
                                        : "Sin monto"}
                            </Chip>
                        </div>
                        <Input
                            type="number"
                            label="Monto"
                            labelPlacement="outside"
                            placeholder="0.00"
                            variant="bordered"
                            radius="lg"
                            size="sm"
                            className="sm:w-36"
                            isDisabled={
                                !row.can_pay || member.payout_status === "paid"
                            }
                            value={amounts[member.ensemble_member_id] ?? ""}
                            onValueChange={(value) =>
                                onAmountChange(member.ensemble_member_id, value)
                            }
                            startContent={
                                <span className="text-default-400 text-xs">
                                    S/
                                </span>
                            }
                        />
                        {row.can_pay &&
                        member.payout_id &&
                        member.payout_status === "locked" ? (
                            <Button
                                size="sm"
                                color="success"
                                variant="flat"
                                radius="full"
                                className="font-semibold shrink-0"
                                isLoading={isSaving}
                                onPress={() =>
                                    onMarkPaid(row.booking_id, member.payout_id!)
                                }
                            >
                                Marcar pagado
                            </Button>
                        ) : null}
                    </div>
                ))}
            </div>

            {/* Acciones inferiores */}
            {row.can_pay ? (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-default-200/70">
                    <Button
                        variant="light"
                        radius="full"
                        className="font-semibold text-default-700"
                        isLoading={isSaving}
                        onPress={() => onSaveRow(row, false)}
                    >
                        Guardar borrador
                    </Button>
                    <Button
                        color="primary"
                        radius="full"
                        className="font-bold shadow-soft px-5"
                        isLoading={isSaving}
                        onPress={() => onSaveRow(row, true)}
                    >
                        Confirmar reparto
                    </Button>
                </div>
            ) : (
                <p className="text-xs sm:text-sm text-default-500 pt-2 border-t border-default-200/70">
                    {row.has_contractor_review
                        ? "Cuando el show entre en fase de evento o cierre, podrás confirmar y pagar el reparto aquí."
                        : "Deja tu reseña al contratista en el detalle de la reserva para habilitar el reparto."}
                </p>
            )}
        </div>
    );
}

export default function MusicianPayoutsView() {
    const { user } = useAuth();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialUrlBookingId = searchParams.get("id");

    const { isVerified: profileIsVerified, isLoading: isVerificationLoading } =
        useProfileVerification("musician", true, user?.is_verified);

    const [rows, setRows] = useState<MemberSettlementBookingOut[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [filter, setFilter] = useState<FilterKey>("all");
    const [query, setQuery] = useState("");
    const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
        initialUrlBookingId,
    );
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
    const autoOpenedDeepLinkRef = useRef(false);

    useEffect(() => {
        if (
            !autoOpenedDeepLinkRef.current &&
            initialUrlBookingId &&
            rows.some((r) => r.booking_id === initialUrlBookingId)
        ) {
            autoOpenedDeepLinkRef.current = true;
            let cancelled = false;
            void Promise.resolve().then(() => {
                if (cancelled) return;
                setSelectedBookingId(initialUrlBookingId);
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                    setIsMobileSheetOpen(true);
                }
            });
            return () => {
                cancelled = true;
            };
        }
    }, [initialUrlBookingId, rows]);
    const [amounts, setAmounts] = useState<
        Record<string, Record<string, string>>
    >({});
    const [savingId, setSavingId] = useState<string | null>(null);

    const refresh = useCallback(async (onlyBookingId?: string) => {
        const data = await listMemberSettlements();
        setRows(data);
        setLoadError(null);
        setIsLoading(false);
        setAmounts((prev) => {
            const next: Record<string, Record<string, string>> = { ...prev };
            for (const row of data) {
                if (
                    onlyBookingId &&
                    row.booking_id !== onlyBookingId &&
                    prev[row.booking_id]
                ) {
                    continue;
                }
                const rowAmounts: Record<string, string> = {};
                for (const member of row.members) {
                    rowAmounts[member.ensemble_member_id] = String(
                        member.amount ?? "",
                    );
                }
                next[row.booking_id] = rowAmounts;
            }
            return next;
        });
    }, []);

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) setIsLoading(true);
            return refresh()
                .catch((error) => {
                    if (cancelled) return;
                    const message =
                        error instanceof Error
                            ? error.message
                            : "Intenta de nuevo más tarde.";
                    setLoadError(message);
                    addToast({
                        title: "No se pudieron cargar los pagos",
                        description: message,
                        color: "danger",
                    });
                })
                .finally(() => {
                    if (!cancelled) setIsLoading(false);
                });
        });
        return () => {
            cancelled = true;
        };
    }, [refresh]);

    const stats = useMemo(() => {
        let pendingAmount = 0;
        let pendingCount = 0;
        let readyCount = 0;
        let paidCount = 0;
        for (const row of rows) {
            const pending = Number(row.total_pending || 0) > 0;
            const allPaid =
                row.members.length > 0 &&
                row.members.every((m) => m.payout_status === "paid");
            pendingAmount += Number(row.total_pending || 0);
            if (pending || !allPaid) pendingCount += 1;
            if (row.can_pay && pending) readyCount += 1;
            if (allPaid) paidCount += 1;
        }
        return {
            pendingAmount,
            pendingCount,
            readyCount,
            paidCount,
            total: rows.length,
        };
    }, [rows]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return rows.filter((row) => {
            const pending = Number(row.total_pending) > 0;
            const allPaid =
                row.members.length > 0 &&
                row.members.every((m) => m.payout_status === "paid");
            if (filter === "pending" && !(pending || !allPaid)) return false;
            if (filter === "ready" && !(row.can_pay && pending)) return false;
            if (filter === "paid" && !allPaid) return false;

            if (!q) return true;
            const haystack = [
                row.event_type,
                row.location_city,
                ...row.members.map((m) => m.member_fullname),
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [rows, filter, query]);

    function handleSelectRow(bookingId: string | null) {
        setSelectedBookingId(bookingId);
        if (typeof window !== "undefined") {
            const nextUrl = bookingId
                ? `${pathname}?id=${encodeURIComponent(bookingId)}`
                : pathname;
            window.history.replaceState(null, "", nextUrl);
        }
    }

    const activeSelectedRow = useMemo(() => {
        const targetId = selectedBookingId ?? initialUrlBookingId;
        if (!targetId) return null;
        return (
            filtered.find((r) => r.booking_id === targetId) ??
            rows.find((r) => r.booking_id === targetId) ??
            null
        );
    }, [filtered, rows, selectedBookingId, initialUrlBookingId]);

    if (!isVerificationLoading && !profileIsVerified) {
        return (
            <div className="flex flex-col gap-6 w-full">
                <DashboardModuleHeader
                    title="Reparto por evento"
                    subNav={EQUIPO_SUB_NAV}
                    subNavAriaLabel="Secciones de Equipo"
                />
                <Card className="border border-warning-200 bg-warning-50/50 shadow-soft rounded-3xl">
                    <CardBody className="gap-3 p-10 text-center items-center justify-center">
                        <div className="w-16 h-16 bg-warning-100 text-warning-600 rounded-full flex items-center justify-center mb-2">
                            <Icon
                                icon="material-symbols:payments-outline-rounded"
                                width={36}
                            />
                        </div>
                        <h3 className="text-xl font-bold">
                            Verificación requerida
                        </h3>
                        <p className="text-sm sm:text-base text-default-600 max-w-lg">
                            Para poder gestionar y recibir cobros de la plataforma, necesitas completar tu perfil de músico al 100% y ser validado por nuestro equipo.
                        </p>
                        <Button
                            as={Link}
                            href="/musician/profile"
                            color="warning"
                            variant="flat"
                            radius="full"
                            size="lg"
                            className="mt-4 font-semibold"
                        >
                            Completar mi perfil
                        </Button>
                    </CardBody>
                </Card>
            </div>
        );
    }

    async function saveRow(row: MemberSettlementBookingOut, lock: boolean) {
        const items = row.members.map((member) => ({
            ensemble_member_id: member.ensemble_member_id,
            amount: Number(
                amounts[row.booking_id]?.[member.ensemble_member_id] || 0,
            ),
        }));
        const priceCap = Number(row.price_agreed || 0);
        const total = items.reduce((sum, item) => sum + item.amount, 0);
        if (priceCap > 0 && total > priceCap + 0.001) {
            addToast({
                title: "Excede el precio del evento",
                description: `El reparto (S/ ${total.toFixed(2)}) no puede superar ${formatCurrency(priceCap)}.`,
                color: "warning",
            });
            return;
        }
        setSavingId(row.booking_id);
        try {
            await upsertBookingMemberPayouts(row.booking_id, items, lock);
            await refresh(row.booking_id);
            addToast({
                title: lock ? "Reparto confirmado" : "Borrador guardado",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo guardar",
                description:
                    error instanceof Error
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setSavingId(null);
        }
    }

    async function markPaid(bookingId: string, payoutId: string) {
        setSavingId(bookingId);
        try {
            await markBookingMemberPayoutPaid(bookingId, payoutId);
            await refresh(bookingId);
            addToast({ title: "Marcado como pagado", color: "success" });
        } catch (error) {
            addToast({
                title: "No se pudo marcar",
                description:
                    error instanceof Error
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setSavingId(null);
        }
    }

    function splitEqual(row: MemberSettlementBookingOut) {
        const total = Number(row.price_agreed || 0);
        if (!total || row.members.length === 0) return;
        const unpaidMembers = row.members.filter(
            (member) => member.payout_status !== "paid",
        );
        if (unpaidMembers.length === 0) return;

        const paidCents = row.members.reduce(
            (sum, member) =>
                member.payout_status === "paid"
                    ? sum + Math.round(Number(member.amount || 0) * 100)
                    : sum,
            0,
        );
        const remainingCents = Math.max(0, Math.round(total * 100) - paidCents);
        const baseCents = Math.floor(remainingCents / unpaidMembers.length);
        const remainderCents = remainingCents - baseCents * unpaidMembers.length;

        setAmounts((prev) => {
            const bookingAmounts: Record<string, string> = {
                ...(prev[row.booking_id] ?? {}),
            };
            unpaidMembers.forEach((member, index) => {
                const cents = baseCents + (index === 0 ? remainderCents : 0);
                bookingAmounts[member.ensemble_member_id] = (
                    cents / 100
                ).toFixed(2);
            });
            return { ...prev, [row.booking_id]: bookingAmounts };
        });
    }

    const kpiFilters: Array<{
        key: FilterKey;
        label: string;
        count: number;
        dotClass?: string;
        activeClass: string;
    }> = [
        {
            key: "all",
            label: "Todos",
            count: stats.total,
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "pending",
            label: "Pendientes",
            count: stats.pendingCount,
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "ready",
            label: "Listos para pagar",
            count: stats.readyCount,
            dotClass: "bg-primary",
            activeClass:
                "bg-primary/15 border-primary/40 text-foreground shadow-xs",
        },
        {
            key: "paid",
            label: "Pagados",
            count: stats.paidCount,
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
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

    return (
        <div className="w-full flex flex-col gap-4">
            <DashboardModuleHeader
                title="Reparto por evento"
                subNav={EQUIPO_SUB_NAV}
                subNavAriaLabel="Secciones de Equipo"
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            No se pudieron cargar los repartos
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        radius="full"
                        onPress={() => {
                            setIsLoading(true);
                            void refresh().catch((err) => {
                                setLoadError(
                                    err instanceof Error
                                        ? err.message
                                        : "Intenta de nuevo.",
                                );
                                setIsLoading(false);
                            });
                        }}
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
                        aria-label="Filtrar repartos por estado"
                        className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                    >
                        {kpiFilters.map((item) => {
                            const isSelected = filter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() =>
                                        setFilter((prev) =>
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

                    <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 border-default-200/60 pt-2 sm:pt-0 px-1 sm:px-0 text-xs sm:text-sm">
                        <span className="text-default-600 font-medium">
                            Por repartir:
                        </span>
                        <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                            {formatCurrency(stats.pendingAmount)}
                        </span>
                    </div>
                </div>
            </div>

            {/* Layout Maestro-Detalle */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                {/* Columna Izquierda */}
                <div className="flex flex-col gap-3 min-w-0">
                    <search aria-label="Buscar eventos de reparto">
                        <Input
                            aria-label="Buscar por evento, ciudad o integrante"
                            value={query}
                            onValueChange={setQuery}
                            placeholder="Buscar por evento, ciudad o integrante..."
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

                    {filtered.length === 0 ? (
                        <Card className="border border-default-200/70 shadow-soft rounded-2xl">
                            <CardBody className="gap-3 p-8 text-center">
                                <Icon
                                    icon="material-symbols:payments"
                                    width={34}
                                    className="mx-auto text-default-400"
                                />
                                <p className="font-semibold text-foreground text-sm">
                                    No hay repartos en esta vista
                                </p>
                                <p className="text-xs text-default-500">
                                    Cuando asocies integrantes a una reserva y avances el show, aparecerán aquí.
                                </p>
                            </CardBody>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {filtered.map((row) => {
                                const isSelected =
                                    activeSelectedRow?.booking_id ===
                                    row.booking_id;
                                const allPaid =
                                    row.members.length > 0 &&
                                    row.members.every(
                                        (m) => m.payout_status === "paid",
                                    );
                                return (
                                    <button
                                        key={row.booking_id}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            handleSelectRow(row.booking_id);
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
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="font-bold text-sm text-foreground truncate">
                                                    {row.event_type}
                                                </p>
                                                <p className="text-xs text-default-500 truncate mt-0.5">
                                                    {formatBookingDate(
                                                        row.event_date,
                                                    )}
                                                    {row.location_city
                                                        ? ` · ${row.location_city}`
                                                        : ""}
                                                </p>
                                            </div>
                                            <Chip
                                                size="sm"
                                                variant="flat"
                                                color={
                                                    allPaid
                                                        ? "success"
                                                        : row.can_pay
                                                          ? "primary"
                                                          : "warning"
                                                }
                                                className="shrink-0 h-5 text-[11px]"
                                            >
                                                {allPaid
                                                    ? "Pagado"
                                                    : row.can_pay
                                                      ? "Listo"
                                                      : "Pendiente"}
                                            </Chip>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-default-200/60 text-xs">
                                            <span className="text-default-500">
                                                {row.members.length}{" "}
                                                {row.members.length === 1
                                                    ? "integrante"
                                                    : "integrantes"}
                                            </span>
                                            <span className="font-extrabold text-foreground tabular-nums">
                                                {formatCurrency(
                                                    Number(row.price_agreed || 0),
                                                )}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Columna Derecha (Desktop) */}
                <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)]">
                    {activeSelectedRow ? (
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                <PayoutDetailContent
                                    row={activeSelectedRow}
                                    amounts={
                                        amounts[activeSelectedRow.booking_id] ??
                                        {}
                                    }
                                    savingId={savingId}
                                    onAmountChange={(memberId, value) =>
                                        setAmounts((prev) => ({
                                            ...prev,
                                            [activeSelectedRow.booking_id]: {
                                                ...(prev[
                                                    activeSelectedRow.booking_id
                                                ] ?? {}),
                                                [memberId]: value,
                                            },
                                        }))
                                    }
                                    onSplitEqual={splitEqual}
                                    onSaveRow={saveRow}
                                    onMarkPaid={markPaid}
                                />
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="border border-dashed border-default-300/80 bg-content1/80 shadow-soft rounded-3xl">
                            <CardBody className="flex flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                                <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                    <Icon
                                        icon="material-symbols:account-balance-wallet-outline"
                                        width={28}
                                        aria-hidden="true"
                                    />
                                </div>
                                <div className="space-y-1.5 max-w-sm">
                                    <h2 className="text-base font-bold text-foreground">
                                        Selecciona un evento para gestionar el reparto
                                    </h2>
                                    <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                        Haz clic en cualquier show de la lista para definir cuánto le corresponde a cada integrante y marcar los pagos realizados.
                                    </p>
                                </div>
                                <Button
                                    as={Link}
                                    href="/musician/bookings"
                                    color="primary"
                                    variant="flat"
                                    radius="full"
                                    className="font-semibold px-5"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:event-upcoming-rounded"
                                            width={18}
                                        />
                                    }
                                >
                                    Ir a reservas
                                </Button>
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>

            {/* Bottom Sheet (Mobile) */}
            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar reparto" />}
                isOpen={isMobileSheetOpen && Boolean(activeSelectedRow)}
                onOpenChange={setIsMobileSheetOpen}
                size="2xl"
                scrollBehavior="inside"
                placement="bottom"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalBody className="p-5">
                        {activeSelectedRow ? (
                            <PayoutDetailContent
                                row={activeSelectedRow}
                                amounts={
                                    amounts[activeSelectedRow.booking_id] ?? {}
                                }
                                savingId={savingId}
                                onAmountChange={(memberId, value) =>
                                    setAmounts((prev) => ({
                                        ...prev,
                                        [activeSelectedRow.booking_id]: {
                                            ...(prev[
                                                activeSelectedRow.booking_id
                                            ] ?? {}),
                                            [memberId]: value,
                                        },
                                    }))
                                }
                                onSplitEqual={splitEqual}
                                onSaveRow={saveRow}
                                onMarkPaid={markPaid}
                            />
                        ) : null}
                    </ModalBody>
                </ModalContent>
            </Modal>
        </div>
    );
}
