"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { GoogleAnalytics } from "@next/third-parties/google";
import { hasAnalyticsConsent, subscribeToCookieConsent } from "@/lib/cookie-consent";

const SAFE_CLARITY_ID = /^[a-zA-Z0-9_-]{4,32}$/;

/**
 * Rutas críticas donde Microsoft Clarity NUNCA debe cargar ni grabar sesiones
 * (autenticación, administración, pagos/desembolsos, reservas privadas, WhatsApp y PII).
 */
export const CLARITY_BLOCKED_PREFIXES = [
    // Administración
    "/admin",
    // Autenticación, contraseñas, OAuth e invitaciones con token
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/set-password",
    "/magic-link",
    "/verify-email",
    "/complete-role",
    "/calendar-callback",
    "/invite",
    // Pagos, enlaces privados y finanzas
    "/pay",
    "/p",
    "/share",
    "/musician/payouts",
    "/musician/earnings",
    "/musician/reports",
    "/contractor/expenses",
    // Reservas privadas, asistente de WhatsApp, perfiles e integrantes (PII)
    "/musician/bookings",
    "/musician/assistant",
    "/musician/profile",
    "/musician/members",
    "/contractor/bookings",
    "/contractor/profile",
    "/contractor/operations",
] as const;

export function isClarityBlockedRoute(pathname: string | null | undefined): boolean {
    if (!pathname) return true;
    const normalized = pathname.toLowerCase().replace(/\/+$/, "") || "/";
    return CLARITY_BLOCKED_PREFIXES.some(
        (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
    );
}

type ClarityWindow = Window & {
    clarity?: (...args: unknown[]) => void;
};

type RuntimeAnalyticsConfig = {
    gaId?: string;
    clarityId?: string;
};

/**
 * Carga Google Analytics y Microsoft Clarity solo después de que el usuario acepta
 * cookies en `CookieConsentBanner`. Lee los IDs desde props (build-time) o desde
 * `/api/analytics/config` (variables de entorno en runtime de Cloud Run).
 * En rutas críticas bloquea Clarity, aplica enmascaramiento global y detiene cualquier
 * sesión previa activa tras navegación SPA.
 */
export default function AnalyticsGate({
    gaId,
    clarityId,
}: {
    gaId?: string;
    clarityId?: string;
}) {
    const pathname = usePathname();
    const isClarityBlocked = isClarityBlockedRoute(pathname);
    const consented = useSyncExternalStore(
        subscribeToCookieConsent,
        hasAnalyticsConsent,
        () => false,
    );
    const [runtimeConfig, setRuntimeConfig] = useState<RuntimeAnalyticsConfig | null>(null);

    const needsRuntimeLookup =
        consented && (!gaId || (!clarityId && !isClarityBlocked)) && runtimeConfig === null;

    useEffect(() => {
        if (!isClarityBlocked) {
            document.documentElement.removeAttribute("data-clarity-mask");
            return;
        }
        // Defensa en profundidad: enmascara todo el DOM y detiene Clarity si ya había
        // arrancado en una página pública antes de navegar por SPA a una ruta crítica.
        document.documentElement.setAttribute("data-clarity-mask", "true");
        try {
            const win = window as ClarityWindow;
            if (typeof win.clarity === "function") {
                win.clarity("stop");
            }
        } catch {
            // ignore
        }
        return () => {
            document.documentElement.removeAttribute("data-clarity-mask");
        };
    }, [isClarityBlocked]);

    useEffect(() => {
        if (!needsRuntimeLookup) return;
        let cancelled = false;
        void fetch("/api/analytics/config")
            .then((res) => (res.ok ? res.json() : null))
            .then((data: RuntimeAnalyticsConfig | null) => {
                if (!cancelled) {
                    setRuntimeConfig({
                        gaId: data?.gaId || "",
                        clarityId: data?.clarityId || "",
                    });
                }
            })
            .catch(() => {
                if (!cancelled) setRuntimeConfig({ gaId: "", clarityId: "" });
            });
        return () => {
            cancelled = true;
        };
    }, [needsRuntimeLookup]);

    if (!consented) return null;

    const effectiveGaId = (gaId || runtimeConfig?.gaId || "").trim();
    const rawClarityId = (clarityId || runtimeConfig?.clarityId || "").trim();
    const effectiveClarityId =
        !isClarityBlocked && rawClarityId && SAFE_CLARITY_ID.test(rawClarityId)
            ? rawClarityId
            : "";

    return (
        <>
            {effectiveGaId ? <GoogleAnalytics gaId={effectiveGaId} /> : null}
            {effectiveClarityId ? (
                <Script id="microsoft-clarity" strategy="afterInteractive">
                    {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${effectiveClarityId}");`}
                </Script>
            ) : null}
        </>
    );
}
