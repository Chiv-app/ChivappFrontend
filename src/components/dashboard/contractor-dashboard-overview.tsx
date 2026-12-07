"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody, Chip } from "@heroui/react";
import { Icon } from "@iconify/react";
import DashboardModuleCard from "@/components/dashboard/dashboard-module-card";
import {
    DashboardKpiStrip,
    DashboardModuleHeader,
} from "@/components/dashboard/dashboard-module-header";
import { useNotifications } from "@/contexts/notifications-context";
import { formatCurrency } from "@/lib/booking-labels";
import { CONTRACTOR_MODULES } from "@/lib/dashboard-nav";
import {
    getNotificationActionLabel,
    getNotificationHref,
    getNotificationIcon,
} from "@/lib/notification-routes";
import type { NotificationOut } from "@/types/api";

type Props = {
    isVerified: boolean;
    activeBookings?: number;
    unreadNotifications?: number;
    bookingNotifications?: NotificationOut[];
    pendingOperations?: number;
    netOut?: number;
    retainedExpenses?: number;
};

export default function ContractorDashboardOverview({
    isVerified,
    activeBookings = 0,
    unreadNotifications = 0,
    bookingNotifications = [],
    pendingOperations = 0,
    netOut = 0,
    retainedExpenses = 0,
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
                title="Resumen"
                subtitle="Gestiona tus reservas, operaciones, dinero y notificaciones en un solo panel."
                actions={
                    <>
                        <Button
                            as={Link}
                            href="/contractor/operations"
                            variant="bordered"
                            radius="full"
                            className="font-semibold border-default-300"
                            startContent={
                                <Icon
                                    icon="material-symbols:receipt-long"
                                    width={18}
                                />
                            }
                        >
                            Ver operaciones
                        </Button>
                        <Button
                            as={Link}
                            href="/contractor/bookings"
                            color="primary"
                            radius="full"
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:event-available"
                                    width={18}
                                />
                            }
                        >
                            Ver reservas
                        </Button>
                    </>
                }
            />

            {!isVerified && (
                <Card className="border border-warning/30 bg-warning/5 shadow-soft">
                    <CardBody className="gap-3 p-5">
                        <h2 className="text-base font-bold text-foreground">
                            Verificación de identidad pendiente
                        </h2>
                        <p className="text-xs sm:text-sm text-default-500">
                            Puedes explorar músicos y solicitar reservas libremente. Sin embargo, para <b>chatear directamente</b> y <b>compartir tu ubicación</b> con los músicos, necesitas completar tu verificación de identidad.
                        </p>
                        <Link
                            href="/contractor/profile"
                            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-primary"
                        >
                            Completar perfil
                            <Icon icon="material-symbols:arrow-forward" width={16} height={16} />
                        </Link>
                    </CardBody>
                </Card>
            )}

            <DashboardKpiStrip
                items={[
                    {
                        key: "pending",
                        label: "Por atender",
                        value: pendingOperations,
                        dotClass: "bg-warning",
                        href: "/contractor/operations",
                    },
                    {
                        key: "active",
                        label: "Reservas activas",
                        value: activeBookings,
                        dotClass: "bg-primary",
                        href: "/contractor/bookings",
                    },
                    {
                        key: "unread",
                        label: "Sin leer",
                        value: unreadNotifications,
                        dotClass: "bg-secondary",
                        href: "/contractor/notifications",
                    },
                ]}
                summaryLabel={`Neto (${formatCurrency(retainedExpenses)} protegido):`}
                summaryValue={formatCurrency(netOut)}
                summaryHref="/contractor/operations"
            />

            {recentBookingAlerts.length > 0 ? (
                <section className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-xl font-bold text-foreground">
                                Prioridad ahora
                            </h2>
                            <p className="text-sm text-default-500 mt-1">
                                Alertas sin leer sobre tus cotizaciones, contratos y pagos.
                            </p>
                        </div>
                        <Button
                            as={Link}
                            href="/contractor/notifications"
                            variant="flat"
                            radius="lg"
                            size="sm"
                            className="font-semibold"
                        >
                            Ver todas
                        </Button>
                    </div>
                    <div className="flex flex-col gap-3">
                        {recentBookingAlerts.map((notification) => {
                            const href = getNotificationHref(notification, "contractor");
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
                                                    "contractor",
                                                )}
                                            </p>
                                        ) : null}
                                    </div>
                                    <Chip size="sm" color="primary" variant="flat">
                                        Nueva
                                    </Chip>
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
                                    className="border border-primary/30 bg-primary/5 shadow-soft"
                                >
                                    {body}
                                </Card>
                            );
                        })}
                    </div>
                </section>
            ) : null}

            <div>
                <h2 className="text-xl font-bold text-foreground mb-1">
                    Módulos principales
                </h2>
                <p className="text-sm text-default-500 mb-4">
                    Tus contrataciones, calendario y pagos protegidos en un solo lugar.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    {CONTRACTOR_MODULES.map((module) => (
                        <DashboardModuleCard
                            key={module.title}
                            module={module}
                            locked={!!module.requiresVerification && !isVerified}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
