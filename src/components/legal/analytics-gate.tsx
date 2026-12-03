"use client";

import { useSyncExternalStore } from "react";
import Script from "next/script";
import { GoogleAnalytics } from "@next/third-parties/google";
import { hasAnalyticsConsent, subscribeToCookieConsent } from "@/lib/cookie-consent";

const SAFE_CLARITY_ID = /^[a-zA-Z0-9_-]{4,32}$/;

/**
 * Carga Google Analytics y Microsoft Clarity solo después de que el usuario acepta
 * cookies en `CookieConsentBanner`. Por defecto (SSR, sin consentimiento o sin
 * localStorage) no se carga nada.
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

    if (!consented) return null;

    const cleanClarityId =
        clarityId && SAFE_CLARITY_ID.test(clarityId.trim()) ? clarityId.trim() : null;

    return (
        <>
            {gaId ? <GoogleAnalytics gaId={gaId} /> : null}
            {cleanClarityId ? (
                <Script id="microsoft-clarity" strategy="afterInteractive">
                    {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${cleanClarityId}");`}
                </Script>
            ) : null}
        </>
    );
}
