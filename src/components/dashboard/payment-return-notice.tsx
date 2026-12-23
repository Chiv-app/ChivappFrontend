"use client";

import { Button, Spinner } from "@heroui/react";
import { Icon } from "@iconify/react";

export type PaymentReturnState = "pending" | "rejected" | "timeout";

const COPY: Record<PaymentReturnState, { title: string; detail: string; tone: string }> = {
    pending: {
        title: "Estamos verificando tu pago",
        detail: "Puede tardar unos minutos. No vuelvas a pagar: esta página se actualiza sola.",
        tone: "border-warning/35 bg-warning/10",
    },
    timeout: {
        title: "Tu pago sigue en revisión",
        detail: "Te avisaremos cuando se confirme. No necesitas volver a pagar ni quedarte en esta página.",
        tone: "border-warning/35 bg-warning/10",
    },
    rejected: {
        title: "El pago no se completó",
        detail: "No se cobró nada. Puedes intentarlo otra vez con el mismo medio de pago o con otro.",
        tone: "border-danger/30 bg-danger/10",
    },
};

/** Estado del pago al volver de Mercado Pago. */
export default function PaymentReturnNotice({
    state,
    onOpenBooking,
    onDismiss,
}: {
    state: PaymentReturnState;
    onOpenBooking: () => void;
    onDismiss: () => void;
}) {
    const copy = COPY[state];
    return (
        <div
            role="status"
            className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${copy.tone}`}
        >
            <div className="flex items-start gap-3">
                {state === "pending" ? (
                    <Spinner size="sm" className="mt-0.5" aria-hidden="true" />
                ) : (
                    <Icon
                        icon={state === "rejected" ? "material-symbols:error-outline" : "material-symbols:schedule"}
                        width={22}
                        className="mt-0.5 shrink-0"
                        aria-hidden="true"
                    />
                )}
                <div>
                    <p className="text-sm font-bold text-foreground">{copy.title}</p>
                    <p className="text-sm text-default-700">{copy.detail}</p>
                </div>
            </div>
            {state === "pending" ? null : (
                <div className="flex shrink-0 gap-2">
                    {state === "rejected" ? (
                        <Button color="primary" radius="full" className="min-h-11 font-bold" onPress={onOpenBooking}>
                            Intentar de nuevo
                        </Button>
                    ) : null}
                    <Button variant="light" radius="full" className="min-h-11 font-semibold" onPress={onDismiss}>
                        Entendido
                    </Button>
                </div>
            )}
        </div>
    );
}
