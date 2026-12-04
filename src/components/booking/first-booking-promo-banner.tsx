"use client";

import { Icon } from "@iconify/react";
import { formatCurrency } from "@/lib/booking-labels";

type Props = {
    savedAmount: number;
    compact?: boolean;
};

/**
 * Aviso amigable para destacar que la 1ra contrata del contratista tiene 0% de comisión
 * (solo paga la tarifa del músico, sin comisión de plataforma ni costo de pasarela).
 */
export default function FirstBookingPromoBanner({ savedAmount, compact = false }: Props) {
    return (
        <div
            role="status"
            className={`rounded-2xl border border-success/35 bg-gradient-to-r from-success/12 via-primary/8 to-transparent ${
                compact ? "p-3.5" : "p-4 sm:p-5"
            } flex items-start gap-3`}
        >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/20 text-success-text">
                <Icon icon="material-symbols:celebration-outline" width={22} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-bold text-foreground leading-snug">
                    ¡Regalo de bienvenida! 0% de comisión en tu 1ra contrata
                </p>
                <p className="text-xs sm:text-sm text-default-600 leading-relaxed">
                    Pagas únicamente la tarifa del músico
                    {savedAmount > 0 ? (
                        <>
                            {" "}
                            y te ahorras{" "}
                            <strong className="text-success-text font-bold">
                                {formatCurrency(savedAmount)}
                            </strong>{" "}
                            en comisiones y pasarela
                        </>
                    ) : (
                        ", sin comisiones ni costos de pasarela"
                    )}
                    . A partir de tu segunda reserva aplican las tarifas habituales.
                </p>
            </div>
        </div>
    );
}
