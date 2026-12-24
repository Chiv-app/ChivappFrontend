"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Chip, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/contexts/auth-context";
import { useConfirm } from "@/hooks/use-confirm";

export function isSafeGoogleOAuthUrl(url: string): boolean {
    try {
        const parsed = new URL(url);
        return (
            parsed.protocol === "https:" &&
            parsed.hostname === "accounts.google.com"
        );
    } catch {
        return false;
    }
}

export default function CalendarConnectionCard() {
    const { user, refresh } = useAuth();
    const [loading, setLoading] = useState(false);
    const { confirm, confirmDialog } = useConfirm();
    const [disconnecting, setDisconnecting] = useState(false);

    const isConnected = user?.has_connected_calendar;

    async function handleConnect() {
        setLoading(true);
        try {
            const res = await apiFetch<{auth_url: string}>('/calendar-auth/url');
            if (res && res.auth_url && isSafeGoogleOAuthUrl(res.auth_url)) {
                window.location.href = res.auth_url;
            } else {
                throw new Error("No se recibio URL segura de Google");
            }
        } catch {
            addToast({
                title: "Error de conexión",
                description: "No se pudo iniciar la conexión con Google Calendar.",
                color: "danger",
            });
            setLoading(false);
        }
    }

    async function handleDisconnect() {
        const accepted = await confirm({
            title: "¿Desvincular Google Calendar?",
            description: "Tus próximas reservas ya no se agregarán a tu calendario ni se enviarán a tus integrantes.",
            confirmLabel: "Desvincular",
        });
        if (!accepted) return;
        setDisconnecting(true);
        try {
            await apiFetch('/calendar-auth/disconnect', { method: "DELETE" });
            await refresh();
            addToast({
                title: "Calendario desvinculado",
                description: "Ya no se sincronizarán nuevas reservas.",
                color: "success",
            });
        } catch {
            addToast({
                title: "Error al desvincular",
                description: "Ocurrió un error al intentar desconectar Google Calendar.",
                color: "danger",
            });
        } finally {
            setDisconnecting(false);
        }
    }

    return (
        <Card className="border border-default-200/70 shadow-soft mt-6">
            <CardHeader className="flex flex-col items-start gap-1 px-6 pt-6">
                <h2 className="text-lg font-bold text-foreground">Google Calendar (Agendas)</h2>
                <p className="text-sm text-default-500">
                    Conecta tu calendario para sincronizar automáticamente las agendas de tus eventos pagados y enviarlas a tus integrantes.
                </p>
            </CardHeader>
            <CardBody className="gap-3 px-6 pb-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default-200 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <Icon icon="logos:google-calendar" width={22} className="shrink-0" />
                        <div className="min-w-0 flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-foreground">Google Calendar</p>
                            {isConnected && (
                                <Chip size="sm" color="success" variant="flat" className="shrink-0 whitespace-nowrap">
                                    Conectado
                                </Chip>
                            )}
                        </div>
                    </div>
                    
                    {!isConnected && (
                        <Button
                            size="sm"
                            color="primary"
                            variant="flat"
                            radius="lg"
                            className="shrink-0 whitespace-nowrap"
                            isLoading={loading}
                            onPress={handleConnect}
                        >
                            Conectar
                        </Button>
                    )}
                    {isConnected && (
                        <Button
                            size="sm"
                            color="danger"
                            variant="light"
                            radius="lg"
                            className="shrink-0 whitespace-nowrap"
                            isLoading={disconnecting}
                            onPress={handleDisconnect}
                        >
                            Desvincular
                        </Button>
                    )}
                </div>
                {confirmDialog}
            </CardBody>
        </Card>
    );
}



