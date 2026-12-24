import Link from "next/link";
import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import { SUPPORT_EMAIL } from "@/lib/booking-status";

/** Cuenta con el acceso retirado: activar el perfil no la vuelve a publicar, así que se dice la verdad. */
export default function AccessRevokedNotice() {
    return (
        <div role="alert" className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-3xl border border-danger/30 bg-danger/5 p-6">
            <Icon icon="mdi:shield-alert-outline" width={32} className="text-danger-text" aria-hidden="true" />
            <h1 className="text-xl font-bold text-foreground">Tu cuenta no está habilitada</h1>
            <p className="text-sm text-default-700">
                El equipo de Chivapp retiró el acceso y tu perfil no aparece en las búsquedas. El motivo está en tus
                notificaciones y en tu correo. Si ya lo corregiste o crees que es un error, escríbenos y lo revisamos.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                    as="a"
                    href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Revisar el acceso de mi cuenta")}`}
                    color="primary"
                    radius="full"
                    className="min-h-11 font-semibold"
                >
                    Escribir a {SUPPORT_EMAIL}
                </Button>
                <Button as={Link} href="/musician/notifications" variant="flat" radius="full" className="min-h-11 font-semibold">
                    Ver el motivo
                </Button>
            </div>
        </div>
    );
}
