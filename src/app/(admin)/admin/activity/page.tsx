"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button, Card, CardBody, Chip, Input, Select, SelectItem, Tab, Tabs } from "@heroui/react";
import AdminPageHeader from "@/components/admin/admin-page-header";
import { getAdminActivity, listAdminAuditLogs } from "@/lib/admin";
import { formatDateTime } from "@/lib/date-utils";
import type { AdminActivityItem, AdminAuditLogOut, BookingStatus } from "@/types/api";
import { BOOKING_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/booking-labels";

const TYPE_LABEL: Record<string, string> = {
    user_registered: "Usuario",
    musician_submitted: "Músico",
    contractor_submitted: "Contratista",
    booking_updated: "Reserva",
    payment_event: "Pago",
};

function formatSubtitle(item: AdminActivityItem): string | null {
    if (!item.subtitle) return null;
    
    if (item.type === "booking_updated") {
        const parts = item.subtitle.split(" · ");
        if (parts.length >= 2) {
            const statusKey = parts[0] as BookingStatus;
            const label = BOOKING_STATUS_LABELS[statusKey] || parts[0];
            return `${label} · ${parts.slice(1).join(" · ")}`;
        }
    }
    
    if (item.type === "payment_event") {
        const statusKey = item.subtitle;
        const label = PAYMENT_STATUS_LABELS[statusKey] || statusKey;
        return label;
    }
    
    return item.subtitle;
}

const ACTIVITY_PAGE_SIZE = 50;

const TARGET_TYPE_OPTIONS = [
    { key: "all", label: "Todos los tipos" },
    { key: "booking", label: "Reservas" },
    { key: "payment", label: "Pagos" },
    { key: "user", label: "Usuarios" },
    { key: "musician_profile", label: "Perfiles de músico" },
    { key: "contractor_profile", label: "Perfiles de contratista" },
    { key: "support_ticket", label: "Tickets de soporte" },
];

export default function AdminActivityPage() {
    const [activeTab, setActiveTab] = useState<"activity" | "audit">("activity");
    const [activity, setActivity] = useState<AdminActivityItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [auditLogs, setAuditLogs] = useState<AdminAuditLogOut[]>([]);
    const [auditLoading, setAuditLoading] = useState(false);
    const [auditLoadingMore, setAuditLoadingMore] = useState(false);
    const [auditHasMore, setAuditHasMore] = useState(false);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [auditTargetType, setAuditTargetType] = useState<string>("all");
    const [auditActionFilter, setAuditActionFilter] = useState<string>("");

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const batch = await getAdminActivity(ACTIVITY_PAGE_SIZE, 0);
            setActivity(batch);
            setHasMore(batch.length === ACTIVITY_PAGE_SIZE);
        } catch (err) {
            setActivity([]);
            setHasMore(false);
            setLoadError(
                err instanceof Error
                    ? err.message
                    : "No se pudo cargar la actividad reciente.",
            );
        } finally {
            setLoading(false);
        }
    }, []);

    const loadAudit = useCallback(async () => {
        setAuditLoading(true);
        setAuditError(null);
        try {
            const batch = await listAdminAuditLogs({
                target_type: auditTargetType !== "all" ? auditTargetType : undefined,
                action: auditActionFilter.trim() || undefined,
                limit: ACTIVITY_PAGE_SIZE,
                skip: 0,
            });
            setAuditLogs(batch);
            setAuditHasMore(batch.length === ACTIVITY_PAGE_SIZE);
        } catch (err) {
            setAuditLogs([]);
            setAuditHasMore(false);
            setAuditError(
                err instanceof Error
                    ? err.message
                    : "No se pudo cargar la auditoría administrativa.",
            );
        } finally {
            setAuditLoading(false);
        }
    }, [auditTargetType, auditActionFilter]);

    async function handleLoadMoreAudit() {
        if (auditLoadingMore || !auditHasMore) return;
        setAuditLoadingMore(true);
        try {
            const nextBatch = await listAdminAuditLogs({
                target_type: auditTargetType !== "all" ? auditTargetType : undefined,
                action: auditActionFilter.trim() || undefined,
                limit: ACTIVITY_PAGE_SIZE,
                skip: auditLogs.length,
            });
            setAuditLogs((prev) => [...prev, ...nextBatch]);
            setAuditHasMore(nextBatch.length === ACTIVITY_PAGE_SIZE);
        } catch (err) {
            setAuditError(
                err instanceof Error
                    ? err.message
                    : "No se pudieron cargar más registros de auditoría.",
            );
        } finally {
            setAuditLoadingMore(false);
        }
    }

    async function handleLoadMore() {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        try {
            const nextBatch = await getAdminActivity(ACTIVITY_PAGE_SIZE, activity.length);
            setActivity((prev) => [...prev, ...nextBatch]);
            setHasMore(nextBatch.length === ACTIVITY_PAGE_SIZE);
        } catch (err) {
            setLoadError(
                err instanceof Error
                    ? err.message
                    : "No se pudo cargar más actividad.",
            );
        } finally {
            setLoadingMore(false);
        }
    }

    useEffect(() => {
        const t = window.setTimeout(() => {
            void load();
        }, 0);
        return () => window.clearTimeout(t);
    }, [load]);

    useEffect(() => {
        if (activeTab !== "audit") return;
        const t = window.setTimeout(() => {
            void loadAudit();
        }, 0);
        return () => window.clearTimeout(t);
    }, [activeTab, loadAudit]);

    return (
        <div className="flex flex-col gap-6">
            <AdminPageHeader
                title="Actividad y auditoría"
                description="Movimientos recientes de la plataforma y registro inmutable de acciones administrativas."
                actions={
                    <Button
                        color="primary"
                        radius="lg"
                        onPress={activeTab === "audit" ? loadAudit : load}
                        isLoading={activeTab === "audit" ? auditLoading : loading}
                    >
                        Actualizar
                    </Button>
                }
            />

            <Tabs
                selectedKey={activeTab}
                onSelectionChange={(key) => setActiveTab(String(key) as "activity" | "audit")}
                color="primary"
                variant="underlined"
                aria-label="Vistas de actividad"
            >
                <Tab key="activity" title="Actividad general" />
                <Tab key="audit" title="Auditoría administrativa" />
            </Tabs>

            {activeTab === "activity" ? (
                <>
                    {loadError ? (
                        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-semibold text-danger">
                                    Error al cargar la actividad
                                </p>
                                <p className="text-xs text-default-600">{loadError}</p>
                            </div>
                            <Button size="sm" color="danger" variant="flat" onPress={load}>
                                Reintentar
                            </Button>
                        </div>
                    ) : null}

                    <Card className="border border-default-200/70 shadow-soft">
                        <CardBody className="p-6 gap-3">
                            {loading ? (
                                <p className="text-sm text-default-500 text-center py-8">
                                    Cargando actividad…
                                </p>
                            ) : activity.length === 0 ? (
                                <p className="text-sm text-default-500 text-center py-8">
                                    {loadError
                                        ? "No se pudo cargar la actividad."
                                        : "No hay actividad reciente."}
                                </p>
                            ) : (
                                activity.map((item) => (
                                    <Link
                                        key={`${item.type}-${item.id}-${item.created_at}`}
                                        href={item.href || "/admin/activity"}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-default-200 px-4 py-3 hover:bg-default-50 transition-colors"
                                    >
                                        <div className="min-w-0 flex items-start gap-3">
                                            <Chip size="sm" variant="flat" className="shrink-0">
                                                {TYPE_LABEL[item.type] ?? item.type}
                                            </Chip>
                                            <div className="min-w-0">
                                                <p className="font-medium text-foreground truncate">
                                                    {item.title}
                                                </p>
                                                {item.subtitle ? (
                                                    <p className="text-sm text-default-500 truncate">
                                                        {formatSubtitle(item)}
                                                    </p>
                                                ) : null}
                                            </div>
                                        </div>
                                        <span className="text-xs text-default-400 shrink-0">
                                            {formatDateTime(item.created_at)}
                                        </span>
                                    </Link>
                                ))
                            )}
                            {!loading && hasMore ? (
                                <div className="pt-2 flex justify-center">
                                    <Button
                                        variant="flat"
                                        color="primary"
                                        onPress={handleLoadMore}
                                        isLoading={loadingMore}
                                    >
                                        Cargar más
                                    </Button>
                                </div>
                            ) : null}
                        </CardBody>
                    </Card>
                </>
            ) : (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <Select
                            label="Tipo de recurso"
                            selectedKeys={[auditTargetType]}
                            onSelectionChange={(keys) => {
                                const first = Array.from(keys)[0];
                                setAuditTargetType(first ? String(first) : "all");
                            }}
                            variant="bordered"
                            size="sm"
                        >
                            {TARGET_TYPE_OPTIONS.map((opt) => (
                                <SelectItem key={opt.key}>{opt.label}</SelectItem>
                            ))}
                        </Select>
                        <Input
                            label="Filtrar por acción exacta"
                            placeholder="Ej. booking.force_complete"
                            value={auditActionFilter}
                            onValueChange={setAuditActionFilter}
                            variant="bordered"
                            size="sm"
                            isClearable
                        />
                        <div className="flex items-end">
                            <Button
                                color="primary"
                                variant="flat"
                                radius="lg"
                                onPress={() => void loadAudit()}
                                isLoading={auditLoading}
                                className="w-full sm:w-auto"
                            >
                                Aplicar filtros
                            </Button>
                        </div>
                    </div>

                    {auditError ? (
                        <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-semibold text-danger">
                                    Error al cargar la auditoría
                                </p>
                                <p className="text-xs text-default-600">{auditError}</p>
                            </div>
                            <Button size="sm" color="danger" variant="flat" onPress={loadAudit}>
                                Reintentar
                            </Button>
                        </div>
                    ) : null}

                    <Card className="border border-default-200/70 shadow-soft">
                        <CardBody className="p-6 gap-3">
                            {auditLoading ? (
                                <p className="text-sm text-default-500 text-center py-8">
                                    Cargando registros de auditoría…
                                </p>
                            ) : auditLogs.length === 0 ? (
                                <p className="text-sm text-default-500 text-center py-8">
                                    No hay registros de auditoría con los filtros seleccionados.
                                </p>
                            ) : (
                                auditLogs.map((log) => (
                                    <div
                                        key={log.id}
                                        className="rounded-2xl border border-default-200 px-4 py-3 flex flex-col gap-2"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                <Chip size="sm" color="primary" variant="flat">
                                                    {log.action}
                                                </Chip>
                                                {log.target_type ? (
                                                    <Chip size="sm" variant="flat">
                                                        {log.target_type}
                                                    </Chip>
                                                ) : null}
                                                {log.target_id ? (
                                                    <span className="text-xs font-mono text-default-500 truncate max-w-[220px]">
                                                        {log.target_id}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <span className="text-xs text-default-400 shrink-0">
                                                {formatDateTime(log.created_at)}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-default-500">
                                            <span>Admin: {log.admin_email || "Sistema"}</span>
                                            {log.ip_address ? <span>IP: {log.ip_address}</span> : null}
                                        </div>
                                        {log.after_state && Object.keys(log.after_state).length > 0 ? (
                                            <pre className="text-[11px] bg-default-100/70 rounded-xl p-2.5 overflow-x-auto text-default-700">
                                                {JSON.stringify(log.after_state, null, 2)}
                                            </pre>
                                        ) : null}
                                    </div>
                                ))
                            )}
                            {!auditLoading && auditHasMore ? (
                                <div className="pt-2 flex justify-center">
                                    <Button
                                        variant="flat"
                                        color="primary"
                                        onPress={handleLoadMoreAudit}
                                        isLoading={auditLoadingMore}
                                    >
                                        Cargar más registros
                                    </Button>
                                </div>
                            ) : null}
                        </CardBody>
                    </Card>
                </>
            )}
        </div>
    );
}
