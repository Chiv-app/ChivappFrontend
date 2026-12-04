"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import {
    COOKIE_CONSENT_EVENT,
    COOKIE_CONSENT_STORAGE_KEY,
    subscribeToCookieConsent,
} from "@/lib/cookie-consent";

type ConsentState = "accepted" | "rejected" | "unset";

type ClarityWindow = Window & {
    clarity?: (...args: unknown[]) => void;
};

function getConsentState(): ConsentState {
    try {
        const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
        if (!raw) return "unset";
        const parsed = JSON.parse(raw) as { accepted?: unknown } | null;
        if (parsed?.accepted === true) return "accepted";
        if (parsed?.accepted === false) return "rejected";
        return "unset";
    } catch {
        return "unset";
    }
}

export default function CookiePreferencesControl() {
    const state = useSyncExternalStore<ConsentState>(
        subscribeToCookieConsent,
        getConsentState,
        () => "unset",
    );

    function savePreference(accepted: boolean) {
        try {
            window.localStorage.setItem(
                COOKIE_CONSENT_STORAGE_KEY,
                JSON.stringify({ accepted, at: new Date().toISOString() }),
            );
        } catch {
            // ignore
        }
        if (!accepted) {
            try {
                const win = window as ClarityWindow;
                if (typeof win.clarity === "function") {
                    win.clarity("consent", false);
                    win.clarity("stop");
                }
            } catch {
                // ignore
            }
        }
        window.dispatchEvent(new Event(COOKIE_CONSENT_EVENT));
    }

    const statusLabel =
        state === "accepted"
            ? "Analítica activada (Google Analytics y Microsoft Clarity)"
            : state === "rejected"
              ? "Solo cookies esenciales (analítica desactivada)"
              : "Aún no has guardado una preferencia (analítica desactivada por defecto)";

    return (
        <div className="rounded-xl border border-default-200 bg-content1 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
                <Icon
                    icon="material-symbols:cookie-outline"
                    className="text-xl text-primary-text shrink-0 mt-0.5"
                />
                <div className="flex flex-col gap-0.5 min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                        Tus preferencias de cookies en este navegador
                    </p>
                    <p className="text-xs text-default-500">{statusLabel}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                    size="sm"
                    variant={state === "rejected" ? "solid" : "bordered"}
                    color={state === "rejected" ? "default" : "default"}
                    radius="lg"
                    className="min-h-10 font-semibold"
                    onPress={() => savePreference(false)}
                >
                    Solo esenciales
                </Button>
                <Button
                    size="sm"
                    variant={state === "accepted" ? "solid" : "bordered"}
                    color="primary"
                    radius="lg"
                    className="min-h-10 font-semibold"
                    onPress={() => savePreference(true)}
                >
                    Aceptar analítica
                </Button>
            </div>
        </div>
    );
}
