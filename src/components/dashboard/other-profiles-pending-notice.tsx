"use client";

import { useEffect, useState } from "react";
import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";
import { setActiveProfileId } from "@/lib/active-profile";
import { listOtherProfilesPending } from "@/lib/bookings";
import type { OtherProfilePending } from "@/types/api";

/** La lista muestra solo el perfil activo: avisa si otro perfil tiene reservas por atender. */
export default function OtherProfilesPendingNotice() {
    const [profiles, setProfiles] = useState<OtherProfilePending[]>([]);

    useEffect(() => {
        let cancelled = false;
        void listOtherProfilesPending()
            .then((data) => {
                if (!cancelled) setProfiles(data);
            })
            .catch(() => {
                // El aviso es adicional: si falla, la lista del perfil activo sigue completa.
            });
        return () => {
            cancelled = true;
        };
    }, []);

    if (profiles.length === 0) return null;

    return (
        <ul className="flex flex-col gap-2">
            {profiles.map((profile) => (
                <li
                    key={profile.profile_id}
                    className="flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                    <p className="flex items-start gap-2 text-sm text-foreground">
                        <Icon
                            icon="material-symbols:notifications-outline-rounded"
                            width={20}
                            className="shrink-0 text-warning-text"
                            aria-hidden="true"
                        />
                        <span>
                            <strong>{profile.profile_name}</strong> tiene {profile.pending_count}{" "}
                            {profile.pending_count === 1 ? "reserva" : "reservas"} por atender.
                        </span>
                    </p>
                    <Button
                        variant="flat"
                        color="primary"
                        radius="full"
                        className="min-h-11 shrink-0 font-semibold"
                        onPress={() => {
                            // Recarga completa: menú, sesión y lista pasan al otro perfil.
                            setActiveProfileId(profile.profile_id);
                            window.location.assign(
                                `/musician/bookings?id=${encodeURIComponent(profile.booking_id)}`,
                            );
                        }}
                    >
                        Ver con ese perfil
                    </Button>
                </li>
            ))}
        </ul>
    );
}
