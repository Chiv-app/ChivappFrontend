"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
    Button,
    Chip,
    Input,
    Select,
    SelectItem,
    Table,
    TableBody,
    TableCell,
    TableColumn,
    TableHeader,
    TableRow,
    addToast,
} from "@heroui/react";
import AdminCancelBookingModal from "@/components/admin/admin-cancel-booking-modal";
import AdminPageHeader from "@/components/admin/admin-page-header";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import {
    disableAdminBookingShare,
    getAdminBookings,
    getAdminRefunds,
    verifyAdminBookingPayment,
} from "@/lib/admin";
import { formatPeruDate, formatPeruTime } from "@/lib/date-utils";
import {
    BOOKING_STATUS_COLORS,
    BOOKING_STATUS_LABELS,
    formatCurrency,
    getBookingStatusChipVariant,
} from "@/lib/booking-labels";
import { UI } from "@/lib/ui-classes";
import type { AdminBookingOut, BookingStatus } from "@/types/api";

const STATUS_FILTERS: Array<{ key: string; label: string }> = [
    { key: "all", label: "Todos" },
    { key: "requested", label: "Solicitadas" },
    { key: "accepted", label: "Cotizadas" },
    { key: "contract_pending", label: "Contrato pendiente" },
    { key: "contract_signed", label: "Contrato firmado" },
    { key: "payment_retained", label: "Confirmadas" },
    { key: "change_pending", label: "Cambio pendiente" },
    { key: "in_progress", label: "En evento" },
    { key: "payment_released", label: "Pago liberado" },
    { key: "completed", label: "Completadas" },
    { key: "cancelled", label: "Canceladas" },
    { key: "refund_pending_approval", label: "Reembolso por aprobar" },
    { key: "refund_processing", label: "Reembolso por transferir" },
    { key: "stale_requested_no_response", label: "Sin respuesta del músico (más de 72 h)" },
    { key: "stale_unpaid_expired", label: "Sin pago (más de 7 días)" },
    { key: "stale_unconfirmed_payment", label: "Pago sin confirmar" },
];

const REFUND_PENDING_FILTER = "refund_pending_approval";
const REFUND_TRANSFER_FILTER = "refund_processing";
const STALE_PREFIX = "stale_";

/** Traduce el filtro elegido en la lista a los parámetros del API. */
function filterToParams(status: string) {
    if (status === REFUND_PENDING_FILTER) {
        return { refund_status: "pending_approval" };
    }
    if (status === REFUND_TRANSFER_FILTER) {
        return { refund_status: "processing" };
    }
    if (status.startsWith(STALE_PREFIX)) {
        return { stale: status.slice(STALE_PREFIX.length) };
    }
    return { status: status === "all" ? undefined : status };
}
const PAGE_SIZE = 100;

export default function AdminBookingsPage() {
    const [bookings, setBookings] = useState<AdminBookingOut[]>([]);
    const [q, setQ] = useState("");
    const [status, setStatus] = useState("all");
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
    const [disableShareTarget, setDisableShareTarget] = useState<AdminBookingOut | null>(null);
    const [disablingShare, setDisablingShare] = useState(false);
    const [refundCounts, setRefundCounts] = useState<{ approve: number; transfer: number } | null>({
        approve: 0,
        transfer: 0,
    });
    const [verifyingId, setVerifyingId] = useState<string | null>(null);

    const loadRefundCounts = useCallback(async () => {
        try {
            const tasks = await getAdminRefunds();
            const approve = tasks.filter((task) => task.kind === "cancellation_approval").length;
            setRefundCounts({ approve, transfer: tasks.length - approve });
        } catch {
            setRefundCounts(null);
        }
    }, []);

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const data = await getAdminBookings({
                q: q.trim() || undefined,
                ...filterToParams(status),
                skip: 0,
                limit: PAGE_SIZE,
            });
            setBookings(data);
            setHasMore(data.length === PAGE_SIZE);
        } catch (err) {
            setBookings([]);
            setHasMore(false);
            setLoadError(
                err instanceof Error
                    ? err.message
                    : "No se pudieron cargar las reservas.",
            );
        } finally {
            setLoading(false);
        }
        void loadRefundCounts();
    }, [q, status, loadRefundCounts]);

    async function loadMore() {
        setLoadingMore(true);
        try {
            const data = await getAdminBookings({
                q: q.trim() || undefined,
                ...filterToParams(status),
                skip: bookings.length,
                limit: PAGE_SIZE,
            });
            setBookings((current) => [...current, ...data]);
            setHasMore(data.length === PAGE_SIZE);
        } catch (err) {
            addToast({
                title: "No se pudieron cargar más reservas",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setLoadingMore(false);
        }
    }

    useEffect(() => {
        const t = window.setTimeout(() => {
            void load();
        }, 250);
        return () => window.clearTimeout(t);
    }, [load]);

    async function handleDisableShare(booking: AdminBookingOut) {
        try {
            const updated = await disableAdminBookingShare(booking.id);
            setBookings((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            );
            addToast({ title: "Enlace público desactivado", color: "success" });
        } catch (error) {
            addToast({
                title: "No se pudo desactivar el enlace",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        }
    }

    async function handleVerifyPayment(booking: AdminBookingOut) {
        setVerifyingId(booking.id);
        try {
            const result = await verifyAdminBookingPayment(booking.id);
            setBookings((current) =>
                current.map((item) => (item.id === result.booking.id ? result.booking : item)),
            );
            addToast({
                title:
                    result.result === "confirmed"
                        ? "Pago confirmado"
                        : result.result === "already_confirmed"
                          ? "El pago ya estaba confirmado"
                          : "Sin pago aprobado",
                description: result.message,
                color:
                    result.result === "confirmed" || result.result === "already_confirmed"
                        ? "success"
                        : "warning",
            });
        } catch (error) {
            addToast({
                title: "No se pudo verificar el pago",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setVerifyingId(null);
        }
    }

    function handleCancelled(updated: AdminBookingOut) {
        setBookings((current) =>
            current.map((item) => (item.id === updated.id ? updated : item)),
        );
    }

    return (
        <div className="flex flex-col gap-6">
            <AdminPageHeader
                title="Operaciones de reservas"
                description="Sigue cada reserva: avance, pagos con Mercado Pago, enlaces públicos, cancelaciones y reembolsos."
                actions={
                    refundCounts === null ? (
                        <Chip color="danger" variant="flat">
                            Reembolsos: no disponible
                        </Chip>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            <Button
                                className="min-h-11"
                                variant="flat"
                                color={refundCounts.approve > 0 ? "warning" : "default"}
                                onPress={() => setStatus(REFUND_PENDING_FILTER)}
                            >
                                {refundCounts.approve}{" "}
                                {refundCounts.approve === 1 ? "reembolso" : "reembolsos"} por aprobar
                            </Button>
                            <Button
                                as={Link}
                                href="/admin/payments?tab=refunds"
                                className="min-h-11"
                                variant="flat"
                                color={refundCounts.transfer > 0 ? "warning" : "default"}
                            >
                                {refundCounts.transfer}{" "}
                                {refundCounts.transfer === 1 ? "reembolso" : "reembolsos"} por transferir
                            </Button>
                        </div>
                    )
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            Error al cargar las reservas
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button size="sm" color="danger" variant="flat" onPress={load}>
                        Reintentar
                    </Button>
                </div>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-3">
                <Input
                    label="Buscar"
                    placeholder="Evento, ciudad, músico o email"
                    value={q}
                    onValueChange={setQ}
                    variant="bordered"
                    className="flex-1"
                />
                <Select
                    label="Estado"
                    selectedKeys={new Set([status])}
                    onSelectionChange={(keys) => {
                        if (keys === "all") return;
                        setStatus(Array.from(keys)[0]?.toString() ?? "all");
                    }}
                    variant="bordered"
                    className="sm:w-64"
                >
                    {STATUS_FILTERS.map((item) => (
                        <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                </Select>
                <Button color="primary" radius="lg" className="sm:self-end" onPress={load}>
                    Actualizar
                </Button>
            </div>

            <div className={UI.tablePanel}>
                <Table
                    aria-label="Reservas"
                    removeWrapper
                    classNames={{ base: "min-w-[720px]" }}
                >
                    <TableHeader>
                        <TableColumn>Evento</TableColumn>
                        <TableColumn>Músico y cliente</TableColumn>
                        <TableColumn>Estado</TableColumn>
                        <TableColumn>Monto</TableColumn>
                        <TableColumn>Alertas</TableColumn>
                        <TableColumn>Acciones</TableColumn>
                    </TableHeader>
                    <TableBody
                        emptyContent={loading ? "Cargando…" : loadError ? "No se pudieron cargar las reservas." : "Sin reservas"}
                        isLoading={loading}
                        items={bookings}
                    >
                        {(booking) => {
                            const statusKey = booking.status as BookingStatus;
                            return (
                                <TableRow key={booking.id}>
                                    <TableCell>
                                        <div>
                                            <p className="font-medium">{booking.event_type}</p>
                                            <p className="text-xs text-default-500">
                                                {formatPeruDate(booking.event_date)} a las {formatPeruTime(booking.start_time)} ·{" "}
                                                {booking.location_city ||
                                                    booking.location_address}
                                            </p>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-xs space-y-1">
                                            <p>
                                                <span className="text-default-500">Músico: </span>
                                                {booking.musician_name || "—"}
                                            </p>
                                            <p>
                                                <span className="text-default-500">Cliente: </span>
                                                {booking.contractor_name || "—"}
                                            </p>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="sm"
                                            variant={
                                                BOOKING_STATUS_COLORS[statusKey]
                                                    ? getBookingStatusChipVariant(statusKey)
                                                    : "flat"
                                            }
                                            color={
                                                BOOKING_STATUS_COLORS[statusKey] ?? "default"
                                            }
                                        >
                                            {BOOKING_STATUS_LABELS[statusKey] ??
                                                booking.status}
                                        </Chip>
                                    </TableCell>
                                    <TableCell className="text-sm">
                                        {booking.price_agreed != null
                                            ? formatCurrency(Number(booking.price_agreed))
                                            : "—"}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-1">
                                            {booking.share_enabled ? (
                                                <Chip size="sm" color="success" variant="flat">
                                                    Enlace público
                                                </Chip>
                                            ) : null}
                                            {booking.change_requested_by ? (
                                                <Chip size="sm" color="warning" variant="flat">
                                                    Cambio
                                                </Chip>
                                            ) : null}
                                            {booking.cancellation_refund_status === "pending_approval" ? (
                                                <Chip size="sm" color="warning" variant="flat">
                                                    Reembolso por aprobar
                                                </Chip>
                                            ) : booking.cancellation_refund_status === "failed" ||
                                              booking.cancellation_refund_status === "processing" ? (
                                                <Chip size="sm" color="warning" variant="flat">
                                                    Reembolso por transferir
                                                </Chip>
                                            ) : null}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                as={Link}
                                                href={`/admin/bookings/${booking.id}`}
                                                size="sm"
                                                color="primary"
                                                variant="flat"
                                            >
                                                Ver detalle
                                            </Button>
                                            {["accepted", "contract_pending", "contract_signed"].includes(
                                                booking.status,
                                            ) ? (
                                                <Button
                                                    size="sm"
                                                    color="secondary"
                                                    variant="flat"
                                                    isLoading={verifyingId === booking.id}
                                                    onPress={() => void handleVerifyPayment(booking)}
                                                >
                                                    Verificar pago
                                                </Button>
                                            ) : null}
                                            {booking.share_enabled ? (
                                                <Button
                                                    size="sm"
                                                    variant="flat"
                                                    onPress={() =>
                                                        setDisableShareTarget(booking)
                                                    }
                                                >
                                                    Desactivar enlace
                                                </Button>
                                            ) : null}
                                            {booking.status !== "cancelled" &&
                                            booking.status !== "completed" ? (
                                                <Button
                                                    size="sm"
                                                    color="danger"
                                                    variant="flat"
                                                    onPress={() => setCancelTargetId(booking.id)}
                                                >
                                                    Cancelar
                                                </Button>
                                            ) : null}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        }}
                    </TableBody>
                </Table>
            </div>

            {hasMore && !loading ? (
                <div className="flex justify-center">
                    <Button
                        variant="flat"
                        color="primary"
                        radius="lg"
                        isLoading={loadingMore}
                        onPress={loadMore}
                    >
                        Cargar más ({bookings.length} mostradas)
                    </Button>
                </div>
            ) : null}

            <AdminCancelBookingModal
                bookingId={cancelTargetId}
                isOpen={cancelTargetId != null}
                onOpenChange={(open) => {
                    if (!open) setCancelTargetId(null);
                }}
                onCancelled={handleCancelled}
            />

            <ConfirmDialog
                isOpen={disableShareTarget != null}
                onOpenChange={(open) => {
                    if (!open) setDisableShareTarget(null);
                }}
                title="¿Desactivar el enlace público de la reserva?"
                description={`Quien tenga el enlace de «${disableShareTarget?.event_type || "la reserva"}» ya no podrá abrirlo.`}
                confirmLabel="Desactivar enlace"
                color="warning"
                isLoading={disablingShare}
                onConfirm={async () => {
                    if (!disableShareTarget) return;
                    setDisablingShare(true);
                    try {
                        await handleDisableShare(disableShareTarget);
                        setDisableShareTarget(null);
                    } finally {
                        setDisablingShare(false);
                    }
                }}
            />
        </div>
    );
}
