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
 * Hace visible en todo momento si el perfil fue despublicado, si hay que volver a subir el documento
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

    const documentRejected = profile.identity_status === "rejected";

    // Publicado y con acceso: todo en orden. El documento en revisión no oculta nada, así que no se avisa aquí.
    if (status === "published" && isVerified && !documentRejected) {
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
        title = "Tu cuenta no está habilitada y tu perfil no aparece en Chivapp";
        description =
            reason ||
            "El equipo de Chivapp retiró el acceso de tu cuenta. Revisa el motivo en tus notificaciones o escríbenos a soporte.";
        ctaLabel = "Revisar mi perfil";
    } else if (status === "published") {
        icon = "mdi:card-account-details-outline";
        title = "No pudimos verificar tu documento";
        description = `${
            (profile.identity_rejection_reason || "").trim() || "Sube otra vez una foto clara de tu documento."
        } Tu perfil sigue publicado.`;
        ctaLabel = "Subir documento";
    } else if (status === "draft" && reason) {
        tone = "danger";
        icon = "mdi:eye-off-outline";
        title = "Tu perfil fue despublicado temporalmente";
        description = `Motivo: ${reason}`;
        ctaLabel = "Corregir y publicar";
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
                        href={documentRejected && status === "published" ? "/musician/profile?section=documents" : "/musician/profile"}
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
