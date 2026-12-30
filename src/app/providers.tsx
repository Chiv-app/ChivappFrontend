"use client";

import dynamic from "next/dynamic";
import { HeroUIProvider, ToastProvider } from "@heroui/react";
import { LazyMotion, MotionConfig, domAnimation } from "framer-motion";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import PasswordSetupGate from "@/components/auth/password-setup-gate";
import LiveSharingBanner from "@/components/booking/live-sharing-banner";
import CookieConsentBanner from "@/components/legal/cookie-consent-banner";
import { AuthProvider } from "@/contexts/auth-context";
import { AuthModalProvider } from "@/contexts/auth-modal-context";
import { NotificationsProvider } from "@/contexts/notifications-context";
import { setupIcons } from "@/lib/icon-setup";

const HelpWidget = dynamic(() => import("@/components/support/help-widget"), {
    ssr: false,
});

setupIcons();

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <NextThemesProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
        >
            <HeroUIProvider locale="es-PE">
                <LazyMotion features={domAnimation}>
                    <MotionConfig reducedMotion="user">
                        {/* La descripción hereda el color del título: el tono claro de HeroUI no se lee sobre el fondo suave. */}
                        <ToastProvider toastProps={{ classNames: { description: "text-inherit" } }} />
                        <AuthProvider>
                            <NotificationsProvider>
                                <CookieConsentBanner />
                                <HelpWidget />
                                <LiveSharingBanner />
                                <AuthModalProvider>
                                    <PasswordSetupGate>{children}</PasswordSetupGate>
                                </AuthModalProvider>
                            </NotificationsProvider>
                        </AuthProvider>
                    </MotionConfig>
                </LazyMotion>
            </HeroUIProvider>
        </NextThemesProvider>
    );
}
