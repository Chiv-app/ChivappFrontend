"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ConfirmDialog, { type ConfirmDialogProps } from "@/components/ui/confirm-dialog";

type ConfirmOptions = Pick<
    ConfirmDialogProps,
    "title" | "description" | "confirmLabel" | "cancelLabel" | "color"
>;

/** Pregunta antes de una acción que no se puede deshacer: `if (!(await confirm({...}))) return;` y pinta `confirmDialog`. */
export function useConfirm(): {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
    confirmDialog: ReactNode;
} {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const resolveRef = useRef<((accepted: boolean) => void) | null>(null);

    const settle = useCallback((accepted: boolean) => {
        const resolve = resolveRef.current;
        resolveRef.current = null;
        setIsOpen(false);
        resolve?.(accepted);
    }, []);

    // Si la pantalla se cierra con la pregunta abierta, cuenta como «no».
    useEffect(() => () => resolveRef.current?.(false), []);

    const confirm = useCallback((next: ConfirmOptions) => {
        resolveRef.current?.(false);
        setOptions(next);
        setIsOpen(true);
        return new Promise<boolean>((resolve) => {
            resolveRef.current = resolve;
        });
    }, []);

    return {
        confirm,
        confirmDialog: options ? (
            <ConfirmDialog
                {...options}
                isOpen={isOpen}
                onClose={() => settle(false)}
                onConfirm={() => settle(true)}
            />
        ) : null,
    };
}
