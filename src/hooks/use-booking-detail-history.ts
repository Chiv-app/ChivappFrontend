"use client";

import { useCallback, useEffect, useRef } from "react";

type Params = {
    pathname: string;
    isSheetOpen: boolean;
    setIsSheetOpen: (open: boolean) => void;
};

/**
 * En el celular el detalle de una reserva tapa la lista: «atrás» debe cerrarlo y volver a la lista,
 * no salir de Reservas. Al abrirlo se agrega una entrada al historial; al cerrarlo se retira.
 */
export function useBookingDetailHistory({ pathname, isSheetOpen, setIsSheetOpen }: Params) {
    const pushedRef = useRef(false);

    useEffect(() => {
        const onPopState = () => {
            pushedRef.current = false;
            setIsSheetOpen(false);
        };
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, [setIsSheetOpen]);

    const syncUrl = useCallback(
        (id: string | null) => {
            const nextUrl = id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname;
            const opensSheet = id !== null && window.innerWidth < 1024 && !isSheetOpen;
            if (opensSheet && !pushedRef.current) {
                pushedRef.current = true;
                window.history.pushState(null, "", nextUrl);
            } else {
                window.history.replaceState(null, "", nextUrl);
            }
        },
        [isSheetOpen, pathname],
    );

    const handleSheetOpenChange = useCallback(
        (open: boolean) => {
            setIsSheetOpen(open);
            if (open) return;
            if (pushedRef.current) {
                pushedRef.current = false;
                window.history.back();
            } else {
                // Se llegó por un enlace directo: la dirección deja de apuntar al detalle cerrado.
                window.history.replaceState(null, "", pathname);
            }
        },
        [pathname, setIsSheetOpen],
    );

    return { syncUrl, handleSheetOpenChange };
}
