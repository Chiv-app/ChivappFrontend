"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardBody, Chip, Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import DashboardModuleCard from "@/components/dashboard/dashboard-module-card";
import {
    DashboardKpiStrip,
    DashboardModuleHeader,
} from "@/components/dashboard/dashboard-module-header";
import { useNotifications } from "@/contexts/notifications-context";
import { MUSICIAN_MODULES } from "@/lib/dashboard-nav";
import { formatCurrency } from "@/lib/booking-labels";
import {
    getNotificationActionLabel,
    getNotificationHref,
    getNotificationIcon,
} from "@/lib/notification-routes";
import type { NotificationOut } from "@/types/api";

type Props = {
    isVerified: boolean;
    isEnsembleMember?: boolean;
    pendingBookings?: number | null;
    unreadNotifications?: number;
    bookingNotifications?: NotificationOut[];
    releasedEarnings?: number | null;
    retainedEarnings?: number | null;
};

export default function MusicianDashboardOverview({
    isVerified,
    isEnsembleMember = false,
    pendingBookings = null,
    unreadNotifications = 0,
    bookingNotifications = [],
    releasedEarnings = null,
    retainedEarnings = null,
}: Props) {
    const router = useRouter();
    const { markRead } = useNotifications();
    const recentBookingAlerts = bookingNotifications
        .filter((notification) => !notification.is_read)
        .slice(0, 4);

    async function handleOpenAlert(notificationId: string, href: string) {
        await markRead(notificationId).catch(() => undefined);
        router.push(href);
    }

    return (
        <div className="w-full flex flex-col gap-5">
            <DashboardModuleHeader
                title={
                    isVerified
                        ? "Resumen"
                        : "Publica tu perfil"
                }
                subtitle={
                    isVerified
                        ? "Atiende lo urgente, sigue tus presentaciones y controla el dinero que genera cada show."
                        : "Completa tus datos básicos para recibir reservas y cobrar por Chivapp."
                }
                actions={
                    isVerified ? (
                        <>
                            <Button
                                as={Link}
                                href="/musician/earnings"
                                variant="flat"
                                radius="full"
                                className="font-semibold"
                                startContent={
                                    <Icon
                                        icon="material-symbols:payments"
                                        width={18}
                                    />
                                }
                            >
                                Ver ingresos
                            </Button>
                            <Button
                                as={Link}
                                href="/musician/bookings"
                                color="primary"
                                radius="full"
                                className="font-bold shadow-soft"
                                startContent={
                                    <Icon
                                        icon="material-symbols:calendar-month"
                                        width={18}
                                    />
                                }
                            >
                                Ver reservas
                            </Button>
                        </>
                    ) : null
                }
            />

            {isVerified ? (
                <DashboardKpiStrip
                    items={[
                        {
                            key: "pending",
                            label: "Por atender",
                            value: pendingBookings ?? "—",
                            dotClass: "bg-warning",
                            href: "/musician/bookings",
                        },
                        {
                            key: "retained",
                            label: "Por cobrar",
                            value: (retainedEarnings == null ? "—" : formatCurrency(retainedEarnings)),
                            dotClass: "bg-primary",
                            href: "/musician/earnings",
                        },
                        {
                            key: "unread",
                            label: "Sin leer",
                            value: unreadNotifications,
                            dotClass: "bg-secondary",
                            href: "/musician/notifications",
                        },
                    ]}
                    summaryLabel="Total cobrado:"
                    summaryValue={(releasedEarnings == null ? "—" : formatCurrency(releasedEarnings))}
                    summaryHref="/musician/earnings"
                />
            ) : (
                <Card className="border border-warning/30 bg-warning/5 shadow-soft">
                    <CardBody className="gap-4 p-6">
                        <h2 className="text-lg font-bold text-foreground">
                            Falta publicar tu perfil
                        </h2>
                        <p className="text-sm text-default-500">
                            Las reservas, los ingresos y las notificaciones se habilitan apenas
                            publiques tu perfil. No tienes que esperar ninguna revisión.
                        </p>
                        <Button
                            as={Link}
                            href="/musician/profile"
                            color="warning"
                            variant="flat"
                            radius="full"
                            className="w-fit font-semibold"
                        >
                            Ir a mi perfil
                        </Button>
                    </CardBody>
                </Card>
            )}

            {isVerified && ((pendingBookings ?? 0) > 0 || recentBookingAlerts.length > 0) ? (
                <section className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-foreground">
                                Prioridad ahora
                            </h2>
                            <p className="text-sm text-default-500 mt-1">
                                Lo que más conviene atender primero.
                            </p>
                        </div>
                        <Button
                            as={Link}
                            href="/musician/bookings"
                            variant="flat"
                            radius="lg"
                            size="sm"
                            className="font-semibold"
                        >
                            Ver agenda
                        </Button>
                    </div>

                    <div className="flex flex-col gap-3">
                        {(pendingBookings ?? 0) > 0 ? (
                            <Card
                                as={Link}
                                href="/musician/bookings"
                                isPressable
                                className="border border-warning/30 bg-warning/5 shadow-soft"
                            >
                                <CardBody className="flex flex-row items-center gap-4 p-5">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning-text">
                                        <Icon
                                            icon="material-symbols:calendar-add-on"
                                            width={22}
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-foreground">
                                            {pendingBookings}{" "}
                                            {pendingBookings === 1
                                                ? "reserva requiere tu atención"
                                                : "reservas requieren tu atención"}
                                        </p>
                                        <p className="text-sm text-default-600 mt-1">
                                            Cotiza, revisa contratos o responde cambios.
                                        </p>
                                    </div>
                                    <Icon
                                        icon="material-symbols:arrow-forward"
                                        width={20}
                                        className="text-default-400 shrink-0"
                                    />
                                </CardBody>
                            </Card>
                        ) : null}

                        {recentBookingAlerts.map((notification) => {
                            const href = getNotificationHref(notification, "musician");
                            const body = (
                                <CardBody className="flex flex-row items-start gap-4 p-5">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
                                        <Icon
                                            icon={getNotificationIcon(notification.type)}
                                            width={20}
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-foreground">
                                            {notification.title}
                                        </p>
                                        <p className="text-sm text-default-600 mt-1 line-clamp-2">
                                            {notification.message}
                                        </p>
                                        {href ? (
                                            <p className="text-xs font-semibold text-primary mt-2">
                                                {getNotificationActionLabel(
                                                    notification.type,
                                                    "musician",
                                                )}
                                            </p>
                                        ) : null}
                                    </div>
                                    {!notification.is_read ? (
                                        <Chip size="sm" color="primary" variant="flat">
                                            Nueva
                                        </Chip>
                                    ) : null}
                                </CardBody>
                            );

                            if (href) {
                                return (
                                    <Card
                                        key={notification.id}
                                        isPressable
                                        onPress={() => void handleOpenAlert(notification.id, href)}
                                        className="border border-primary/30 bg-primary/5 shadow-soft text-left"
                                    >
                                        {body}
                                    </Card>
                                );
                            }

                            return (
                                <Card
                                    key={notification.id}
                                    className={`border shadow-soft ${
                                        notification.is_read
                                            ? "border-default-200"
                                            : "border-primary/30 bg-primary/5"
                                    }`}
                                >
                                    {body}
                                </Card>
                            );
                        })}
                    </div>
                </section>
            ) : null}

            <section>
                <div className="mb-4">
                    <h2 className="text-xl font-bold text-foreground">
                        Módulos principales
                    </h2>
                    <p className="text-sm text-default-500 mt-1">
                        Accesos directos a lo que usas día a día.
                    </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    {MUSICIAN_MODULES.map((module) => (
                        <DashboardModuleCard
                            key={module.title}
                            module={module}
                            locked={
                                (!!module.requiresVerification && !isVerified) ||
                                (isEnsembleMember &&
                                    ![
                                        "Agenda y Reservas",
                                        "Finanzas y Reportes",
                                        "Reservas",
                                        "Ingresos",
                                    ].includes(module.title))
                            }
                        />
                    ))}
                </div>
            </section>
        </div>
    );
}
