"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
    Button,
    Card,
    CardBody,
    Input,
    Pagination,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import MusicianCreateBookingModal from "@/components/booking/musician-create-booking-modal";
import CancelBookingModal from "@/components/booking/cancel-booking-modal";
import {
    BookingAgendaListItem,
    BookingDetailPreviewContent,
    BookingMobileSheet,
    groupBookingsByEventDate,
} from "@/components/dashboard/booking-master-detail-panel";
import { useAuth } from "@/contexts/auth-context";
import { listBookings } from "@/lib/bookings";
import {
    BOOKING_STATUS_LABELS,
    formatCurrency,
    getBookingStatusLabel,
    isCancellableBookingStatus,
} from "@/lib/booking-labels";
import type { BookingOut, BookingStatus } from "@/types/api";

type FilterKey = "all" | "action" | "active" | "completed" | "cancelled";

const PAGE_SIZE = 10;

const ACTION_STATUSES: BookingStatus[] = [
    "requested",
    "change_pending",
];

export function needsMusicianAction(booking: BookingOut) {
    if (booking.status === "completed" || booking.status === "cancelled") {
        return false;
    }
    if (booking.viewer_role === "member") {
        return booking.member_invite_status === "pending";
    }
    if (booking.complaint_status === "open") return true;
    if (booking.status === "change_pending") {
        return booking.change_requested_by !== "musician";
    }
    return ACTION_STATUSES.includes(booking.status);
}

function getMusicianBookingBucket(
    booking: BookingOut,
): Exclude<FilterKey, "all"> {
    if (booking.status === "completed") return "completed";
    if (booking.status === "cancelled") return "cancelled";
    if (needsMusicianAction(booking)) return "action";
    return "active";
}

function actionLabel(booking: BookingOut) {
    if (booking.complaint_status === "open") return "Responder queja";
    const status = booking.status;
    if (status === "requested") return "Cotizar ahora";
    if (status === "change_pending") return "Revisar cambio";
    if (
        status === "completed" ||
        status === "payment_released" ||
        status === "cancelled"
    ) {
        return "Ver expediente y contrato";
    }
    return "Gestionar presentación";
}

export default function MusicianBookingsView() {
    const { user } = useAuth();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialUrlBookingId = searchParams.get("id");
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
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const autoOpenedDeepLinkRef = useRef(false);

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

    const hasOwnedBookings = bookings.some((b) => b.viewer_role !== "member");
    const memberOnly =
        Boolean(user?.is_ensemble_member) && !hasOwnedBookings;

    async function loadBookings() {
        setIsLoading(true);
        setLoadError(null);
        try {
            const data = await listBookings();
            setBookings(
                [...data].sort(
                    (a, b) =>
                        new Date(b.created_at).getTime() -
                        new Date(a.created_at).getTime(),
                ),
            );
        } catch (error) {
            const msg =
                error instanceof Error
                    ? error.message
                    : "No se pudieron cargar las reservas.";
            setLoadError(msg);
            addToast({
                title: "Error",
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

    const stats = useMemo(() => {
        const owned = bookings.filter((b) => b.viewer_role !== "member");
        let action = 0;
        let active = 0;
        let completed = 0;
        let cancelled = 0;

        for (const booking of bookings) {
            const bucket = getMusicianBookingBucket(booking);
            if (bucket === "action") action += 1;
            else if (bucket === "active") active += 1;
            else if (bucket === "completed") completed += 1;
            else if (bucket === "cancelled") cancelled += 1;
        }

        const quoted = owned
            .filter((b) => b.status !== "cancelled")
            .reduce(
                (sum, b) =>
                    sum + (b.price_agreed != null ? Number(b.price_agreed) : 0),
                0,
            );
        return { action, active, completed, cancelled, quoted };
    }, [bookings]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return bookings.filter((booking) => {
            const isMember = booking.viewer_role === "member";
            const bucket = getMusicianBookingBucket(booking);
            if (filter !== "all" && bucket !== filter) {
                return false;
            }
            if (!q) return true;
            const haystack = [
                booking.event_type,
                booking.location_city,
                booking.location_address,
                booking.contractor_name,
                booking.musician_name,
                BOOKING_STATUS_LABELS[booking.status],
                getBookingStatusLabel(booking.status, "musician"),
                isMember ? "integrante" : "",
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [bookings, filter, query]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);

    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage]);

    const dateGroups = useMemo(
        () => groupBookingsByEventDate(pageItems),
        [pageItems],
    );

    function handleSelectBooking(id: string | null) {
        setSelectedBookingId(id);
        if (typeof window !== "undefined") {
            const nextUrl = id
                ? `${pathname}?id=${encodeURIComponent(id)}`
                : pathname;
            window.history.replaceState(null, "", nextUrl);
        }
    }

    const activeSelectedBooking = useMemo(() => {
        const targetId = selectedBookingId ?? initialUrlBookingId;
        if (!targetId) return null;
        return (
            filtered.find((b) => b.id === targetId) ??
            bookings.find((b) => b.id === targetId) ??
            null
        );
    }, [bookings, filtered, selectedBookingId, initialUrlBookingId]);

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-14 rounded-2xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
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

            {!memberOnly ? (
                <MusicianCreateBookingModal
                    isOpen={isCreateOpen}
                    onOpenChange={setIsCreateOpen}
                    onCreated={(created) => {
                        void loadBookings();
                        setSelectedBookingId(created.id);
                    }}
                />
            ) : null}

            {/* 1. Cabecera compacta integrada: Título + Sub-navegación de Agenda + Nueva contrata */}
            <header className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-4 min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                            Reservas
                        </h1>
                        <nav
                            aria-label="Secciones de Agenda"
                            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs"
                        >
                            <Link
                                href="/musician/bookings"
                                aria-current="page"
                                className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 text-primary-text px-3.5 py-1.5 text-xs font-bold transition-colors"
                            >
                                <Icon
                                    icon="material-symbols:event-upcoming-rounded"
                                    width={16}
                                    aria-hidden="true"
                                />
                                <span>Reservas</span>
                            </Link>
                            <Link
                                href="/musician/calendar"
                                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-default-600 hover:text-foreground hover:bg-default-100/70 transition-colors"
                            >
                                <Icon
                                    icon="material-symbols:calendar-view-week-rounded"
                                    width={16}
                                    aria-hidden="true"
                                />
                                <span>Calendario</span>
                            </Link>
                            {!memberOnly ? (
                                <Link
                                    href="/musician/links"
                                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-default-600 hover:text-foreground hover:bg-default-100/70 transition-colors"
                                >
                                    <Icon
                                        icon="material-symbols:add-link-rounded"
                                        width={16}
                                        aria-hidden="true"
                                    />
                                    <span>Enlaces de pago</span>
                                </Link>
                            ) : null}
                        </nav>
                    </div>

                    {!memberOnly ? (
                        <Button
                            color="primary"
                            radius="full"
                            className="font-bold shadow-soft px-4 sm:px-5 shrink-0"
                            startContent={
                                <Icon icon="material-symbols:add" width={18} />
                            }
                            onPress={() => setIsCreateOpen(true)}
                        >
                            Nueva contrata
                        </Button>
                    ) : null}
                </div>

                {/* Sub-navegación de Agenda en Mobile */}
                <nav
                    aria-label="Secciones de Agenda móvil"
                    className={`grid sm:hidden ${memberOnly ? "grid-cols-2" : "grid-cols-3"} gap-1 rounded-full border border-default-200/80 bg-content1 p-1 shadow-xs`}
                >
                    <Link
                        href="/musician/bookings"
                        aria-current="page"
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary/15 text-primary-text py-2 px-2 text-xs font-bold"
                    >
                        <Icon
                            icon="material-symbols:event-upcoming-rounded"
                            width={15}
                            aria-hidden="true"
                        />
                        <span>Reservas</span>
                    </Link>
                    <Link
                        href="/musician/calendar"
                        className="inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2 text-xs font-semibold text-default-600"
                    >
                        <Icon
                            icon="material-symbols:calendar-view-week-rounded"
                            width={15}
                            aria-hidden="true"
                        />
                        <span>Calendario</span>
                    </Link>
                    {!memberOnly ? (
                        <Link
                            href="/musician/links"
                            className="inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-2 text-xs font-semibold text-default-600"
                        >
                            <Icon
                                icon="material-symbols:add-link-rounded"
                                width={15}
                                aria-hidden="true"
                            />
                            <span>Enlaces</span>
                        </Link>
                    ) : null}
                </nav>
            </header>

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            Error al cargar las reservas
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
                            Total cotizado:
                        </span>
                        <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                            {formatCurrency(stats.quoted)}
                        </span>
                    </div>
                </div>
            </div>

            {/* 3. Layout Maestro-Detalle (Lista compacta a la izquierda + Panel de detalle a la derecha en Desktop / Bottom Sheet en Mobile) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                {/* Columna Izquierda: Buscador + Lista agrupada por fecha */}
                <div className="flex flex-col gap-3 min-w-0">
                    <search aria-label="Buscar reservas">
                        <Input
                            aria-label="Buscar reservas por evento, cliente o lugar"
                            value={query}
                            onValueChange={(val) => {
                                setQuery(val);
                                setPage(1);
                            }}
                            placeholder="Buscar por evento, cliente o lugar..."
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
                                    {memberOnly
                                        ? "Cuando te asocien a un evento aparecerá aquí."
                                        : "Cuando recibas solicitudes aparecerán aquí, o crea una contrata con los datos de tu cliente."}
                                </p>
                                {!memberOnly ? (
                                    <Button
                                        color="primary"
                                        variant="flat"
                                        radius="full"
                                        size="sm"
                                        className="mx-auto font-semibold"
                                        startContent={
                                            <Icon
                                                icon="material-symbols:add"
                                                width={16}
                                            />
                                        }
                                        onPress={() => setIsCreateOpen(true)}
                                    >
                                        Nueva contrata
                                    </Button>
                                ) : null}
                            </CardBody>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-3">
                            {dateGroups.map((group) => (
                                <div
                                    key={group.eventDate}
                                    className="flex flex-col gap-2"
                                >
                                    <div className="flex items-center justify-between px-1 pt-1 text-xs">
                                        <span
                                            className={`font-bold ${
                                                group.isToday
                                                    ? "text-primary-text"
                                                    : "text-default-600"
                                            }`}
                                        >
                                            {group.headerLabel}
                                        </span>
                                        <span className="text-default-500 font-medium">
                                            {group.items.length}{" "}
                                            {group.items.length === 1
                                                ? "evento"
                                                : "eventos"}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        {group.items.map((booking) => {
                                            const isMember =
                                                booking.viewer_role === "member";
                                            const urgent =
                                                needsMusicianAction(booking);
                                            const isSelected =
                                                activeSelectedBooking?.id ===
                                                booking.id;

                                            return (
                                                <BookingAgendaListItem
                                                    key={booking.id}
                                                    booking={booking}
                                                    role="musician"
                                                    urgent={urgent}
                                                    isSelected={isSelected}
                                                    memberBadge={isMember}
                                                    onSelect={() => {
                                                        handleSelectBooking(
                                                            booking.id,
                                                        );
                                                        if (
                                                            typeof window !==
                                                                "undefined" &&
                                                            window.innerWidth <
                                                                1024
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
                                </div>
                            ))}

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

                {/* Columna Derecha (Desktop): Panel de Detalle Persistente */}
                <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)]">
                    {activeSelectedBooking ? (
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                {(() => {
                                    const isMember =
                                        activeSelectedBooking.viewer_role ===
                                        "member";
                                    const memberPending =
                                        isMember &&
                                        activeSelectedBooking.member_invite_status ===
                                            "pending";
                                    const urgent = needsMusicianAction(
                                        activeSelectedBooking,
                                    );
                                    const canCancel =
                                        !isMember &&
                                        isCancellableBookingStatus(
                                            activeSelectedBooking.status,
                                        );

                                    return (
                                        <BookingDetailPreviewContent
                                            key={activeSelectedBooking.id}
                                            booking={activeSelectedBooking}
                                            role="musician"
                                            urgent={urgent}
                                            primaryActionLabel={
                                                memberPending
                                                    ? "Responder convocatoria"
                                                    : isMember
                                                      ? "Ver detalle"
                                                      : actionLabel(
                                                            activeSelectedBooking,
                                                        )
                                            }
                                            detailHref={`/musician/bookings?id=${activeSelectedBooking.id}`}
                                            canCancel={canCancel}
                                            onCancel={() =>
                                                setCancelTargetId(
                                                    activeSelectedBooking.id,
                                                )
                                            }
                                            onBookingUpdated={(updated) => {
                                                setBookings((prev) =>
                                                    prev.map((b) =>
                                                        b.id === updated.id
                                                            ? updated
                                                            : b,
                                                    ),
                                                );
                                            }}
                                            memberBadge={isMember}
                                        />
                                    );
                                })()}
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
                                        Selecciona una reserva de tu agenda
                                    </h2>
                                    <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                        Haz clic en cualquier evento de la lista para ver su ubicación, datos del cliente, contrato, equipo y resumen económico.
                                    </p>
                                </div>
                                {!memberOnly ? (
                                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                        <Button
                                            color="primary"
                                            radius="full"
                                            className="font-bold shadow-soft px-5"
                                            startContent={
                                                <Icon
                                                    icon="material-symbols:add"
                                                    width={18}
                                                />
                                            }
                                            onPress={() => setIsCreateOpen(true)}
                                        >
                                            Nueva contrata
                                        </Button>
                                    </div>
                                ) : null}
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>

            {/* Bottom Sheet (Mobile) al tocar una reserva */}
            {activeSelectedBooking ? (
                <BookingMobileSheet
                    key={activeSelectedBooking.id}
                    isOpen={isMobileSheetOpen}
                    onOpenChange={setIsMobileSheetOpen}
                    booking={activeSelectedBooking}
                    role="musician"
                    urgent={needsMusicianAction(activeSelectedBooking)}
                    primaryActionLabel={
                        activeSelectedBooking.viewer_role === "member" &&
                        activeSelectedBooking.member_invite_status === "pending"
                            ? "Responder convocatoria"
                            : activeSelectedBooking.viewer_role === "member"
                              ? "Ver detalle"
                              : actionLabel(activeSelectedBooking)
                    }
                    detailHref={`/musician/bookings?id=${activeSelectedBooking.id}`}
                    canCancel={
                        activeSelectedBooking.viewer_role !== "member" &&
                        isCancellableBookingStatus(activeSelectedBooking.status)
                    }
                    onCancel={() => {
                        setIsMobileSheetOpen(false);
                        setCancelTargetId(activeSelectedBooking.id);
                    }}
                    onBookingUpdated={(updated) => {
                        setBookings((prev) =>
                            prev.map((b) =>
                                b.id === updated.id ? updated : b,
                            ),
                        );
                    }}
                    memberBadge={activeSelectedBooking.viewer_role === "member"}
                />
            ) : null}
        </div>
    );
}
