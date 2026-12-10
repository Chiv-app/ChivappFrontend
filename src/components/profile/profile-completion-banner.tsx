"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody } from "@heroui/react";
import { useAuth } from "@/contexts/auth-context";
import { useIsClient } from "@/hooks/use-is-client";
import {
    getContractorProfileStatus,
    getMusicianProfileStatus,
} from "@/lib/profiles";
import type { ProfileValidationOut } from "@/types/api";

export const ONBOARDING_DEFERRED_STORAGE_KEY = "chivapp_onboarding_deferred";

function isOnboardingDeferred(): boolean {
    try {
        return window.sessionStorage.getItem(ONBOARDING_DEFERRED_STORAGE_KEY) === "1";
    } catch {
        return false;
    }
}

function shouldShowBanner(validation: ProfileValidationOut): boolean {
    // Los integrantes tienen un perfil básico y no pasan por el flujo de 9 pasos de líder/solista.
    if (validation.is_ensemble_only) {
        return false;
    }

    if (validation.status === "pending_review" || validation.status === "rejected") {
        return true;
    }

    // Publicado pero fuera de las búsquedas por falta de ciudad o tarifa: avisar al músico.
    if (
        validation.status === "published" &&
        validation.is_public &&
        validation.is_listed === false
    ) {
        return true;
    }

    // Ya verificado: no bloquear con el banner de verificación.
    if (validation.status === "published" && validation.is_public) {
        return false;
    }

    if (!validation.can_submit) {
        return true;
    }

    return !validation.is_public;
}

export default function ProfileCompletionBanner({
    className = "mb-6 sm:mb-8",
}: {
    className?: string;
}) {
    const isClient = useIsClient();
    const router = useRouter();
    const { user, isLoading } = useAuth();
    const [validation, setValidation] = useState<ProfileValidationOut | null>(null);
    const [statusError, setStatusError] = useState(false);

    useEffect(() => {
        if (!isClient || isLoading || !user) return;

        if (user.role === "musician") {
            getMusicianProfileStatus()
                .then((data) => {
                    setValidation(data);
                    setStatusError(false);
                })
                .catch(() => {
                    setValidation(null);
                    setStatusError(true);
                });
            return;
        }

        if (user.role === "contractor") {
            getContractorProfileStatus()
                .then((data) => {
                    setValidation(data);
                    setStatusError(false);
                })
                .catch(() => {
                    setValidation(null);
                    setStatusError(true);
                });
        }
    }, [user, isLoading, isClient]);

    // Un músico que dejó el perfil a medias entra directo a la guía,
    // salvo si eligió explícitamente "Salir / Completar más tarde" en esta sesión.
    const deferred = isClient && isOnboardingDeferred();
    const needsOnboarding =
        user?.role === "musician" &&
        !user.is_ensemble_member &&
        validation?.status === "draft" &&
        !validation.is_ensemble_only &&
        !deferred;

    useEffect(() => {
        if (needsOnboarding) router.replace("/musician/onboarding");
    }, [needsOnboarding, router]);

    // SSR + hydration: always empty so late auth resolution cannot mismatch HTML.
    if (
        !isClient ||
        isLoading ||
        !user ||
        user.role === "admin" ||
        (user.role === "musician" && user.is_ensemble_member)
    ) {
        return null;
    }

    // En borrador, «Continuar perfil» retoma la guía de alta; el perfil completo se ve al terminarla.
    const profileHref =
        user.role === "musician"
            ? needsOnboarding
                ? "/musician/onboarding"
                : "/musician/profile"
            : validation?.status === "draft"
              ? "/contractor/onboarding"
              : "/contractor/profile";

    if (statusError) {
        return (
            <section className={className}>
                <Card className="border border-danger/30 bg-danger/10 shadow-soft rounded-2xl">
                    <CardBody className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 p-4 sm:p-5">
                        <div className="min-w-0">
                            <p className="font-semibold text-foreground text-sm sm:text-base">
                                No pudimos cargar el estado de tu perfil
                            </p>
                            <p className="text-sm text-default-600 mt-1 text-pretty">
                                Entra a tu panel para completar o revisar tu información.
                            </p>
                        </div>
                        <Button
                            as={Link}
                            href={profileHref}
                            color="primary"
                            radius="full"
                            className="font-semibold w-full sm:w-auto shrink-0 px-5"
                        >
                            Ir a mi perfil
                        </Button>
                    </CardBody>
                </Card>
            </section>
        );
    }

    if (!validation || !shouldShowBanner(validation)) {
        return null;
    }

    const completed = validation.steps.filter((step) => step.completed).length;
    const total = validation.steps.length;

    return (
        <section className={className}>
            <Card className="border border-warning/35 bg-warning/10 backdrop-blur-sm shadow-soft rounded-2xl">
                <CardBody className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 p-4 sm:p-5">
                    <div className="min-w-0">
                        <p className="font-semibold text-foreground text-sm sm:text-base">
                            {user.role === "musician"
                                ? "Completa tu perfil de músico (0 % comisión — cobras el 100 % de tu tarifa)"
                                : "Completa tu verificación de contratista"}
                        </p>
                        <p className="text-sm text-default-600 mt-1 text-pretty">
                            Llevas {completed} de {total} pasos listos.
                            {validation.status === "pending_review"
                                ? " Tu perfil está en revisión (plazo estimado: 24–48 h hábiles). Recibirás un correo en cuanto sea aprobado."
                                : validation.status === "rejected"
                                  ? " Tu perfil fue rechazado; revisa los comentarios y reenvíalo."
                                  : validation.is_public && validation.is_listed === false
                                  ? " Tu perfil no aparece en las búsquedas porque falta tu ciudad o tu tarifa. Complétalas para volver a aparecer."
                                  : validation.is_public
                                    ? " Tu perfil está publicado, pero faltan requisitos nuevos por completar."
                                    : " Termina los pasos pendientes para verificar y activar tu perfil automáticamente."}
                        </p>
                    </div>
                    <Button
                        as={Link}
                        href={profileHref}
                        color="warning"
                        radius="full"
                        className="font-bold w-full sm:w-auto shrink-0 px-5"
                    >
                        {validation.status === "pending_review"
                            ? "Ver estado"
                            : "Continuar perfil"}
                    </Button>
                </CardBody>
            </Card>
        </section>
    );
}
