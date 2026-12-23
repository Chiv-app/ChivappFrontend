"use client";

import { useEffect, useMemo, useState } from "react";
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
    Pagination,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import CircularStepper, {
    type CircularStepItem,
} from "@/components/ui/circular-stepper";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    DashboardModuleHeader,
    FINANZAS_SUB_NAV,
} from "@/components/dashboard/dashboard-module-header";
import { useAuth } from "@/contexts/auth-context";
import { useProfileVerification } from "@/hooks/use-profile-verification";
import {
    BOOKING_STATUS_LABELS,
    PAYMENT_STATUS_LABELS,
    PAYMENT_TYPE_LABELS,
    formatBookingDate,
    formatCurrency,
} from "@/lib/booking-labels";
import { formatDateTime, getRemainingCountdown } from "@/lib/date-utils";
import { listMyMemberIncome } from "@/lib/ensemble-members";
import { getMusicianEarnings, requestPayout } from "@/lib/payments";
import {
    MusicianPayoutHistory,
    PAYOUT_ACCOUNT_HREF,
    PayoutConfirmModal,
} from "@/components/dashboard/musician-payout-request";
import type {
    BookingStatus,
    MusicianDebtItem,
    MusicianEarningsItem,
    MusicianEarningsSummary,
    MyMemberIncomeItem,
    MyMemberIncomeSummary,
} from "@/types/api";

type DebtFilter = "all" | "payable" | "custody" | "disputed" | "refund" | "settled";
type PaymentFilter = "all" | "retained" | "released" | "initiated";
type MainTab = "debts" | "payments" | "member";

const PAGE_SIZE = 10;

function emptySummary(): MusicianEarningsSummary {
    return {
        currency: "PEN",
        total_quoted: 0,
        total_released: 0,
        total_retained: 0,
        total_pending: 0,
        total_app_debt: 0,
        total_disputed: 0,
        total_retained_active: 0,
        bookings_active: 0,
        bookings_completed: 0,
        bookings_cancelled: 0,
        items: [],
        debts: [],
    };
}

function emptyMemberIncome(): MyMemberIncomeSummary {
    return {
        currency: "PEN",
        total_assigned: 0,
        total_pending: 0,
        total_paid: 0,
        items: [],
    };
}

function capitalizeFirst(text?: string | null): string {
    const trimmed = text?.trim();
    if (!trimmed) return "";
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatEventTitle(eventType?: string | null): string {
    return capitalizeFirst(eventType) || "Evento";
}

function formatCityName(city?: string | null): string | null {
    const trimmed = city?.trim();
    if (!trimmed) return null;
    return trimmed
        .split(/\s+/)
        .map((word) =>
            word.length > 2
                ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
                : word.toLowerCase(),
        )
        .join(" ");
}

function formatBookingCodeFromId(bookingId: string, eventDate?: string): string {
    const year = eventDate?.slice(0, 4) || "2026";
    const shortId = bookingId.replace(/-/g, "").slice(0, 4).toUpperCase();
    return `#CHV-${year}-${shortId}`;
}

export function isDirectDebtItem(item: MusicianDebtItem): boolean {
    return (
        item.retained_total <= 0 &&
        item.released_total <= 0 &&
        item.admin_musician_amount == null &&
        item.debt_state !== "refund_review" &&
        !item.complaint_status &&
        (item.price_agreed ?? 0) > 0
    );
}

export function resolveDebtDisplayAmount(item: MusicianDebtItem): number {
    if (isDirectDebtItem(item)) {
        return Number(item.price_agreed ?? 0);
    }
    if (item.debt_state === "refund_review") {
        // Solo lo que le quedará; lo que vuelve al cliente se muestra aparte.
        return Number(item.retained_total);
    }
    if (item.debt_state === "settled") {
        return Number(
            item.admin_musician_amount ??
                (item.released_total > 0
                    ? item.released_total
                    : item.price_agreed ?? 0),
        );
    }
    return Number(
        item.retained_total ||
            item.released_total ||
            item.price_agreed ||
            0,
    );
}

function getDebtStateMeta(item: MusicianDebtItem): {
    label: string;
    color: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
    badgeClass: string;
} {
    if (isDirectDebtItem(item)) {
        return {
            label: "Cobro directo",
            color: "secondary",
            badgeClass: "bg-secondary/15 text-secondary border-secondary/30",
        };
    }
    switch (item.debt_state) {
        case "payable":
            return {
                label: "Disponible retiro",
                color: "primary",
                badgeClass: "bg-primary/15 text-primary-text border-primary/30",
            };
        case "awaiting_reviews":
            return {
                label: "En plazo de reclamo (24 h)",
                color: "warning",
                badgeClass: "bg-warning/20 text-warning-text border-warning/35",
            };
        case "refund_review":
            return {
                label: "Reembolso en revisión",
                color: "warning",
                badgeClass: "bg-warning/20 text-warning-text border-warning/35",
            };
        case "disputed":
            return {
                label: "En disputa",
                color: "danger",
                badgeClass: "bg-danger/15 text-danger-text border-danger/30",
            };
        case "awaiting_admin":
            return {
                label: "En revisión de Chivapp",
                color: "warning",
                badgeClass: "bg-warning/20 text-warning-text border-warning/35",
            };
        case "needs_attention":
            return {
                label: "Requiere atención",
                color: "danger",
                badgeClass: "bg-danger/15 text-danger-text border-danger/30",
            };
        case "refund_pending_transfer":
            return {
                label: "Devolución pendiente",
                color: "warning",
                badgeClass: "bg-warning/20 text-warning-text border-warning/35",
            };
        case "refund_pending_validation":
            return {
                label: "Validando devolución",
                color: "secondary",
                badgeClass: "bg-secondary/15 text-secondary border-secondary/30",
            };
        case "none":
            return {
                label: "Sin saldo",
                color: "default",
                badgeClass: "bg-default-100 text-default-700 border-default-200",
            };
        case "settled":
            return {
                label: "Transferido",
                color: "success",
                badgeClass: "bg-success/15 text-success-text border-success/30",
            };
        case "in_progress":
            return {
                label: "En custodia",
                color: "warning",
                badgeClass: "bg-warning/15 text-warning-text border-warning/30",
            };
        default:
            return {
                label: "En revisión",
                color: "default",
                badgeClass: "bg-default-100 text-default-700 border-default-200",
            };
    }
}

function getTransactionStatusMeta(status: string): {
    shortLabel: string;
    detailLabel: string;
    explanation: string;
    color: "default" | "primary" | "secondary" | "success" | "warning" | "danger";
    badgeClass: string;
    icon: string;
    iconBoxClass: string;
} {
    switch (status) {
        case "released":
            return {
                shortLabel: "Transferido",
                detailLabel: "Transferido a tu cuenta",
                explanation:
                    "Monto ya liquidado y depositado por Chivapp en tu cuenta registrada.",
                color: "success",
                badgeClass: "bg-success/15 text-success-text border-success/30",
                icon: "material-symbols:account-balance-outline",
                iconBoxClass: "bg-success/15 text-success-text",
            };
        case "retained":
            return {
                shortLabel: "En custodia",
                detailLabel: "En custodia de Chivapp",
                explanation:
                    "Pago aprobado del cliente y protegido por Chivapp hasta finalizar el evento.",
                color: "warning",
                badgeClass: "bg-warning/20 text-warning-text border-warning/35",
                icon: "material-symbols:shield-lock-outline",
                iconBoxClass: "bg-warning/20 text-warning-text",
            };
        case "initiated":
            return {
                shortLabel: "Sin acreditar",
                detailLabel: "Pago sin acreditar",
                explanation:
                    "El cliente empezó a pagar en Mercado Pago, pero el pago aún no se completa. Todavía no es dinero tuyo.",
                color: "default",
                badgeClass: "bg-default-100 text-default-600 border-default-300/80",
                icon: "material-symbols:hourglass-empty",
                iconBoxClass: "bg-default-100 text-default-500",
            };
        case "refunded":
            return {
                shortLabel: "Reembolsado",
                detailLabel: "Reembolsado al cliente",
                explanation:
                    "Transacción devuelta al contratista según la liquidación o cancelación.",
                color: "danger",
                badgeClass: "bg-danger/15 text-danger-text border-danger/30",
                icon: "material-symbols:undo",
                iconBoxClass: "bg-danger/15 text-danger-text",
            };
        default:
            return {
                shortLabel: PAYMENT_STATUS_LABELS[status] || status,
                detailLabel: PAYMENT_STATUS_LABELS[status] || status,
                explanation: "Movimiento registrado en la pasarela de pagos.",
                color: "default",
                badgeClass: "bg-default-100 text-default-700 border-default-200",
                icon: "material-symbols:receipt-long-outline",
                iconBoxClass: "bg-primary/15 text-primary-text",
            };
    }
}

const MEMBER_PAYOUT_LABEL: Record<string, string> = {
    draft: "Borrador",
    locked: "Confirmado",
    paid: "Pagado",
};

export default function MusicianEarningsView() {
    const { user } = useAuth();
    const { isVerified } = useProfileVerification(
        "musician",
        !!user && user.role === "musician",
        user?.is_verified ?? false,
    );
    const isEnsembleMember = Boolean(user?.is_ensemble_member);

    const [summary, setSummary] = useState<MusicianEarningsSummary>(
        emptySummary(),
    );
    const [memberIncome, setMemberIncome] = useState<MyMemberIncomeSummary>(
        emptyMemberIncome(),
    );
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reloadTick, setReloadTick] = useState(0);
    const [isRequestingPayout, setIsRequestingPayout] = useState(false);

    const [mainTab, setMainTab] = useState<MainTab>("debts");
    const [debtFilter, setDebtFilter] = useState<DebtFilter>("all");
    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);

    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialUrlId = searchParams.get("id");

    const [selectedDebtBookingId, setSelectedDebtBookingId] = useState<
        string | null
    >(initialUrlId);
    const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
        initialUrlId,
    );
    const [selectedMemberPayoutId, setSelectedMemberPayoutId] = useState<
        string | null
    >(initialUrlId);
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

    function syncUrlId(id: string | null) {
        if (typeof window !== "undefined") {
            const nextUrl = id
                ? `${pathname}?id=${encodeURIComponent(id)}`
                : pathname;
            window.history.replaceState(null, "", nextUrl);
        }
    }

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) {
                setIsLoading(true);
                setLoadError(null);
            }
        });

        const tasks: Promise<void>[] = [];

        if (isVerified) {
            tasks.push(
                getMusicianEarnings()
                    .then((data) => {
                        if (!cancelled) setSummary(data);
                    })
                    .catch((error) => {
                        if (cancelled) return;
                        const msg =
                            error instanceof Error
                                ? error.message
                                : "Intenta de nuevo más tarde.";
                        setLoadError(msg);
                        addToast({
                            title: "No se pudieron cargar los ingresos",
                            description: msg,
                            color: "danger",
                        });
                        setSummary(emptySummary());
                    }),
            );
        }

        if (isEnsembleMember) {
            tasks.push(
                listMyMemberIncome()
                    .then((data) => {
                        if (!cancelled) setMemberIncome(data);
                    })
                    .catch((error) => {
                        if (cancelled) return;
                        const msg =
                            error instanceof Error
                                ? error.message
                                : "Intenta de nuevo más tarde.";
                        setLoadError(msg);
                        addToast({
                            title: "No se pudieron cargar tus ingresos de integrante",
                            description: msg,
                            color: "danger",
                        });
                        setMemberIncome(emptyMemberIncome());
                    }),
            );
        }

        Promise.all(tasks).finally(() => {
            if (!cancelled) setIsLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [isVerified, isEnsembleMember, reloadTick]);

    useEffect(() => {
        if (!isVerified && isEnsembleMember) {
            setTimeout(() => setMainTab("member"), 0);
            return;
        }
        if (isVerified) setTimeout(() => setMainTab("debts"), 0);
    }, [isVerified, isEnsembleMember]);

    const [isConfirmingPayout, setIsConfirmingPayout] = useState(false);
    const payoutDestination = summary.payout_destination ?? null;

    const handleRequestPayout = async () => {
        try {
            setIsRequestingPayout(true);
            const created = await requestPayout();
            setSummary((prev) => ({
                ...prev,
                pending_payout_request: created,
            }));
            setIsConfirmingPayout(false);
            addToast({
                title: "Retiro pedido",
                description: `Te transferiremos ${formatCurrency(created.amount)}${created.destination ? ` a ${created.destination}` : ""} y te avisaremos.`,
                color: "success",
            });
            try {
                const data = await getMusicianEarnings();
                setSummary(data);
            } catch {
                // Keep optimistic state if secondary refresh fails
            }
        } catch (error) {
            addToast({
                title: "No se pudo pedir el retiro",
                description:
                    error instanceof Error ? error.message : "Error desconocido",
                color: "danger",
            });
        } finally {
            setIsRequestingPayout(false);
        }
    };

    const allDebts = useMemo(() => {
        return (summary.debts ?? []).filter(
            (item) =>
                item.debt_state !== "in_progress" ||
                item.retained_total > 0 ||
                isDirectDebtItem(item),
        );
    }, [summary.debts]);

    const debtStats = useMemo(() => {
        let payableCount = 0;
        let custodyCount = 0;
        let disputedCount = 0;
        let refundCount = 0;
        let settledCount = 0;
        let directTotalAmount = 0;
        let custodyAmount = 0;

        for (const item of allDebts) {
            if (isDirectDebtItem(item)) {
                settledCount += 1;
                if (item.booking_status !== "cancelled") {
                    directTotalAmount += Number(item.price_agreed ?? 0);
                }
                continue;
            }
            if (item.debt_state === "payable") {
                payableCount += 1;
            } else if (
                item.debt_state === "in_progress" ||
                item.debt_state === "awaiting_reviews"
            ) {
                custodyCount += 1;
                custodyAmount += Number(item.retained_total || 0);
            } else if (
                item.debt_state === "disputed" ||
                item.debt_state === "awaiting_admin"
            ) {
                disputedCount += 1;
            } else if (item.debt_state === "refund_review") {
                refundCount += 1;
            } else if (item.debt_state === "settled") {
                settledCount += 1;
            }
        }

        return {
            totalCount: allDebts.length,
            payableCount,
            custodyCount,
            disputedCount,
            refundCount,
            settledCount,
            directTotalAmount,
            custodyAmount:
                custodyAmount || Number(summary.total_retained_active ?? 0),
        };
    }, [allDebts, summary.total_retained_active]);

    const filteredDebts = useMemo(() => {
        const q = query.trim().toLowerCase();
        return allDebts.filter((item) => {
            if (debtFilter === "payable" && item.debt_state !== "payable") {
                return false;
            }
            if (
                debtFilter === "custody" &&
                item.debt_state !== "in_progress" &&
                item.debt_state !== "awaiting_reviews"
            ) {
                return false;
            }
            if (
                debtFilter === "disputed" &&
                item.debt_state !== "disputed" &&
                item.debt_state !== "awaiting_admin"
            ) {
                return false;
            }
            if (debtFilter === "refund" && item.debt_state !== "refund_review") {
                return false;
            }
            if (debtFilter === "settled" && item.debt_state !== "settled") {
                return false;
            }
            if (!q) return true;
            const isDirect = isDirectDebtItem(item);
            const haystack = [
                item.event_type,
                item.location_city,
                formatBookingDate(item.event_date),
                formatBookingCodeFromId(item.booking_id, item.event_date),
                isDirect ? "contrata directa directo" : "custodia chivapp pasarela",
                getDebtStateMeta(item).label,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [allDebts, debtFilter, query]);

    const visiblePayments = useMemo(() => {
        const rawPayments = summary.items ?? [];
        const accreditedBookingIds = new Set(
            rawPayments
                .filter(
                    (p) =>
                        (p.status === "retained" || p.status === "released") &&
                        (p.payment_type || "").toLowerCase() !== "refund",
                )
                .map((p) => p.booking_id),
        );
        return rawPayments.filter((item) => {
            const isRefund = (item.payment_type || "").toLowerCase() === "refund";
            if (isRefund) return false;
            if (item.status === "failed") return false;
            if (
                item.status === "initiated" &&
                (accreditedBookingIds.has(item.booking_id) ||
                    item.booking_status === "completed" ||
                    item.booking_status === "cancelled")
            ) {
                return false;
            }
            return (
                item.status === "retained" ||
                item.status === "released" ||
                item.status === "initiated"
            );
        });
    }, [summary.items]);

    const filteredPayments = useMemo(() => {
        const q = query.trim().toLowerCase();
        return visiblePayments.filter((item) => {
            if (paymentFilter !== "all" && item.status !== paymentFilter) {
                return false;
            }
            if (!q) return true;
            const haystack = [
                item.event_type,
                item.location_city,
                formatBookingDate(item.event_date),
                PAYMENT_STATUS_LABELS[item.status] || item.status,
                PAYMENT_TYPE_LABELS[item.payment_type || ""] || item.payment_type,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [visiblePayments, paymentFilter, query]);

    const filteredMemberItems = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = memberIncome.items ?? [];
        if (!q) return list;
        return list.filter((item) => {
            const haystack = [
                item.event_type,
                item.location_city,
                item.leader_name,
                formatBookingDate(item.event_date),
                MEMBER_PAYOUT_LABEL[item.status] || item.status,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [memberIncome.items, query]);

    const currentListLength =
        mainTab === "debts"
            ? filteredDebts.length
            : mainTab === "payments"
              ? filteredPayments.length
              : filteredMemberItems.length;

    const totalPages = Math.max(1, Math.ceil(currentListLength / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);

    const pagedDebts = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filteredDebts.slice(start, start + PAGE_SIZE);
    }, [filteredDebts, currentPage]);

    const pagedPayments = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filteredPayments.slice(start, start + PAGE_SIZE);
    }, [filteredPayments, currentPage]);

    const pagedMemberItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filteredMemberItems.slice(start, start + PAGE_SIZE);
    }, [filteredMemberItems, currentPage]);

    const activeSelectedDebt = useMemo(() => {
        if (!selectedDebtBookingId) return null;
        return (
            filteredDebts.find(
                (d) => d.booking_id === selectedDebtBookingId,
            ) ?? null
        );
    }, [filteredDebts, selectedDebtBookingId]);

    const activeSelectedPayment = useMemo(() => {
        if (!selectedPaymentId) return null;
        return (
            filteredPayments.find(
                (p) => p.payment_id === selectedPaymentId,
            ) ?? null
        );
    }, [filteredPayments, selectedPaymentId]);

    const activeSelectedMemberItem = useMemo(() => {
        if (!selectedMemberPayoutId) return null;
        return (
            filteredMemberItems.find(
                (m) => m.payout_id === selectedMemberPayoutId,
            ) ?? null
        );
    }, [filteredMemberItems, selectedMemberPayoutId]);

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-14 rounded-2xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            </div>
        );
    }

    const showPlatform = isVerified;
    const showMember = isEnsembleMember;

    const mainTabItems: Array<{
        key: MainTab;
        label: string;
        count: number;
        icon: string;
    }> = [
        ...(showPlatform
            ? [
                  {
                      key: "debts" as MainTab,
                      label: "Por show",
                      count: allDebts.length,
                      icon: "material-symbols:event-available-outline",
                  },
                  {
                      key: "payments" as MainTab,
                      label: "Transacciones",
                      count: visiblePayments.length,
                      icon: "material-symbols:receipt-long-outline",
                  },
              ]
            : []),
        ...(showMember
            ? [
                  {
                      key: "member" as MainTab,
                      label: "Integrante",
                      count: (memberIncome.items ?? []).length,
                      icon: "material-symbols:groups-outline",
                  },
              ]
            : []),
    ];

    const debtKpiFilters: Array<{
        key: DebtFilter;
        label: string;
        badgeText: string;
        dotClass?: string;
        activeClass: string;
    }> = [
        {
            key: "all",
            label: "Todos",
            badgeText: String(debtStats.totalCount),
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "payable",
            label: "Disponible retiro",
            badgeText: formatCurrency(summary.total_app_debt ?? 0),
            dotClass: "bg-primary",
            activeClass:
                "bg-primary/15 border-primary/40 text-foreground shadow-xs",
        },
        {
            key: "custody",
            label: "En custodia",
            badgeText: formatCurrency(debtStats.custodyAmount),
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "disputed",
            label: "En disputa",
            badgeText: formatCurrency(summary.total_disputed ?? 0),
            dotClass: "bg-danger",
            activeClass:
                "bg-danger/15 border-danger/40 text-foreground shadow-xs",
        },
        ...(debtStats.refundCount > 0
            ? [
                  {
                      key: "refund" as DebtFilter,
                      label: "Reembolso en revisión",
                      badgeText: String(debtStats.refundCount),
                      dotClass: "bg-warning",
                      activeClass:
                          "bg-warning/15 border-warning/40 text-foreground shadow-xs",
                  },
              ]
            : []),
        {
            key: "settled",
            label: "Cobrados",
            badgeText: String(debtStats.settledCount),
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
        },
    ];

    const paymentKpiFilters: Array<{
        key: PaymentFilter;
        label: string;
        count: number;
        dotClass?: string;
        activeClass: string;
    }> = [
        {
            key: "all",
            label: "Todas",
            count: visiblePayments.length,
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "retained",
            label: "En custodia",
            count: visiblePayments.filter((i) => i.status === "retained")
                .length,
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "released",
            label: "Transferidas",
            count: visiblePayments.filter((i) => i.status === "released")
                .length,
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
        },
        {
            key: "initiated",
            label: "Sin acreditar",
            count: visiblePayments.filter((i) => i.status === "initiated")
                .length,
            dotClass: "bg-default-400",
            activeClass:
                "bg-default-200/70 border-default-400 text-foreground shadow-xs",
        },
    ];

    return (
        <div className="w-full flex flex-col gap-4">
            {/* 1. Cabecera compacta simétrica a Reservas */}
            <DashboardModuleHeader
                title="Ingresos"
                subNav={FINANZAS_SUB_NAV}
                subNavAriaLabel="Secciones de Finanzas"
                actions={
                    <>
                        {showPlatform && (summary.total_app_debt ?? 0) > 0 ? (
                            summary.pending_payout_request ? (
                                <Chip
                                    color="success"
                                    variant="flat"
                                    size="md"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:check-circle"
                                            width={16}
                                        />
                                    }
                                    className="px-3 font-semibold"
                                >
                                    Retiro en proceso (
                                    {formatCurrency(
                                        summary.pending_payout_request.amount,
                                    )}
                                    )
                                </Chip>
                            ) : payoutDestination == null ? (
                                <Button
                                    as={Link}
                                    href={PAYOUT_ACCOUNT_HREF}
                                    color="primary"
                                    radius="full"
                                    className="min-h-11 font-bold shadow-soft"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:add-card-outline"
                                            width={18}
                                        />
                                    }
                                >
                                    Agregar cuenta de cobro
                                </Button>
                            ) : (
                                <Button
                                    color="primary"
                                    radius="full"
                                    className="min-h-11 font-bold shadow-soft"
                                    isLoading={isRequestingPayout}
                                    onPress={() => setIsConfirmingPayout(true)}
                                    startContent={
                                        !isRequestingPayout ? (
                                            <Icon
                                                icon="material-symbols:payments-outline"
                                                width={18}
                                            />
                                        ) : undefined
                                    }
                                >
                                    Pedir retiro (
                                    {formatCurrency(
                                        summary.total_app_debt ?? 0,
                                    )}
                                    )
                                </Button>
                            )
                        ) : null}
                        <Button
                            as={Link}
                            href="/musician/bookings"
                            variant="flat"
                            radius="full"
                            className="font-semibold"
                            startContent={
                                <Icon
                                    icon="material-symbols:calendar-month"
                                    width={18}
                                />
                            }
                        >
                            Ir a reservas
                        </Button>
                    </>
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            Error al cargar tus ingresos
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        onPress={() => setReloadTick((n) => n + 1)}
                    >
                        Reintentar
                    </Button>
                </div>
            ) : null}

            {showPlatform &&
            !loadError &&
            payoutDestination == null &&
            (summary.total_app_debt ?? 0) > 0 ? (
                <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4">
                    <Icon
                        icon="material-symbols:account-balance-wallet-outline"
                        width={20}
                        className="mt-0.5 shrink-0 text-warning-text"
                        aria-hidden="true"
                    />
                    <p className="text-sm text-default-700">
                        <strong>
                            Tienes {formatCurrency(summary.total_app_debt ?? 0)} listos.
                        </strong>{" "}
                        Para pedir tu retiro, primero{" "}
                        <Link
                            href={PAYOUT_ACCOUNT_HREF}
                            className="font-semibold text-primary-text underline"
                        >
                            agrega tu Yape, Plin o cuenta bancaria
                        </Link>
                        .
                    </p>
                </div>
            ) : null}

            {showPlatform && (summary.total_chargeback_debt ?? 0) > 0 ? (
                <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 flex items-start gap-3">
                    <Icon
                        icon="material-symbols:warning"
                        width={20}
                        className="text-warning-text shrink-0 mt-0.5"
                    />
                    <div className="text-sm text-default-700">
                        <p className="font-semibold text-warning-text">
                            Saldo por descontar:{" "}
                            {formatCurrency(summary.total_chargeback_debt ?? 0)}
                        </p>
                        <p className="text-xs text-default-600 mt-0.5">
                            Mercado Pago revirtió un cobro después de que te
                            pagamos ese show. Se descuenta solo de tu próximo
                            retiro.
                        </p>
                    </div>
                </div>
            ) : null}

            {/* 2. Barra única de filtros de estado y KPIs financieros (sin filas repetidas) */}
            {showPlatform && mainTab === "debts" ? (
                <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-4">
                        <div
                            role="group"
                            aria-label="Filtrar liquidación por show según estado"
                            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                        >
                            {debtKpiFilters.map((item) => {
                                const isSelected = debtFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            setDebtFilter((prev) =>
                                                prev === item.key &&
                                                item.key !== "all"
                                                    ? "all"
                                                    : item.key,
                                            );
                                            setPage(1);
                                        }}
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
                                            {item.badgeText}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 border-t lg:border-t-0 border-default-200/60 pt-2 lg:pt-0 px-1 lg:px-0 text-xs sm:text-sm">
                            <div className="inline-flex items-center gap-1.5">
                                <span className="text-default-600 font-medium">
                                    Cobrado en app:
                                </span>
                                <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                                    {formatCurrency(summary.total_released)}
                                </span>
                            </div>
                            {debtStats.directTotalAmount > 0 ? (
                                <div className="inline-flex items-center gap-1.5 pl-3 border-l border-default-200/80">
                                    <span className="text-default-600 font-medium">
                                        Ingresos directos:
                                    </span>
                                    <span className="font-extrabold text-success-text text-sm sm:text-base tabular-nums">
                                        {formatCurrency(
                                            debtStats.directTotalAmount,
                                        )}
                                    </span>
                                </div>
                            ) : null}
                        </div>
                    </div>
                </div>
            ) : null}

            {showPlatform && mainTab === "debts" ? (
                <MusicianPayoutHistory items={summary.payout_history ?? []} />
            ) : null}

            {showPlatform && mainTab === "payments" ? (
                <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-4">
                        <div
                            role="group"
                            aria-label="Filtrar transacciones por estado"
                            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                        >
                            {paymentKpiFilters.map((item) => {
                                const isSelected = paymentFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            setPaymentFilter((prev) =>
                                                prev === item.key &&
                                                item.key !== "all"
                                                    ? "all"
                                                    : item.key,
                                            );
                                            setPage(1);
                                        }}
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
                                Total transferido:
                            </span>
                            <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                                {formatCurrency(summary.total_released)}
                            </span>
                        </div>
                    </div>
                </div>
            ) : null}

            {showMember && mainTab === "member" ? (
                <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
                            <span className="inline-flex items-center gap-2">
                                <span className="size-2 rounded-full bg-secondary" />
                                <span className="text-default-600 font-medium">
                                    Asignado:
                                </span>
                                <strong className="font-extrabold text-foreground tabular-nums">
                                    {formatCurrency(
                                        Number(memberIncome.total_assigned || 0),
                                    )}
                                </strong>
                            </span>
                            <span className="inline-flex items-center gap-2">
                                <span className="size-2 rounded-full bg-warning" />
                                <span className="text-default-600 font-medium">
                                    Pendiente:
                                </span>
                                <strong className="font-extrabold text-foreground tabular-nums">
                                    {formatCurrency(
                                        Number(memberIncome.total_pending || 0),
                                    )}
                                </strong>
                            </span>
                        </div>
                        <div className="inline-flex items-center gap-2">
                            <span className="size-2 rounded-full bg-success" />
                            <span className="text-default-600 font-medium">
                                Pagado por líder:
                            </span>
                            <strong className="font-extrabold text-success-text text-sm sm:text-base tabular-nums">
                                {formatCurrency(
                                    Number(memberIncome.total_paid || 0),
                                )}
                            </strong>
                        </div>
                    </div>
                </div>
            ) : null}

            {!showPlatform && !showMember ? (
                <Card className="border border-default-200/70 shadow-soft">
                    <CardBody className="gap-3 p-10 text-center">
                        <p className="font-semibold">Sin datos de ingresos</p>
                        <p className="text-sm text-default-500">
                            Publica tu perfil o participa como integrante
                            para ver ingresos aquí.
                        </p>
                    </CardBody>
                </Card>
            ) : (
                /* 3. Layout Maestro-Detalle simétrico a Reservas */
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                    {/* Columna Izquierda: Selector compacto + Buscador + Lista compacta */}
                    <div className="flex flex-col gap-3 min-w-0">
                        {mainTabItems.length > 1 ? (
                            <div
                                role="group"
                                aria-label="Cambiar vista de ingresos"
                                className="flex items-center gap-1 overflow-x-auto rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                            >
                                {mainTabItems.map((tab) => {
                                    const active = mainTab === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => {
                                                setMainTab(tab.key);
                                                setPage(1);
                                            }}
                                            className={`flex-1 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                                                active
                                                    ? "bg-primary/15 text-primary-text font-bold"
                                                    : "text-default-600 font-semibold hover:text-foreground hover:bg-default-100/70"
                                            }`}
                                        >
                                            <Icon
                                                icon={tab.icon}
                                                width={15}
                                                aria-hidden="true"
                                            />
                                            <span className="truncate">
                                                {tab.label}
                                            </span>
                                            <span className="tabular-nums">
                                                ({tab.count})
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : null}

                        <search aria-label="Buscar en ingresos">
                            <Input
                                aria-label="Buscar por evento, ciudad o código"
                                value={query}
                                onValueChange={(val) => {
                                    setQuery(val);
                                    setPage(1);
                                }}
                                placeholder="Buscar por evento, ciudad o fecha..."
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

                        {/* Lista Izquierda según pestaña activa */}
                        {mainTab === "debts" ? (
                            filteredDebts.length === 0 ? (
                                <EmptyState
                                    title="No hay presentaciones en este filtro"
                                    description="Cuando finalicen shows o tengas cobros en custodia aparecerán aquí."
                                />
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {pagedDebts.map((item) => {
                                        const isSelected =
                                            activeSelectedDebt?.booking_id ===
                                            item.booking_id;
                                        return (
                                            <DebtCompactListItem
                                                key={item.booking_id}
                                                item={item}
                                                isSelected={isSelected}
                                                onSelect={() => {
                                                    setSelectedDebtBookingId(
                                                        item.booking_id,
                                                    );
                                                    syncUrlId(item.booking_id);
                                                    if (
                                                        typeof window !==
                                                            "undefined" &&
                                                        window.innerWidth < 1024
                                                    ) {
                                                        setIsMobileSheetOpen(
                                                            true,
                                                        );
                                                    }
                                                }}
                                            />
                                        );
                                    })}
                                </div>
                            )
                        ) : null}

                        {mainTab === "payments" ? (
                            filteredPayments.length === 0 ? (
                                <EmptyState
                                    title="Sin transacciones de pasarela"
                                    description="Aquí se listan los cobros procesados mediante Mercado Pago."
                                />
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {pagedPayments.map((item) => {
                                        const isSelected =
                                            activeSelectedPayment?.payment_id ===
                                            item.payment_id;
                                        return (
                                            <PaymentCompactListItem
                                                key={item.payment_id}
                                                item={item}
                                                isSelected={isSelected}
                                                onSelect={() => {
                                                    setSelectedPaymentId(
                                                        item.payment_id,
                                                    );
                                                    syncUrlId(item.payment_id);
                                                    if (
                                                        typeof window !==
                                                            "undefined" &&
                                                        window.innerWidth < 1024
                                                    ) {
                                                        setIsMobileSheetOpen(
                                                            true,
                                                        );
                                                    }
                                                }}
                                            />
                                        );
                                    })}
                                </div>
                            )
                        ) : null}

                        {mainTab === "member" ? (
                            filteredMemberItems.length === 0 ? (
                                <EmptyState
                                    title="Aún no tienes repartos asignados"
                                    description="Cuando el líder confirme el reparto de un evento aparecerá aquí."
                                />
                            ) : (
                                <div className="flex flex-col gap-2">
                                    {pagedMemberItems.map((item) => {
                                        const isSelected =
                                            activeSelectedMemberItem?.payout_id ===
                                            item.payout_id;
                                        return (
                                            <MemberCompactListItem
                                                key={item.payout_id}
                                                item={item}
                                                isSelected={isSelected}
                                                onSelect={() => {
                                                    setSelectedMemberPayoutId(
                                                        item.payout_id,
                                                    );
                                                    syncUrlId(item.payout_id);
                                                    if (
                                                        typeof window !==
                                                            "undefined" &&
                                                        window.innerWidth < 1024
                                                    ) {
                                                        setIsMobileSheetOpen(
                                                            true,
                                                        );
                                                    }
                                                }}
                                            />
                                        );
                                    })}
                                </div>
                            )
                        ) : null}

                        {currentListLength > PAGE_SIZE ? (
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                                <p className="text-xs text-default-500">
                                    Mostrando {(currentPage - 1) * PAGE_SIZE + 1}
                                    –
                                    {Math.min(
                                        currentPage * PAGE_SIZE,
                                        currentListLength,
                                    )}{" "}
                                    de {currentListLength}
                                </p>
                                <Pagination
                                    page={currentPage}
                                    total={totalPages}
                                    onChange={setPage}
                                    showControls
                                    color="primary"
                                    radius="lg"
                                    size="sm"
                                />
                            </div>
                        ) : null}
                    </div>

                    {/* Columna Derecha (Desktop): Panel de Detalle Financiero Persistente */}
                    <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)] max-h-[calc(100dvh-var(--app-navbar-height)-2rem)] overflow-y-auto overscroll-contain rounded-3xl">
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                {mainTab === "debts" && activeSelectedDebt ? (
                                    <DebtFinancialDetailContent
                                        item={activeSelectedDebt}
                                        summary={summary}
                                        isRequestingPayout={isRequestingPayout}
                                        onRequestPayout={() => setIsConfirmingPayout(true)}
                                    />
                                ) : mainTab === "payments" &&
                                  activeSelectedPayment ? (
                                    <PaymentFinancialDetailContent
                                        item={activeSelectedPayment}
                                    />
                                ) : mainTab === "member" &&
                                  activeSelectedMemberItem ? (
                                    <MemberFinancialDetailContent
                                        item={activeSelectedMemberItem}
                                    />
                                ) : (
                                    <div className="flex flex-col items-center justify-center gap-4 px-4 py-12 text-center">
                                        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                            <Icon
                                                icon="material-symbols:payments-outline-rounded"
                                                width={28}
                                                aria-hidden="true"
                                            />
                                        </div>
                                        <div className="space-y-1.5 max-w-sm">
                                            <h2 className="text-base font-bold text-foreground">
                                                Selecciona un registro financiero
                                            </h2>
                                            <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                                Haz clic en cualquier show o transacción de la lista para ver su desglose contable, estado de liquidación y comprobantes.
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </CardBody>
                        </Card>
                    </div>
                </div>
            )}

            {/* Bottom Sheet (Mobile) */}
            <Modal
                isOpen={isMobileSheetOpen}
                onOpenChange={setIsMobileSheetOpen}
                placement="bottom"
                size="2xl"
                scrollBehavior="inside"
                closeButton={
                    <ModalCloseButton aria-label="Cerrar detalle financiero" />
                }
                classNames={{
                    base: "m-0 sm:m-2 rounded-t-3xl sm:rounded-3xl max-h-[90dvh]",
                    wrapper: "items-end sm:items-center",
                    body: "px-4 pb-6 pt-3 overflow-y-auto",
                }}
            >
                <ModalContent>
                    <ModalBody>
                        <div
                            aria-hidden="true"
                            className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-default-300/80"
                        />
                        {mainTab === "debts" && activeSelectedDebt ? (
                            <DebtFinancialDetailContent
                                item={activeSelectedDebt}
                                summary={summary}
                                isRequestingPayout={isRequestingPayout}
                                onRequestPayout={() => setIsConfirmingPayout(true)}
                            />
                        ) : mainTab === "payments" && activeSelectedPayment ? (
                            <PaymentFinancialDetailContent
                                item={activeSelectedPayment}
                            />
                        ) : mainTab === "member" && activeSelectedMemberItem ? (
                            <MemberFinancialDetailContent
                                item={activeSelectedMemberItem}
                            />
                        ) : null}
                    </ModalBody>
                </ModalContent>
            </Modal>
            {payoutDestination ? (
                <PayoutConfirmModal
                    isOpen={isConfirmingPayout}
                    amount={summary.total_app_debt ?? 0}
                    destination={payoutDestination}
                    chargebackDebt={summary.total_chargeback_debt ?? 0}
                    isLoading={isRequestingPayout}
                    onClose={() => setIsConfirmingPayout(false)}
                    onConfirm={handleRequestPayout}
                />
            ) : null}
        </div>
    );
}

function DebtCompactListItem({
    item,
    isSelected,
    onSelect,
}: {
    item: MusicianDebtItem;
    isSelected: boolean;
    onSelect: () => void;
}) {
    const isDirect = isDirectDebtItem(item);
    const amount = resolveDebtDisplayAmount(item);
    const meta = getDebtStateMeta(item);
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));

    const iconBoxClass = isDirect
        ? "bg-secondary/15 text-secondary"
        : item.debt_state === "disputed"
          ? "bg-danger/15 text-danger-text"
          : item.debt_state === "payable"
            ? "bg-primary/15 text-primary-text"
            : item.debt_state === "awaiting_reviews" ||
                item.debt_state === "refund_review" ||
                item.debt_state === "in_progress"
              ? "bg-warning/20 text-warning-text"
              : "bg-success/15 text-success-text";

    return (
        <button
            type="button"
            aria-pressed={isSelected}
            onClick={onSelect}
            className={`w-full text-left rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isSelected
                    ? "border-2 border-primary bg-primary/[0.04] shadow-soft"
                    : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
            }`}
        >
            <div
                className={`flex size-11 items-center justify-center rounded-xl shrink-0 ${iconBoxClass}`}
            >
                <Icon
                    icon={
                        isDirect
                            ? "material-symbols:handshake-outline"
                            : item.debt_state === "disputed"
                              ? "material-symbols:report-outline"
                              : item.debt_state === "settled"
                                ? "material-symbols:account-balance-outline"
                                : "material-symbols:payments-outline"
                    }
                    width={22}
                    aria-hidden="true"
                />
            </div>

            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-sm sm:text-base text-foreground truncate">
                        {formatEventTitle(item.event_type)}
                    </span>
                    {isDirect ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary/15 text-secondary shrink-0">
                            Directa
                        </span>
                    ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary-text shrink-0">
                            App
                        </span>
                    )}
                </div>
                <p className="text-xs text-default-600 truncate">
                    {dateLabel}
                </p>
                <p className="text-[11px] text-default-500 truncate flex items-center gap-1">
                    <Icon
                        icon="material-symbols:location-on-outline"
                        width={13}
                        className="shrink-0 text-default-400"
                        aria-hidden="true"
                    />
                    <span className="truncate">
                        {cityLabel || "Ciudad por definir"}
                    </span>
                </p>
            </div>

            <div className="flex flex-col items-end justify-between gap-1.5 shrink-0 text-right">
                <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
                >
                    {meta.label}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-foreground tabular-nums">
                    {formatCurrency(amount)}
                </span>
            </div>
        </button>
    );
}

function PaymentCompactListItem({
    item,
    isSelected,
    onSelect,
}: {
    item: MusicianEarningsItem;
    isSelected: boolean;
    onSelect: () => void;
}) {
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));
    const txMeta = getTransactionStatusMeta(item.status);

    return (
        <button
            type="button"
            aria-pressed={isSelected}
            onClick={onSelect}
            className={`w-full text-left rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isSelected
                    ? "border-2 border-primary bg-primary/[0.04] shadow-soft"
                    : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
            }`}
        >
            <div
                className={`flex size-11 items-center justify-center rounded-xl shrink-0 ${txMeta.iconBoxClass}`}
            >
                <Icon icon={txMeta.icon} width={21} aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                <span className="font-bold text-sm sm:text-base text-foreground truncate">
                    {formatEventTitle(item.event_type)}
                </span>
                <p className="text-xs text-default-600 truncate">{dateLabel}</p>
                <p className="text-[11px] text-default-500 truncate">
                    {cityLabel ? `${cityLabel} · ` : ""}
                    {formatDateTime(item.created_at)}
                </p>
            </div>

            <div className="flex flex-col items-end justify-between gap-1.5 shrink-0 text-right">
                <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${txMeta.badgeClass}`}
                >
                    {txMeta.shortLabel}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-foreground tabular-nums">
                    {formatCurrency(item.amount)}
                </span>
            </div>
        </button>
    );
}

function MemberCompactListItem({
    item,
    isSelected,
    onSelect,
}: {
    item: MyMemberIncomeItem;
    isSelected: boolean;
    onSelect: () => void;
}) {
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));
    const statusLabel = MEMBER_PAYOUT_LABEL[item.status] || item.status;
    const badgeClass =
        item.status === "paid"
            ? "bg-success/20 text-success-text border-success/35"
            : item.status === "locked"
              ? "bg-secondary/15 text-secondary border-secondary/30"
              : "bg-default-100 text-default-700 border-default-200";

    return (
        <button
            type="button"
            aria-pressed={isSelected}
            onClick={onSelect}
            className={`w-full text-left rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isSelected
                    ? "border-2 border-primary bg-primary/[0.04] shadow-soft"
                    : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
            }`}
        >
            <div className="flex size-11 items-center justify-center rounded-xl shrink-0 bg-secondary/15 text-secondary">
                <Icon
                    icon="material-symbols:groups-outline"
                    width={22}
                    aria-hidden="true"
                />
            </div>

            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                <span className="font-bold text-sm sm:text-base text-foreground truncate">
                    {formatEventTitle(item.event_type)}
                </span>
                <p className="text-xs text-default-600 truncate">{dateLabel}</p>
                <p className="text-[11px] text-default-500 truncate">
                    {item.leader_name ? `Líder: ${item.leader_name}` : cityLabel || "Integrante"}
                </p>
            </div>

            <div className="flex flex-col items-end justify-between gap-1.5 shrink-0 text-right">
                <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${badgeClass}`}
                >
                    {statusLabel}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-foreground tabular-nums">
                    {formatCurrency(Number(item.amount))}
                </span>
            </div>
        </button>
    );
}

function DebtFinancialDetailContent({
    item,
    summary,
    isRequestingPayout,
    onRequestPayout,
}: {
    item: MusicianDebtItem;
    summary: MusicianEarningsSummary;
    isRequestingPayout: boolean;
    onRequestPayout: () => void;
}) {
    const [now, setNow] = useState<Date>(() => new Date());
    const bookingStatus = item.booking_status as BookingStatus;
    const isDirect = isDirectDebtItem(item);
    const displayAmount = resolveDebtDisplayAmount(item);
    const stateMeta = getDebtStateMeta(item);
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));
    const code = formatBookingCodeFromId(item.booking_id, item.event_date);

    const countdown =
        item.debt_state === "awaiting_reviews" && item.review_grace_ends_at
            ? getRemainingCountdown(item.review_grace_ends_at, now)
            : null;

    useEffect(() => {
        if (
            item.debt_state !== "awaiting_reviews" ||
            !item.review_grace_ends_at
        ) {
            return;
        }
        const timer = window.setInterval(() => {
            setNow(new Date());
        }, 1000);
        return () => window.clearInterval(timer);
    }, [item.debt_state, item.review_grace_ends_at]);

    const relatedPayments = useMemo(
        () =>
            (summary.items ?? []).filter(
                (p) => p.booking_id === item.booking_id,
            ),
        [summary.items, item.booking_id],
    );

    const stepperItems: CircularStepItem[] = useMemo(() => {
        if (isDirect) {
            return [
                { id: "agree", title: "Acuerdo", state: "done" },
                { id: "advance", title: "Trato directo", state: "done" },
                { id: "show", title: "Show y cierre", state: "done" },
                { id: "paid", title: "Cobro 100 %", state: "done" },
            ];
        }
        if (item.debt_state === "refund_review") {
            return [
                { id: "cancelled", title: "Reserva cancelada", state: "done" },
                { id: "refund", title: "Reembolso al cliente", state: "current" },
                { id: "payable", title: "Disponible retiro", state: "upcoming" },
                { id: "released", title: "Transferido", state: "upcoming" },
            ];
        }
        const isSettled = item.debt_state === "settled";
        const isPayable = item.debt_state === "payable";
        const isAwaiting =
            item.debt_state === "awaiting_reviews" ||
            item.debt_state === "disputed" ||
            item.debt_state === "awaiting_admin";

        return [
            {
                id: "custody",
                title: "En custodia",
                state: "done",
            },
            {
                id: "reviews",
                title: "Show y plazo de reclamo",
                state: isSettled || isPayable
                    ? "done"
                    : isAwaiting
                      ? "current"
                      : "upcoming",
            },
            {
                id: "payable",
                title: "Disponible retiro",
                state: isSettled
                    ? "done"
                    : isPayable
                      ? "current"
                      : "upcoming",
            },
            {
                id: "released",
                title: "Transferido",
                state: isSettled ? "done" : "upcoming",
            },
        ];
    }, [isDirect, item.debt_state]);

    const showReviewBadges =
        !isDirect &&
        (item.debt_state === "awaiting_reviews" ||
            (item.debt_state === "payable" &&
                bookingStatus !== "cancelled" &&
                (!item.has_contractor_review || !item.has_musician_review)));

    const isClosedBooking =
        bookingStatus === "completed" ||
        bookingStatus === "payment_released" ||
        bookingStatus === "cancelled";

    return (
        <div className="flex flex-col gap-5">
            {/* 1. Cabecera simétrica */}
            <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-default-200/70 pb-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip size="sm" variant="flat" color={stateMeta.color}>
                            {stateMeta.label}
                        </Chip>
                        {isDirect ? (
                            <Chip size="sm" variant="flat" color="secondary">
                                Contrata directa · 0 % comisión
                            </Chip>
                        ) : (
                            <Chip size="sm" variant="flat" color="primary">
                                Custodia Chivapp
                            </Chip>
                        )}
                        <span className="text-xs font-semibold text-default-400 tabular-nums">
                            {code}
                        </span>
                        {countdown && !countdown.expired ? (
                            <Chip
                                size="sm"
                                variant="flat"
                                color="warning"
                                className="font-mono tabular-nums font-semibold"
                                startContent={
                                    <Icon
                                        icon="material-symbols:timer-outline"
                                        width={15}
                                    />
                                }
                            >
                                Se libera en {countdown.clock}
                            </Chip>
                        ) : null}
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight mt-2">
                        {formatEventTitle(item.event_type)}
                    </h2>
                    <p className="text-sm text-default-600 mt-1">
                        {dateLabel}
                        {cityLabel ? ` · ${cityLabel}` : ""}
                        {" · "}
                        {BOOKING_STATUS_LABELS[bookingStatus] ||
                            item.booking_status}
                    </p>
                </div>

                <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-default-500">
                        {isDirect ? "Ingreso directo acordado" : "Tu ingreso neto"}
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-foreground tabular-nums mt-0.5">
                        {formatCurrency(displayAmount)}
                    </p>
                    <p
                        className={`text-xs font-medium mt-0.5 ${
                            isDirect || item.debt_state === "settled"
                                ? "text-success-text"
                                : item.debt_state === "disputed"
                                  ? "text-danger-text"
                                  : "text-primary-text"
                        }`}
                    >
                        {isDirect
                            ? "100 % gestionado con tu cliente"
                            : item.debt_state === "settled"
                              ? "Liquidado a tu cuenta"
                              : item.debt_state === "payable"
                                ? "Listo para pedir tu retiro"
                                : item.debt_state === "refund_review"
                                  ? "Lo que te quedará tras el reembolso"
                                  : "Protegido en custodia"}
                    </p>
                </div>
            </header>

            {/* 2. Flujo de liquidación paso a paso */}
            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-default-600">
                        Flujo de liquidación
                    </p>
                    <span className="text-xs font-semibold text-primary-text">
                        {isDirect
                            ? "Modalidad directa · Sin retención"
                            : `Estado: ${stateMeta.label}`}
                    </span>
                </div>
                <CircularStepper
                    steps={stepperItems}
                    compact
                    ariaLabel="Flujo de liquidación del ingreso"
                />
            </div>

            {/* Alertas contextuales (solo cuando hay acción pendiente, reseña faltante o disputa) */}
            {item.complaint_reason ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 px-3.5 py-3 text-xs sm:text-sm text-danger-text flex items-start gap-2.5">
                    <Icon
                        icon="material-symbols:report-outline"
                        width={18}
                        className="shrink-0 mt-0.5"
                    />
                    <div>
                        <p className="font-bold">Reclamo registrado en la reserva</p>
                        <p className="mt-0.5">{item.complaint_reason}</p>
                    </div>
                </div>
            ) : null}

            {showReviewBadges ? (
                <div className="rounded-2xl border border-warning/35 bg-warning/10 p-3.5 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip
                            size="sm"
                            variant="flat"
                            color={
                                item.has_contractor_review
                                    ? "success"
                                    : "warning"
                            }
                            startContent={
                                <Icon
                                    icon={
                                        item.has_contractor_review
                                            ? "material-symbols:check-circle"
                                            : "material-symbols:pending-actions"
                                    }
                                    width={14}
                                />
                            }
                        >
                            Reseña del cliente:{" "}
                            {item.has_contractor_review
                                ? "Completada"
                                : "Pendiente"}
                        </Chip>
                        <Chip
                            size="sm"
                            variant="flat"
                            color={
                                item.has_musician_review ? "success" : "warning"
                            }
                            startContent={
                                <Icon
                                    icon={
                                        item.has_musician_review
                                            ? "material-symbols:check-circle"
                                            : "material-symbols:pending-actions"
                                    }
                                    width={14}
                                />
                            }
                        >
                            Tu reseña:{" "}
                            {item.has_musician_review
                                ? "Completada"
                                : "Pendiente"}
                        </Chip>
                    </div>
                    {item.debt_state === "awaiting_reviews" ? (
                        <p className="text-xs text-warning-text leading-snug">
                            Se libera cuando el cliente califica conforme o, si no
                            reclama, 24 h después del fin del show.
                        </p>
                    ) : null}
                </div>
            ) : null}

            {/* 3. Desglose contable en 3 bloques */}
            <div className="rounded-2xl border border-default-200/70 bg-default-50/70 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-default-500">
                        Desglose contable de la presentación
                    </p>
                    <span className="text-[11px] font-semibold text-default-500">
                        {isDirect
                            ? "Contrata directa · 0 % comisión"
                            : "Liquidación por plataforma"}
                    </span>
                </div>

                {isDirect ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <p className="text-[11px] text-default-500">
                                Tarifa acordada
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {formatCurrency(Number(item.price_agreed ?? 0))}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                Comisión Chivapp
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                S/ 0.00 (0 %)
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                Cobro directo
                            </p>
                            <p className="text-sm sm:text-base font-bold text-success-text tabular-nums mt-0.5">
                                {formatCurrency(displayAmount)}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <p className="text-[11px] text-default-500">
                                Tarifa acordada
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {item.price_agreed != null
                                    ? formatCurrency(item.price_agreed)
                                    : "—"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                En custodia / Por retirar
                            </p>
                            <p className="text-sm sm:text-base font-bold text-primary-text tabular-nums mt-0.5">
                                {formatCurrency(item.retained_total)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                Transferido a tu cuenta
                            </p>
                            <p className="text-sm sm:text-base font-bold text-success-text tabular-nums mt-0.5">
                                {formatCurrency(
                                    item.admin_musician_amount ??
                                        item.released_total,
                                )}
                            </p>
                        </div>
                    </div>
                )}

                {(item.refund_in_review ?? 0) > 0 ? (
                    <p className="border-t border-default-200/70 pt-2.5 text-xs font-medium text-warning-text">
                        {formatCurrency(item.refund_in_review ?? 0)} se devolverán al
                        cliente por la cancelación. No forman parte de tu ingreso.
                    </p>
                ) : null}
                {item.debt_state === "settled" && item.released_at ? (
                    <p className="text-xs text-success-text font-medium border-t border-default-200/70 pt-2.5">
                        Transferencia emitida el{" "}
                        {formatDateTime(item.released_at)}
                        {item.payout_reference
                            ? ` · Operación ${item.payout_reference}`
                            : ""}
                    </p>
                ) : null}
            </div>

            {/* 4. Transacciones de pasarela vinculadas a este show */}
            <div className="rounded-2xl border border-default-200/70 bg-default-50/40 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-default-500 flex items-center gap-1.5">
                        <Icon
                            icon="material-symbols:receipt-long-outline"
                            width={16}
                        />
                        Movimientos de pasarela de este evento
                    </p>
                    <span className="text-[11px] text-default-400 font-medium">
                        {relatedPayments.length}{" "}
                        {relatedPayments.length === 1
                            ? "registro"
                            : "registros"}
                    </span>
                </div>

                {relatedPayments.length === 0 ? (
                    <p className="text-xs text-default-500">
                        {isDirect
                            ? "Contrata directa: el pago se coordinó directamente entre el cliente y la agrupación sin intermediación de pasarela."
                            : "No hay movimientos de pasarela registrados para esta reserva."}
                    </p>
                ) : (
                    <div className="flex flex-col gap-2">
                        {relatedPayments.map((payment) => (
                            <div
                                key={payment.payment_id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-default-200/70 bg-content1 px-3 py-2 text-xs"
                            >
                                <div className="min-w-0">
                                    <p className="font-semibold text-foreground truncate">
                                        {PAYMENT_TYPE_LABELS[
                                            payment.payment_type || ""
                                        ] || "Pago de reserva"}{" "}
                                        ·{" "}
                                        <span className="text-default-500 font-normal">
                                            {PAYMENT_STATUS_LABELS[
                                                payment.status
                                            ] || payment.status}
                                        </span>
                                    </p>
                                    <p className="text-[11px] text-default-500">
                                        Registrado:{" "}
                                        {formatDateTime(payment.created_at)}
                                        {payment.released_at
                                            ? ` · Liberado: ${formatDateTime(payment.released_at)}`
                                            : ""}
                                    </p>
                                </div>
                                <span className="font-bold text-foreground tabular-nums shrink-0">
                                    {formatCurrency(payment.amount)}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 5. Pie de acciones */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-default-200/70">
                <div className="text-xs text-default-500">
                    {item.debt_state === "payable"
                        ? "Este monto ya está incluido en tu saldo disponible para retiro."
                        : item.debt_state === "refund_review"
                          ? "Podrás retirar lo que te corresponda cuando se resuelva el reembolso."
                          : isDirect
                          ? "Expediente respaldado con ubicación y registro en tu agenda."
                          : "Puedes revisar el contrato firmado y el chat desde el expediente."}
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    {item.debt_state === "payable" &&
                    (summary.total_app_debt ?? 0) > 0 &&
                    !summary.pending_payout_request &&
                    summary.payout_destination ? (
                        <Button
                            color="primary"
                            radius="full"
                            size="md"
                            isLoading={isRequestingPayout}
                            onPress={onRequestPayout}
                            className="font-bold shadow-soft"
                            startContent={
                                !isRequestingPayout ? (
                                    <Icon
                                        icon="material-symbols:payments-outline"
                                        width={18}
                                    />
                                ) : undefined
                            }
                        >
                            Pedir retiro
                        </Button>
                    ) : null}

                    <Button
                        as={Link}
                        href={`/musician/bookings/${item.booking_id}`}
                        color={
                            item.debt_state === "disputed"
                                ? "danger"
                                : isClosedBooking
                                  ? "default"
                                  : "primary"
                        }
                        variant={
                            isClosedBooking && item.debt_state !== "disputed"
                                ? "flat"
                                : "solid"
                        }
                        radius="full"
                        size="md"
                        className={
                            isClosedBooking && item.debt_state !== "disputed"
                                ? "font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                                : "font-bold shadow-soft"
                        }
                        startContent={
                            <Icon
                                icon={
                                    item.debt_state === "disputed"
                                        ? "material-symbols:report-outline"
                                        : isClosedBooking
                                          ? "material-symbols:description-outline"
                                          : "material-symbols:open-in-new"
                                }
                                width={18}
                            />
                        }
                    >
                        {item.debt_state === "disputed"
                            ? "Ver queja / descargo"
                            : isClosedBooking
                              ? "Ver expediente y contrato"
                              : "Gestionar presentación"}
                    </Button>
                </div>
            </div>
        </div>
    );
}

function PaymentFinancialDetailContent({
    item,
}: {
    item: MusicianEarningsItem;
}) {
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));
    const code = formatBookingCodeFromId(item.booking_id, item.event_date);
    const txMeta = getTransactionStatusMeta(item.status);

    return (
        <div className="flex flex-col gap-5">
            <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-default-200/70 pb-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip size="sm" variant="flat" color={txMeta.color}>
                            {txMeta.detailLabel}
                        </Chip>
                        <Chip size="sm" variant="flat" color="secondary">
                            {PAYMENT_TYPE_LABELS[item.payment_type || ""] ||
                                item.payment_type ||
                                "Pago"}
                        </Chip>
                        <span className="text-xs font-semibold text-default-400 tabular-nums">
                            {code}
                        </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight mt-2">
                        {formatEventTitle(item.event_type)}
                    </h2>
                    <p className="text-sm text-default-600 mt-1">
                        {dateLabel}
                        {cityLabel ? ` · ${cityLabel}` : ""}
                    </p>
                </div>

                <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-default-500">
                        Monto neto (tu porción)
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-foreground tabular-nums mt-0.5">
                        {formatCurrency(item.amount)}
                    </p>
                </div>
            </header>

            <div
                className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs sm:text-sm ${
                    item.status === "released"
                        ? "border-success/30 bg-success/10 text-success-text"
                        : item.status === "retained"
                          ? "border-warning/35 bg-warning/10 text-warning-text"
                          : "border-default-200 bg-default-100/80 text-default-600"
                }`}
            >
                <Icon
                    icon={txMeta.icon}
                    width={18}
                    className="shrink-0 mt-0.5"
                    aria-hidden="true"
                />
                <p className="leading-snug">{txMeta.explanation}</p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <DetailField
                    label="Estado de reserva"
                    value={
                        BOOKING_STATUS_LABELS[
                            item.booking_status as BookingStatus
                        ] || item.booking_status
                    }
                />
                <DetailField
                    label="Registrado en pasarela"
                    value={formatDateTime(item.created_at)}
                />
                <DetailField
                    label="Retenido en custodia"
                    value={formatDateTime(item.retained_at)}
                />
                <DetailField
                    label="Transferido al artista"
                    value={formatDateTime(item.released_at)}
                />
                <DetailField label="ID de transacción" value={item.payment_id} />
            </dl>

            <div className="flex justify-end pt-2 border-t border-default-200/70">
                <Button
                    as={Link}
                    href={`/musician/bookings/${item.booking_id}`}
                    variant="flat"
                    radius="full"
                    className="font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                    startContent={
                        <Icon
                            icon="material-symbols:description-outline"
                            width={18}
                        />
                    }
                >
                    Ver expediente y contrato
                </Button>
            </div>
        </div>
    );
}

function MemberFinancialDetailContent({
    item,
}: {
    item: MyMemberIncomeItem;
}) {
    const cityLabel = formatCityName(item.location_city);
    const dateLabel = capitalizeFirst(formatBookingDate(item.event_date));

    return (
        <div className="flex flex-col gap-5">
            <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-default-200/70 pb-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip
                            size="sm"
                            variant="flat"
                            color={
                                item.status === "paid"
                                    ? "success"
                                    : item.status === "locked"
                                      ? "secondary"
                                      : "default"
                            }
                        >
                            {MEMBER_PAYOUT_LABEL[item.status] || item.status}
                        </Chip>
                        <Chip size="sm" variant="flat" color="secondary">
                            Como integrante
                        </Chip>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight mt-2">
                        {formatEventTitle(item.event_type)}
                    </h2>
                    <p className="text-sm text-default-600 mt-1">
                        {dateLabel}
                        {cityLabel ? ` · ${cityLabel}` : ""}
                    </p>
                </div>

                <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-default-500">
                        Monto asignado
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-foreground tabular-nums mt-0.5">
                        {formatCurrency(Number(item.amount))}
                    </p>
                </div>
            </header>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <DetailField label="Líder de agrupación" value={item.leader_name || "—"} />
                <DetailField
                    label="Estado de reserva"
                    value={
                        BOOKING_STATUS_LABELS[
                            item.booking_status as BookingStatus
                        ] || item.booking_status
                    }
                />
                <DetailField
                    label="Fecha de asignación"
                    value={formatDateTime(item.set_by_leader_at)}
                />
                <DetailField
                    label="Fecha de pago"
                    value={formatDateTime(item.paid_at)}
                />
                {item.note ? <DetailField label="Nota" value={item.note} /> : null}
            </dl>

            <div className="flex justify-end pt-2 border-t border-default-200/70">
                <Button
                    as={Link}
                    href={`/musician/bookings/${item.booking_id}`}
                    variant="flat"
                    radius="full"
                    className="font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                    startContent={
                        <Icon
                            icon="material-symbols:description-outline"
                            width={18}
                        />
                    }
                >
                    Ver detalle del evento
                </Button>
            </div>
        </div>
    );
}

function DetailField({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-default-200/70 bg-default-50/60 px-3.5 py-2.5">
            <dt className="text-xs font-medium text-default-500">{label}</dt>
            <dd className="mt-0.5 font-semibold text-foreground break-all">
                {value}
            </dd>
        </div>
    );
}

function EmptyState({
    title,
    description,
}: {
    title: string;
    description: string;
}) {
    return (
        <Card className="border border-default-200/70 shadow-soft">
            <CardBody className="gap-3 p-8 text-center">
                <Icon
                    icon="material-symbols:payments-outline"
                    width={34}
                    className="mx-auto text-default-400"
                />
                <p className="font-semibold text-foreground text-sm">{title}</p>
                <p className="text-xs text-default-500">{description}</p>
            </CardBody>
        </Card>
    );
}
