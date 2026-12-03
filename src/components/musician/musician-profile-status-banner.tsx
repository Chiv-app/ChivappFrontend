"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import { useAuth } from "@/contexts/auth-context";
import { getMusicianProfile } from "@/lib/profiles";
import type { MusicianProfileOut } from "@/types/api";

/**
 * Banner persistente de estado del perfil en todo el panel del músico.
 * Hace visible en todo momento si el perfil está en revisión, observado, despublicado
 * o si la cuenta perdió su verificación, junto con el motivo del administrador y CTA de recuperación.
 */
export default function MusicianProfileStatusBanner() {
    const { user, isLoading } = useAuth();
    const pathname = usePathname();
    const [profile, setProfile] = useState<MusicianProfileOut | null>(null);

    useEffect(() => {
        if (isLoading || !user || user.role !== "musician") return;
        let cancelled = false;
        void getMusicianProfile()
            .then((data) => {
                if (!cancelled) setProfile(data);
            })
            .catch(() => {
                // Silencioso: no bloquear el resto del panel si falla la consulta
            });
        return () => {
            cancelled = true;
        };
    }, [isLoading, user, pathname]);

    if (!user || user.role !== "musician" || !profile || profile.is_ensemble_only) {
        return null;
    }

    const isProfilePage = pathname?.startsWith("/musician/profile");
    const status = profile.status;
    const reason = (profile.rejection_reason || "").trim();
    const isVerified = Boolean(user.is_verified);

    // Publicado y verificado: todo en orden, no mostrar banner de alerta.
    if (status === "published" && isVerified) {
        return null;
    }

    let tone: "warning" | "danger" = "warning";
    let icon = "mdi:clock-outline";
    let title = "";
    let description = "";
    let ctaLabel = "Ir a mi perfil";

    if (status === "published" && !isVerified) {
        tone = "danger";
        icon = "mdi:shield-alert-outline";
        title = "Tu cuenta no está verificada — tu perfil no es visible en el directorio";
        description =
            reason ||
            "La verificación de tu cuenta fue removida temporalmente. Revisa tus notificaciones o actualiza tu perfil para solicitar una nueva revisión.";
        ctaLabel = "Revisar mi perfil";
    } else if (status === "rejected") {
        tone = "danger";
        icon = "mdi:alert-circle-outline";
        title = "Tu perfil requiere correcciones para ser publicado";
        description = reason
            ? `Motivo: ${reason}`
            : "El equipo de Chivapp solicitó ajustes en tu perfil antes de aprobarlo.";
        ctaLabel = "Corregir y reenviar";
    } else if (status === "draft" && reason) {
        tone = "danger";
        icon = "mdi:eye-off-outline";
        title = "Tu perfil fue despublicado temporalmente";
        description = `Motivo: ${reason}`;
        ctaLabel = "Corregir y reenviar";
    } else if (status === "pending_review") {
        tone = "warning";
        icon = "mdi:clock-check-outline";
        title = "Tu perfil está en revisión";
        description =
            "Nuestro equipo está validando tu identidad y datos. Te avisaremos por correo y en la app apenas quede publicado.";
        ctaLabel = "Ver mi perfil";
    } else {
        // Borrador normal sin observación previa (ya tiene banner de onboarding si aplica)
        return null;
    }

    const toneClasses =
        tone === "danger"
            ? "border-danger/35 bg-danger/10 text-danger-text"
            : "border-warning/40 bg-warning/10 text-warning-text";

    return (
        <div
            role="status"
            aria-live="polite"
            className="mx-auto w-full max-w-7xl px-3 sm:px-6 pt-3"
        >
            <div
                className={`flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${toneClasses}`}
            >
                <div className="flex items-start gap-3 min-w-0">
                    <Icon icon={icon} width={22} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug">{title}</p>
                        <p className="mt-0.5 text-xs sm:text-sm opacity-90 break-words">
                            {description}
                        </p>
                    </div>
                </div>
                {!isProfilePage ? (
                    <Button
                        as={Link}
                        href="/musician/profile"
                        size="sm"
                        radius="full"
                        color={tone === "danger" ? "danger" : "warning"}
                        variant="flat"
                        className="shrink-0 font-semibold self-start sm:self-center"
                    >
                        {ctaLabel}
                    </Button>
                ) : null}
            </div>
        </div>
    );
}
