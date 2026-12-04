"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import EmailVerificationBanner from "@/components/auth/email-verification-banner";
import { isScrollRevealRoute } from "@/lib/scroll-reveal-routes";

export default function PublicLayoutShell({
    children,
}: {
    children: ReactNode;
}) {
    const pathname = usePathname();
    const isFullBleed = pathname === "/" || isScrollRevealRoute(pathname);

    return (
        <div
            className={
                isFullBleed
                    ? "min-h-[100dvh]"
                    : "pt-[var(--app-navbar-height)] min-h-[calc(100dvh-var(--app-navbar-height))]"
            }
        >
            <EmailVerificationBanner
                className={`px-3 sm:px-6 max-w-content mx-auto ${
                    isFullBleed ? "pt-[calc(var(--app-navbar-height)+0.75rem)]" : "pt-3"
                }`}
            />
            {children}
        </div>
    );
}
