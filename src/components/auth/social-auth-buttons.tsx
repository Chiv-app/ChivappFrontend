"use client";

import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";

type Props = {
    intent?: "login" | "link";
    className?: string;
    onBeforeNavigate?: () => void;
};

function oauthStartUrl(provider: "google" | "facebook", intent: "login" | "link") {
    const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
    return `${base}/auth/oauth/${provider}/start?intent=${intent}`;
}

export default function SocialAuthButtons({
    intent = "login",
    className = "",
    onBeforeNavigate,
}: Props) {
    return (
        <div className={`flex flex-col gap-2.5 w-full ${className}`}>
            <Button
                as="a"
                href={oauthStartUrl("google", intent)}
                onClick={onBeforeNavigate}
                variant="bordered"
                radius="lg"
                size="lg"
                className="font-semibold border-default-300/90 dark:border-default-200 bg-content1 shadow-xs text-foreground hover:bg-default-100/80 transition-colors w-full min-h-12"
                startContent={<Icon icon="logos:google-icon" width={18} />}
            >
                Continuar con Google
            </Button>
            <Button
                as="a"
                href={oauthStartUrl("facebook", intent)}
                onClick={onBeforeNavigate}
                variant="bordered"
                radius="lg"
                size="lg"
                className="font-semibold border-default-300/90 dark:border-default-200 bg-content1 shadow-xs text-foreground hover:bg-default-100/80 transition-colors w-full min-h-12"
                startContent={<Icon icon="logos:facebook" width={19} />}
            >
                Continuar con Facebook
            </Button>
        </div>
    );
}
