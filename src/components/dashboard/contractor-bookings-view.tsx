"use client";

import LoadFailed from "@/components/ui/load-failed";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
    Button,
    Card,
    CardBody,
    Input,
    Pagination,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import CancelBookingModal from "@/components/booking/cancel-booking-modal";
import {
    CONTRACTOR_AGENDA_SUB_NAV,
    DashboardModuleHeader,
} from "@/components/dashboard/dashboard-module-header";
import {
    BookingDetailPreviewContent,
    BookingMobileSheet,
} from "@/components/dashboard/booking-master-detail-panel";
import BookingSectionList from "@/components/dashboard/booking-section-list";
import PaymentReturnNotice, {
    type PaymentReturnState,
} from "@/components/dashboard/payment-return-notice";
import { usePendingPaymentPolling } from "@/hooks/use-pending-payment-polling";
import { bookingBucket, mergeBookingUpdate, needsAttention, sortBookings } from "@/lib/booking-status";
import { getBooking, listBookings } from "@/lib/bookings";
import {
    BOOKING_STATUS_LABELS,
    formatCurrency,
    isCancellableBookingStatus,
} from "@/lib/booking-labels";
import { checkMercadoPagoPaymentStatus } from "@/lib/payments";
import type { BookingOut } from "@/types/api";
import { useBookingDetailHistory } from "@/hooks/use-booking-detail-history";

type FilterKey = "all" | "action" | "active" | "completed" | "cancelled";

const PAGE_SIZE = 10;

export default function ContractorBookingsView() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const initialUrlBookingId = searchParams.get("id");
    const checkedMpRef = useRef(false);

    const [bookings, setBookings] = useState<BookingOut[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
    const [filter, setFilter] = useState<FilterKey>("all");
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);
    const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
        initialUrlBookingId,
    );
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
    const { syncUrl, handleSheetOpenChange } = useBookingDetailHistory({
        pathname,
        isSheetOpen: isMobileSheetOpen,
        setIsSheetOpen: setIsMobileSheetOpen,
    });
    const [loadError, setLoadError] = useState<string | null>(null);
    const openedLinkRef = useRef<string | null>(null);
    const [linkedBooking, setLinkedBooking] = useState<BookingOut | null>(null);
    const autoOpenedDeepLinkRef = useRef(false);
    // Pago que se sigue al volver de Mercado Pago.
    const [paymentReturn, setPaymentReturn] = useState<{
        bookingId: string;
        state: PaymentReturnState;
    } | null>(null);

    async function handlePaymentApproved(bookingId: string) {
        setPaymentReturn(null);
        addToast({
            title: "Pago confirmado",
            description: "Tu reserva está confirmada. Tu pago queda protegido hasta que termine el show.",
            color: "success",
        });
        try {
            const updated = await getBooking(bookingId);
            setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            setLinkedBooking((prev) => (prev?.id === updated.id ? updated : prev));
        } catch {
            void loadBookings();
        }
    }

    function setPaymentState(state: PaymentReturnState) {
        setPaymentReturn((prev) => (prev ? { ...prev, state } : prev));
    }

    usePendingPaymentPolling({
        bookingId: paymentReturn?.bookingId,
        enabled: paymentReturn?.state === "pending",
        onApproved: () => {
            if (paymentReturn) void handlePaymentApproved(paymentReturn.bookingId);
        },
        onRejected: () => setPaymentState("rejected"),
        onTimeout: () => setPaymentState("timeout"),
    });

    useEffect(() => {
        if (
            !autoOpenedDeepLinkRef.current &&
            initialUrlBookingId &&
            bookings.some((b) => b.id === initialUrlBookingId)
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
    }, [initialUrlBookingId, bookings]);

    useEffect(() => {
        const mpStatus =
            searchParams.get("mp_status") ||
            searchParams.get("collection_status") ||
            searchParams.get("status");
        const paymentId = searchParams.get("payment_id");
        const collectionId = searchParams.get("collection_id");
        const targetBookingId = searchParams.get("id");

        if (mpStatus && targetBookingId && !checkedMpRef.current) {
            checkedMpRef.current = true;
            router.replace(`${pathname}?id=${targetBookingId}`);

            // Se confirma con Mercado Pago diga lo que diga la dirección de retorno.
            const isFailure = ["failure", "rejected", "cancelled", "null"].includes(mpStatus);
            void checkMercadoPagoPaymentStatus(
                targetBookingId,
                paymentId || undefined,
                collectionId || undefined,
            )
                .then((res) => {
                    if (res.is_approved || res.status === "approved") {
                        void handlePaymentApproved(targetBookingId);
                    } else {
                        const isRejected = res.status === "rejected" || (isFailure && res.status !== "pending");
                        setPaymentReturn({
                            bookingId: targetBookingId,
                            state: isRejected ? "rejected" : "pending",
                        });
                    }
                })
                .catch(() => {
                    setPaymentReturn({ bookingId: targetBookingId, state: "pending" });
                });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, pathname, router]);

    async function loadBookings() {
        setIsLoading(true);
        setLoadError(null);
        try {
            const data = await listBookings();
            setBookings(data);
        } catch (error) {
            const msg =
                error instanceof Error
                    ? error.message
                    : "No se pudieron cargar las reservas.";
            setLoadError(msg);
            addToast({
                title: "No se pudieron cargar tus reservas",
                description: msg,
                color: "danger",
            });
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        void Promise.resolve().then(() => loadBookings());
    }, []);

    // Enlace o notificación hacia una reserva que no está en esta lista.
    useEffect(() => {
        if (isLoading || loadError || !initialUrlBookingId) return;
        if (bookings.some((b) => b.id === initialUrlBookingId)) return;
        // Cada enlace se abre una sola vez: volver a su dirección con «atrás» no reabre el detalle.
        if (openedLinkRef.current === initialUrlBookingId) return;
        let cancelled = false;
        void getBooking(initialUrlBookingId)
            .then((booking) => {
                if (cancelled) return;
                openedLinkRef.current = booking.id;
                setLinkedBooking(booking);
                setSelectedBookingId(booking.id);
                if (window.innerWidth < 1024) setIsMobileSheetOpen(true);
            })
            .catch(() => {
                if (cancelled) return;
                addToast({
                    title: "No encontramos esa reserva",
                    description: "Puede que el enlace ya no sirva o que sea de otra cuenta.",
                    color: "warning",
                });
            });
        return () => {
            cancelled = true;
        };
        // Solo al terminar de cargar la lista o al cambiar el enlace.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoading, initialUrlBookingId]);

    /** Una reserva abierta por enlace directo puede no estar en la lista. */
    function replaceBooking(updated: BookingOut) {
        setBookings((prev) => prev.map((b) => (b.id === updated.id ? mergeBookingUpdate(b, updated) : b)));
        setLinkedBooking((prev) => (prev?.id === updated.id ? mergeBookingUpdate(prev, updated) : prev));
    }

    function applyUpdate(updated: BookingOut) {
        replaceBooking(updated);
        // Vuelve a leer la reserva: al confirmarse aparecen el teléfono y el estado del dinero.
        getBooking(updated.id).then(replaceBooking, () => undefined);
    }

    const stats = useMemo(() => {
        let action = 0;
        let active = 0;
        let completed = 0;
        let cancelled = 0;
        let quoted = 0;

        for (const booking of bookings) {
            const bucket = bookingBucket(booking, "contractor");
            if (bucket === "action") action += 1;
            else if (bucket === "active") active += 1;
            else if (bucket === "completed") completed += 1;
            else if (bucket === "cancelled") cancelled += 1;

            if (booking.status !== "cancelled" && booking.price_agreed != null) {
                quoted += Number(booking.price_agreed);
            }
        }

        return { action, active, completed, cancelled, quoted, total: bookings.length };
    }, [bookings]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matches = bookings.filter((booking) => {
            const bucket = bookingBucket(booking, "contractor");
            if (filter !== "all" && bucket !== filter) {
                return false;
            }
            if (!q) return true;
            const haystack = [
                booking.event_type,
                booking.location_city,
                booking.location_address,
                booking.musician_name,
                BOOKING_STATUS_LABELS[booking.status],
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
        return sortBookings(matches, "contractor");
    }, [bookings, filter, query]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);

    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage]);

    function handleSelectBooking(id: string | null) {
        setSelectedBookingId(id);
        syncUrl(id);
    }

    const activeSelectedBooking = useMemo(() => {
        const targetId = selectedBookingId ?? initialUrlBookingId;
        if (!targetId) return null;
        return (
            filtered.find((b) => b.id === targetId) ??
            bookings.find((b) => b.id === targetId) ??
            (linkedBooking?.id === targetId ? linkedBooking : null)
        );
    }, [bookings, filtered, linkedBooking, selectedBookingId, initialUrlBookingId]);

    const isPaymentInReview =
        paymentReturn != null &&
        paymentReturn.state !== "rejected" &&
        paymentReturn.bookingId === activeSelectedBooking?.id;

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-14 rounded-2xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            </div>
        );
    }

    if (loadError && bookings.length === 0) {
        return (
            <div className="flex w-full flex-col gap-4">
                <DashboardModuleHeader title="Mis reservas" subNav={CONTRACTOR_AGENDA_SUB_NAV} subNavAriaLabel="Secciones de Mis Eventos" />
                <LoadFailed title="No se pudieron cargar tus reservas" message={loadError} onRetry={() => void loadBookings()} />
            </div>
        );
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
            label: "Todas",
            count: bookings.length,
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "action",
            label: "Por atender",
            count: stats.action,
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "active",
            label: "Activas",
            count: stats.active,
            dotClass: "bg-primary",
            activeClass:
                "bg-primary/15 border-primary/40 text-foreground shadow-xs",
        },
        {
            key: "completed",
            label: "Finalizadas",
            count: stats.completed,
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
        },
        {
            key: "cancelled",
            label: "Canceladas",
            count: stats.cancelled,
            dotClass: "bg-danger",
            activeClass:
                "bg-danger/15 border-danger/40 text-foreground shadow-xs",
        },
    ];

    return (
        <div className="w-full flex flex-col gap-4">
            <CancelBookingModal
                bookingId={cancelTargetId}
                isOpen={cancelTargetId != null}
                onOpenChange={(open) => {
                    if (!open) setCancelTargetId(null);
                }}
                onCancelled={() => {
                    void loadBookings();
                }}
            />

            {/* 1. Cabecera compacta integrada */}
            <DashboardModuleHeader
                title="Mis reservas"
                subNav={CONTRACTOR_AGENDA_SUB_NAV}
                subNavAriaLabel="Secciones de Mis Eventos"
                actions={
                    <Button
                        as={Link}
                        href="/musicians"
                        color="primary"
                        radius="full"
                        className="font-bold shadow-soft px-4 sm:px-5 shrink-0"
                        startContent={
                            <Icon icon="material-symbols:add" width={18} />
                        }
                    >
                        <span className="hidden sm:inline">Nueva reserva</span>
                        <span className="sm:hidden">Nueva</span>
                    </Button>
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            Error al cargar tus reservas
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        onPress={loadBookings}
                    >
                        Reintentar
                    </Button>
                </div>
            ) : null}

            {paymentReturn ? (
                <PaymentReturnNotice
                    state={paymentReturn.state}
                    onOpenBooking={() => {
                        handleSelectBooking(paymentReturn.bookingId);
                        if (window.innerWidth < 1024) setIsMobileSheetOpen(true);
                    }}
                    onDismiss={() => setPaymentReturn(null)}
                />
            ) : null}

            {/* 2. Barra única de filtros de estado y KPI financiero */}
            <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-4">
                    <div
                        role="group"
                        aria-label="Filtrar reservas por estado"
                        className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                    >
                        {kpiFilters.map((item) => {
                            const isSelected = filter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => {
                                        setFilter((prev) =>
                                            prev === item.key && item.key !== "all"
                                                ? "all"
                                                : item.key,
                                        );
                                        setPage(1);
                                    }}
                                    className={`inline-flex items-center gap-2 min-h-11 sm:min-h-9 rounded-xl border px-3 py-1.5 text-xs sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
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
                            Total cotizado:
                        </span>
                        <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                            {formatCurrency(stats.quoted)}
                        </span>
                    </div>
                </div>
            </div>

            {/* 3. Layout Maestro-Detalle */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                {/* Columna Izquierda */}
                <div className="flex flex-col gap-3 min-w-0">
                    <search aria-label="Buscar reservas">
                        <Input
                            aria-label="Buscar reservas por evento, músico o lugar"
                            value={query}
                            onValueChange={(val) => {
                                setQuery(val);
                                setPage(1);
                            }}
                            placeholder="Buscar por evento, músico o lugar..."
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
                        <Card className="border border-default-200/70 shadow-soft">
                            <CardBody className="gap-3 p-8 text-center">
                                <Icon
                                    icon="material-symbols:event-busy"
                                    width={34}
                                    className="mx-auto text-default-400"
                                />
                                <p className="font-semibold text-foreground text-sm">
                                    No hay reservas en esta vista
                                </p>
                                <p className="text-xs text-default-500">
                                    Explora músicos y crea tu primera
                                    reserva.
                                </p>
                                <Button
                                    as={Link}
                                    href="/musicians"
                                    color="primary"
                                    variant="flat"
                                    radius="full"
                                    size="sm"
                                    className="mx-auto font-semibold"
                                >
                                    Explorar músicos
                                </Button>
                            </CardBody>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <BookingSectionList
                                bookings={pageItems}
                                role="contractor"
                                selectedId={activeSelectedBooking?.id ?? null}
                                onSelect={(id) => {
                                    handleSelectBooking(id);
                                    if (window.innerWidth < 1024) setIsMobileSheetOpen(true);
                                }}
                            />

                            {filtered.length > PAGE_SIZE ? (
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                                    <p className="text-xs text-default-500">
                                        Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–
                                        {Math.min(
                                            currentPage * PAGE_SIZE,
                                            filtered.length,
                                        )}{" "}
                                        de {filtered.length}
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
                    )}
                </div>

                {/* Columna Derecha (Desktop) */}
                <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)] max-h-[calc(100dvh-var(--app-navbar-height)-2rem)] overflow-y-auto overscroll-contain rounded-3xl">
                    {activeSelectedBooking ? (
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                <BookingDetailPreviewContent
                                    key={activeSelectedBooking.id}
                                    booking={activeSelectedBooking}
                                    role="contractor"
                                    urgent={needsAttention(activeSelectedBooking, "contractor")}
                                    isPaymentInReview={isPaymentInReview}
                                    detailHref={`/contractor/bookings?id=${activeSelectedBooking.id}`}
                                    canCancel={isCancellableBookingStatus(
                                        activeSelectedBooking.status,
                                    )}
                                    onCancel={() =>
                                        setCancelTargetId(
                                            activeSelectedBooking.id,
                                        )
                                    }
                                    onBookingUpdated={applyUpdate}
                                />
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="border border-dashed border-default-300/80 bg-content1/80 shadow-soft rounded-3xl">
                            <CardBody className="flex flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                                <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                    <Icon
                                        icon="material-symbols:event-note-outline-rounded"
                                        width={28}
                                        aria-hidden="true"
                                    />
                                </div>
                                <div className="space-y-1.5 max-w-sm">
                                    <h2 className="text-base font-bold text-foreground">
                                        Selecciona una reserva para ver su detalle
                                    </h2>
                                    <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                        Haz clic en cualquier evento de la lista para revisar su estado, ubicación, contrato y pagos protegidos.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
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
                                </div>
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>

            {/* Bottom Sheet (Mobile) */}
            {activeSelectedBooking ? (
                <BookingMobileSheet
                    key={activeSelectedBooking.id}
                    isOpen={isMobileSheetOpen}
                    onOpenChange={handleSheetOpenChange}
                    booking={activeSelectedBooking}
                    role="contractor"
                    urgent={needsAttention(activeSelectedBooking, "contractor")}
                    isPaymentInReview={isPaymentInReview}
                    detailHref={`/contractor/bookings?id=${activeSelectedBooking.id}`}
                    canCancel={isCancellableBookingStatus(
                        activeSelectedBooking.status,
                    )}
                    onCancel={() => {
                        handleSheetOpenChange(false);
                        setCancelTargetId(activeSelectedBooking.id);
                    }}
                    onBookingUpdated={applyUpdate}
                />
            ) : null}
        </div>
    );
}
