"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { useAuth } from "@/contexts/auth-context";
import { endSharing, getSharingBookingId, stopSharing, subscribeSharing } from "@/lib/live-sharing";

/** Aviso fijo mientras se comparte la ubicación, en cualquier pantalla. */
export default function LiveSharingBanner() {
    const { user, isLoading } = useAuth();
    const bookingId = useSyncExternalStore(subscribeSharing, getSharingBookingId, () => null);
    const [isStopping, setIsStopping] = useState(false);

    useEffect(() => {
        if (!isLoading && !user) endSharing();
    }, [isLoading, user]);

    if (!bookingId) return null;

    async function handleStop() {
        setIsStopping(true);
        try {
            await stopSharing();
            addToast({ title: "Dejaste de compartir tu ubicación", color: "success" });
        } catch {
            addToast({ title: "No se pudo detener", description: "Revisa tu conexión e inténtalo de nuevo.", color: "danger" });
        } finally {
            setIsStopping(false);
        }
    }

    return (
        <div
            role="status"
            className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[60] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-success/40 bg-content1 py-1 pl-4 pr-1 shadow-soft"
        >
            <Icon icon="lucide:map-pin" width={16} className="shrink-0 text-success-text" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground">Compartiendo tu ubicación</span>
            <Button
                size="sm"
                color="danger"
                variant="flat"
                radius="full"
                className="min-h-10 font-semibold"
                isLoading={isStopping}
                onPress={() => void handleStop()}
            >
                Detener
            </Button>
        </div>
    );
}
