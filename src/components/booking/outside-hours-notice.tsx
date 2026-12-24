"use client";

import { useEffect, useState } from "react";
import { getMyAvailability } from "@/lib/availability";
import { validateBookingAgainstAvailability } from "@/lib/availability-calendar";
import type { AvailabilityOut } from "@/types/api";

/** Avisa al músico que esa hora está fuera de su horario publicado. No le impide continuar: decide él. */
export default function OutsideHoursNotice({ eventDate, startTime }: { eventDate: string; startTime: string }) {
    const [slots, setSlots] = useState<AvailabilityOut[]>([]);

    useEffect(() => {
        let cancelled = false;
        getMyAvailability()
            .then((data) => {
                if (!cancelled) setSlots(data);
            })
            .catch(() => undefined); // Es solo un aviso: sin él, el formulario sigue igual.
        return () => {
            cancelled = true;
        };
    }, []);

    if (!eventDate || !startTime || !validateBookingAgainstAvailability({ eventDate, startTime, slots })) return null;
    return (
        <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-sm text-warning-text">
            Está fuera de tu horario publicado. Puedes continuar si vas a tocar a esa hora.
        </p>
    );
}
