"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Script from "next/script";
import { GoogleAnalytics } from "@next/third-parties/google";
import { hasAnalyticsConsent, subscribeToCookieConsent } from "@/lib/cookie-consent";

const SAFE_CLARITY_ID = /^[a-zA-Z0-9_-]{4,32}$/;

type RuntimeAnalyticsConfig = {
    gaId?: string;
    clarityId?: string;
};

/**
 * Carga Google Analytics y Microsoft Clarity solo después de que el usuario acepta
 * cookies en `CookieConsentBanner`. Lee los IDs desde props (build-time) o desde
 * `/api/analytics/config` (variables de entorno en runtime de Cloud Run).
 */
export default function AnalyticsGate({
    gaId,
    clarityId,
}: {
    gaId?: string;
    clarityId?: string;
}) {
    const consented = useSyncExternalStore(
        subscribeToCookieConsent,
        hasAnalyticsConsent,
        () => false,
    );
    const [runtimeConfig, setRuntimeConfig] = useState<RuntimeAnalyticsConfig | null>(null);

    const needsRuntimeLookup = consented && (!gaId || !clarityId) && runtimeConfig === null;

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
        rawClarityId && SAFE_CLARITY_ID.test(rawClarityId) ? rawClarityId : "";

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
