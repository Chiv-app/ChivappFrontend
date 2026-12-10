"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody, Chip, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { useAuth } from "@/contexts/auth-context";
import { useAuthModal } from "@/contexts/auth-modal-context";
import {
    claimContractorBookingAccess,
    previewContractorBookingAccess,
    type ContractorBookingAccessPreviewOut,
} from "@/lib/bookings";
import { formatBookingDate, formatBookingTime } from "@/lib/booking-labels";

type Props = {
    params: Promise<{ token: string }>;
};

export default function ContractorBookingAccessPage({ params }: Props) {
    const { token } = use(params);
    const router = useRouter();
    const { user, isLoading: isAuthLoading, logout } = useAuth();
    const { openLogin } = useAuthModal();

    const [preview, setPreview] = useState<ContractorBookingAccessPreviewOut | null>(null);
    const [loading, setLoading] = useState(true);
    const [claiming, setClaiming] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const hasStartedClaimRef = useRef(false);

    useEffect(() => {
        let cancelled = false;
        previewContractorBookingAccess(token)
            .then((data) => {
                if (!cancelled) {
                    setPreview(data);
                    setErrorMsg(null);
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setErrorMsg(
                        err instanceof Error
                            ? err.message
                            : "El enlace de acceso es inválido o ya expiró.",
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [token]);

    useEffect(() => {
        if (isAuthLoading || !user || !preview || hasStartedClaimRef.current) return;
        hasStartedClaimRef.current = true;

        let cancelled = false;
        void Promise.resolve()
            .then(() => {
                if (cancelled) return null;
                setClaiming(true);
                setErrorMsg(null);
                return claimContractorBookingAccess(token);
            })
            .then((res) => {
                if (cancelled || !res) return;
                if (res.claimed) {
                    addToast({
                        title: "Reserva vinculada a tu cuenta",
                        description:
                            "Ya puedes revisar los detalles, completar lo pendiente y firmar tu contrato.",
                        color: "success",
                    });
                }
                router.replace(`/contractor/bookings/${res.booking_id}`);
            })
            .catch((err) => {
                if (cancelled) return;
                setErrorMsg(
                    err instanceof Error
                        ? err.message
                        : "No pudimos abrir esta reserva con tu cuenta actual.",
                );
                setClaiming(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isAuthLoading, user, preview, token, router]);

    const accessPath = `/booking-access/${encodeURIComponent(token)}`;
    const registerParams = new URLSearchParams({
        role: "contractor",
        redirect: accessPath,
    });
    if (preview?.prefill_email) {
        registerParams.set("email", preview.prefill_email);
    }
    const registerHref = `/register?${registerParams.toString()}`;

    if (loading || claiming) {
        return (
            <div className="min-h-[70dvh] flex items-center justify-center px-4 py-12">
                <Card className="w-full max-w-md border border-default-200/70 shadow-soft">
                    <CardBody className="p-6 text-center items-center gap-3">
                        <Icon
                            icon="svg-spinners:ring-resize"
                            width={32}
                            className="text-primary"
                        />
                        <p className="text-sm font-semibold text-foreground">
                            {claiming
                                ? "Abriendo tu reserva…"
                                : "Verificando enlace de reserva…"}
                        </p>
                    </CardBody>
                </Card>
            </div>
        );
    }

    if (errorMsg || !preview) {
        return (
            <div className="min-h-[70dvh] flex items-center justify-center px-4 py-12">
                <Card className="w-full max-w-md border border-danger/30 shadow-soft">
                    <CardBody className="p-6 text-center items-center gap-4">
                        <div className="size-12 rounded-2xl bg-danger/10 text-danger flex items-center justify-center">
                            <Icon icon="material-symbols:error-outline" width={28} />
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-lg font-bold text-foreground">
                                No pudimos abrir la reserva
                            </h1>
                            <p className="text-sm text-default-600 leading-relaxed">
                                {errorMsg || "El enlace de acceso es inválido o ya expiró."}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            {user ? (
                                <Button
                                    color="primary"
                                    radius="full"
                                    onPress={async () => {
                                        await logout();
                                        hasStartedClaimRef.current = false;
                                        setErrorMsg(null);
                                    }}
                                >
                                    Cambiar de cuenta
                                </Button>
                            ) : null}
                            <Button
                                as={Link}
                                href="/"
                                color={user ? "default" : "primary"}
                                variant={user ? "flat" : "solid"}
                                radius="full"
                            >
                                Ir al inicio
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    return (
        <div className="min-h-[75dvh] flex items-center justify-center px-4 py-10">
            <Card className="w-full max-w-lg border border-default-200/80 shadow-soft">
                <CardBody className="p-6 sm:p-7 gap-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                            <Chip size="sm" color="primary" variant="flat">
                                Acceso directo a tu reserva
                            </Chip>
                            <h1 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
                                {preview.event_type} con {preview.musician_name}
                            </h1>
                        </div>
                        <div className="size-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <Icon icon="material-symbols:event-available-outline" width={24} />
                        </div>
                    </div>

                    <div className="rounded-2xl border border-default-200 bg-default-50/70 p-4 flex flex-col gap-1.5 text-sm">
                        {preview.event_date ? (
                            <p className="font-semibold text-foreground flex items-center gap-2">
                                <Icon
                                    icon="material-symbols:calendar-today-outline"
                                    width={17}
                                    className="text-primary shrink-0"
                                />
                                <span>
                                    {formatBookingDate(preview.event_date)}
                                    {preview.start_time
                                        ? ` · ${formatBookingTime(preview.start_time)}`
                                        : ""}
                                </span>
                            </p>
                        ) : null}
                        <p className="text-xs text-default-600 leading-relaxed">
                            Para proteger tus datos y permitirte revisar el contrato, completar los detalles pendientes o confirmar la reserva, inicia sesión o crea tu cuenta de contratista en segundos.
                        </p>
                    </div>

                    <div className="flex flex-col gap-2.5">
                        <Button
                            color="primary"
                            radius="full"
                            size="lg"
                            className="font-bold"
                            startContent={
                                <Icon icon="material-symbols:login-rounded" width={20} />
                            }
                            onPress={() =>
                                openLogin({
                                    redirect: accessPath,
                                    defaultRole: "contractor",
                                })
                            }
                        >
                            Iniciar sesión y ver reserva
                        </Button>
                        <Button
                            as={Link}
                            href={registerHref}
                            variant="bordered"
                            radius="full"
                            size="lg"
                            className="font-semibold"
                            startContent={
                                <Icon icon="material-symbols:person-add-outline" width={20} />
                            }
                        >
                            Crear cuenta de contratista gratis
                        </Button>
                    </div>

                    {preview.prefill_email ? (
                        <p className="text-xs text-center text-default-500">
                            Correo registrado en la reserva:{" "}
                            <span className="font-semibold text-foreground">
                                {preview.prefill_email}
                            </span>
                        </p>
                    ) : null}
                </CardBody>
            </Card>
        </div>
    );
}
