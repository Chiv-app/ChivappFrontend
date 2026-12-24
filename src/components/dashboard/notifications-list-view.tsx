"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardBody, Chip, Tab, Tabs, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { DashboardModuleHeader } from "@/components/dashboard/dashboard-module-header";
import { useAuth } from "@/contexts/auth-context";
import { useNotifications } from "@/contexts/notifications-context";
import {
    getNotificationActionLabel,
    getNotificationHref,
    getNotificationIcon,
    isBookingNotification,
} from "@/lib/notification-routes";
import { formatDateTime } from "@/lib/date-utils";
import type { UserRole } from "@/types/api";

function canManageNotifications(
    role: UserRole | undefined,
): role is Extract<UserRole, "musician" | "contractor" | "admin"> {
    return role === "musician" || role === "contractor" || role === "admin";
}

export default function NotificationsListView() {
    const router = useRouter();
    const { user } = useAuth();
    const {
        notifications,
        unreadCount,
        isLoading,
        isLoadingMore,
        hasMore,
        error,
        refresh,
        loadMore,
        markRead,
        markAllRead,
    } = useNotifications();
    const [actionId, setActionId] = useState<string | null>(null);
    const [isMarkingAll, setIsMarkingAll] = useState(false);
    const [filter, setFilter] = useState<"unread" | "all">("unread");

    async function handleMarkAllRead() {
        setIsMarkingAll(true);
        try {
            await markAllRead();
            addToast({
                title: "Notificaciones actualizadas",
                description: "Todas las notificaciones se marcaron como leídas.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo marcar como leída",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsMarkingAll(false);
        }
    }

    async function handleMarkRead(id: string) {
        setActionId(id);
        try {
            await markRead(id);
        } catch (error) {
            addToast({
                title: "No se pudo marcar como leída",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setActionId(null);
        }
    }

    async function openNotification(id: string, href: string | null) {
        const notification = notifications.find((item) => item.id === id);
        if (!notification) return;

        setActionId(id);
        try {
            if (!notification.is_read) {
                await markRead(id);
            }
            if (href) {
                router.push(href);
            }
        } catch (error) {
            addToast({
                title: "No se pudo marcar como leída",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setActionId(null);
        }
    }

    if (isLoading && notifications.length === 0) {
        return (
            <div className="w-full h-64 rounded-4xl bg-content1 border border-default-200 animate-pulse" />
        );
    }

    const role = canManageNotifications(user?.role) ? user.role : null;
    const unreadNotifications = notifications.filter((item) => !item.is_read);
    const displayedNotifications = filter === "unread" ? unreadNotifications : notifications;
    const bookingAlerts = unreadNotifications.filter((notification) =>
        isBookingNotification(notification.type),
    );

    return (
        <div className="w-full flex flex-col gap-4">
            <DashboardModuleHeader
                title="Notificaciones"
                subtitle="Alertas sobre verificación de perfil, reservas, cotizaciones, contratos y pagos."
                actions={
                    unreadCount > 0 ? (
                        <Button
                            color="primary"
                            variant="flat"
                            radius="full"
                            size="sm"
                            className="font-semibold"
                            isLoading={isMarkingAll}
                            onPress={() => void handleMarkAllRead()}
                        >
                            Marcar todas como leídas ({unreadCount})
                        </Button>
                    ) : null
                }
            />

            {error ? (
                <Card className="border border-danger/30 bg-danger/5 shadow-soft">
                    <CardBody className="gap-3 p-5">
                        <p className="font-semibold text-foreground">
                            No se pudieron cargar las notificaciones
                        </p>
                        <p className="text-sm text-default-600">{error}</p>
                        <Button
                            size="sm"
                            color="danger"
                            variant="flat"
                            radius="lg"
                            className="w-fit"
                            onPress={() => void refresh()}
                        >
                            Reintentar
                        </Button>
                    </CardBody>
                </Card>
            ) : null}

            {role && bookingAlerts.length > 0 ? (
                <Card className="border border-primary/20 bg-primary/5 shadow-soft">
                    <CardBody className="gap-2 p-5">
                        <p className="text-sm font-semibold text-foreground">
                            {role === "musician"
                                ? "Solicitudes y reservas"
                                : "Tus reservas activas"}
                        </p>
                        <p className="text-sm text-default-600">
                            {bookingAlerts.length}{" "}
                            {bookingAlerts.length === 1 ? "alerta" : "alertas"} relacionadas con
                            reservas. Abre cada una para ver el detalle.
                        </p>
                    </CardBody>
                </Card>
            ) : null}

            {!error ? (
                <Tabs
                    aria-label="Filtrar notificaciones"
                    selectedKey={filter}
                    onSelectionChange={(key) => setFilter(key === "all" ? "all" : "unread")}
                    color="primary"
                    variant="underlined"
                    classNames={{ tabList: "gap-6" }}
                >
                    <Tab
                        key="unread"
                        title={
                            <span className="inline-flex items-center gap-2 font-semibold">
                                Sin leer
                                {unreadCount > 0 ? (
                                    <Chip size="sm" color="primary" variant="flat" className="h-5 text-xs">
                                        {unreadCount}
                                    </Chip>
                                ) : null}
                            </span>
                        }
                    />
                    <Tab
                        key="all"
                        title={
                            <span className="inline-flex items-center gap-2 font-semibold">
                                Todas
                                <span className="text-xs text-default-400">({notifications.length})</span>
                            </span>
                        }
                    />
                </Tabs>
            ) : null}

            {!error && displayedNotifications.length === 0 ? (
                <Card className="border border-default-200/70 shadow-soft">
                    <CardBody className="p-8 text-center flex flex-col items-center gap-2 text-default-500">
                        <p className="font-medium text-foreground">
                            {filter === "unread"
                                ? "Estás al día, no tienes notificaciones sin leer."
                                : "No tienes notificaciones por ahora."}
                        </p>
                        {filter === "unread" && notifications.length > 0 ? (
                            <Button
                                size="sm"
                                variant="flat"
                                color="primary"
                                radius="lg"
                                onPress={() => setFilter("all")}
                            >
                                Ver historial completo ({notifications.length})
                            </Button>
                        ) : null}
                    </CardBody>
                </Card>
            ) : !error ? (
                <div className="flex flex-col gap-3">
                    {displayedNotifications.map((notification) => {
                        const href = role ? getNotificationHref(notification, role) : null;
                        const actionLabel = role
                            ? getNotificationActionLabel(notification.type, role)
                            : "Ver detalle";

                        return (
                            <Card
                                key={notification.id}
                                className={`border shadow-soft ${
                                    notification.is_read
                                        ? "border-default-200"
                                        : "border-primary/30 bg-primary/5"
                                }`}
                            >
                                <CardBody className="gap-3 p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
                                                <Icon
                                                    icon={getNotificationIcon(notification.type)}
                                                    width={20}
                                                    height={20}
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <h2 className="font-bold text-foreground">
                                                    {notification.title}
                                                </h2>
                                                <p className="text-sm text-default-600 mt-1">
                                                    {notification.message}
                                                </p>
                                                <p className="text-xs text-default-400 mt-2">
                                                    {formatDateTime(notification.created_at)}
                                                </p>
                                            </div>
                                        </div>
                                        {!notification.is_read ? (
                                            <Chip size="sm" color="primary" variant="flat">
                                                Nueva
                                            </Chip>
                                        ) : null}
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {href ? (
                                            <Button
                                                size="sm"
                                                color="primary"
                                                variant="flat"
                                                radius="lg"
                                                isLoading={actionId === notification.id}
                                                onPress={() =>
                                                    void openNotification(notification.id, href)
                                                }
                                            >
                                                {actionLabel}
                                            </Button>
                                        ) : null}
                                        {!notification.is_read ? (
                                            <Button
                                                size="sm"
                                                variant="bordered"
                                                radius="lg"
                                                isLoading={actionId === notification.id}
                                                onPress={() =>
                                                    handleMarkRead(notification.id)
                                                }
                                            >
                                                Marcar como leída
                                            </Button>
                                        ) : null}
                                    </div>
                                </CardBody>
                            </Card>
                        );
                    })}
                    {hasMore ? (
                        <div className="flex justify-center pt-2">
                            <Button
                                variant="flat"
                                radius="lg"
                                isLoading={isLoadingMore}
                                onPress={() => void loadMore()}
                            >
                                Cargar más notificaciones
                            </Button>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
