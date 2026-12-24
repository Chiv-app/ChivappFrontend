import type { BookingOut } from "@/types/api";

function roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

let cachedGatewayFeeRate = 0.0412;
let cachedGatewayFixedFeePen = 1.18;

export function setPlatformGatewayConfig(config: {
    gateway_fee_rate?: number;
    gateway_fixed_fee_pen?: number;
}): void {
    if (
        typeof config.gateway_fee_rate === "number" &&
        Number.isFinite(config.gateway_fee_rate) &&
        config.gateway_fee_rate >= 0 &&
        config.gateway_fee_rate < 1
    ) {
        cachedGatewayFeeRate = config.gateway_fee_rate;
    }
    if (
        typeof config.gateway_fixed_fee_pen === "number" &&
        Number.isFinite(config.gateway_fixed_fee_pen) &&
        config.gateway_fixed_fee_pen >= 0
    ) {
        cachedGatewayFixedFeePen = config.gateway_fixed_fee_pen;
    }
}

/** Comisión de plataforma sobre el precio del músico (solo la paga el contratista). */

export function isDirectExternalBooking(
    booking: Pick<BookingOut, "platform_fee_amount" | "platform_fee_percent" | "status"> &
        Partial<Pick<BookingOut, "first_booking_promo_applied" | "payment_mode">>,
): boolean {
    if (booking.payment_mode === "direct") return true;
    if (booking.payment_mode === "platform") return false;
    if (booking.first_booking_promo_applied) return false;
    if (booking.status === "requested") return false;
    const hasZeroFeeAmount =
        booking.platform_fee_amount != null &&
        Number.isFinite(Number(booking.platform_fee_amount)) &&
        Number(booking.platform_fee_amount) === 0;
    const hasZeroFeePercent =
        booking.platform_fee_percent == null ||
        Number(booking.platform_fee_percent) === 0;
    return hasZeroFeeAmount && hasZeroFeePercent;
}

/** Estima la tarifa de servicio normal (comisión Chivapp + pasarela) para mostrar el ahorro en 1ra contrata. */
export function estimateNormalServiceFee(price: number, normalFeePercent = 2): number {
    if (!Number.isFinite(price) || price <= 0) return 0;
    const g = normalFeePercent / 100;
    const F = cachedGatewayFixedFeePen;
    const p = cachedGatewayFeeRate;
    const normalTotal = roundCurrency((price * (1 + g) + F) / (1 - p));
    return roundCurrency(Math.max(0, normalTotal - price));
}

/** «1,200.50», «1200.50» y «1200,50» son el mismo monto. */
function parseAmountText(text: string): number {
    return Number(text.replace(/,(?=\d{3}(?!\d))/g, "").replace(",", "."));
}

export function parseDirectBookingAdvance(
    notes: string | null | undefined,
    totalAgreed: number | null,
): {
    advanceAmount: number | null;
    remainingBalance: number | null;
    cleanNote: string | null;
} {
    const raw = (notes ?? "").trim();
    if (!raw) {
        return {
            advanceAmount: null,
            remainingBalance: totalAgreed,
            cleanNote: null,
        };
    }

    // Caso 1: el músico ingresó directamente un monto numérico (ej. "150" o "S/ 150.00")
    const pureNumberMatch = raw.match(/^(?:s\/\.?\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:[.,]\d{1,2})?)$/i);
    if (pureNumberMatch) {
        const val = parseAmountText(pureNumberMatch[1]);
        if (Number.isFinite(val) && val >= 0) {
            return {
                advanceAmount: roundCurrency(val),
                remainingBalance:
                    totalAgreed != null
                        ? roundCurrency(Math.max(0, totalAgreed - val))
                        : null,
                cleanNote: null,
            };
        }
    }

    // Caso 2: "Monto abonado: S/ 150.00 · ..." o legacy "Adelanto recibido: S/ 150.00 · ..."
    const prefixMatch = raw.match(
        /^(?:Monto abonado|Adelanto recibido):\s*S\/\.?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:[.,]\d{1,2})?)(?:\s*·\s*(.*))?$/i,
    );
    if (prefixMatch) {
        const val = parseAmountText(prefixMatch[1]);
        const extra = (prefixMatch[2] ?? "").trim() || null;
        if (Number.isFinite(val) && val >= 0) {
            return {
                advanceAmount: roundCurrency(val),
                remainingBalance:
                    totalAgreed != null
                        ? roundCurrency(Math.max(0, totalAgreed - val))
                        : null,
                cleanNote: extra,
            };
        }
    }

    const inlineMatch = raw.match(
        /adelant[oó]\s*(?:de\s*)?(?:s\/\.?\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:[.,]\d{1,2})?)/i,
    );
    if (inlineMatch) {
        const val = parseAmountText(inlineMatch[1]);
        if (Number.isFinite(val) && val >= 0) {
            return {
                advanceAmount: roundCurrency(val),
                remainingBalance:
                    totalAgreed != null
                        ? roundCurrency(Math.max(0, totalAgreed - val))
                        : null,
                cleanNote: raw,
            };
        }
    }

    return {
        advanceAmount: null,
        remainingBalance: totalAgreed,
        cleanNote: raw,
    };
}

export function contractorPayableTotal(booking: Pick<
    BookingOut,
    "price_agreed" | "platform_fee_percent"
> & Partial<Pick<BookingOut, "platform_fee_amount" | "status" | "first_booking_promo_applied" | "payment_mode">>): number | null {
    if (booking.price_agreed == null) return null;
    const M = Number(booking.price_agreed);
    if (!Number.isFinite(M)) return null;
    if (booking.payment_mode === "direct" || booking.first_booking_promo_applied) {
        return roundCurrency(M);
    }
    if (booking.platform_fee_amount != null) {
        const fee = Number(booking.platform_fee_amount);
        if (
            Number.isFinite(fee) &&
            (fee > 0 ||
                (fee === 0 &&
                    (booking.platform_fee_percent == null ||
                        Number(booking.platform_fee_percent) === 0)))
        ) {
            return roundCurrency(M + fee);
        }
    }
    const g_percent = booking.platform_fee_percent != null ? Number(booking.platform_fee_percent) : 0;
    const g = g_percent / 100;

    // Mercado Pago variables (Peru) servidas desde el backend (con fallback)
    const F = cachedGatewayFixedFeePen;
    const p = cachedGatewayFeeRate;

    const c_unico = (M * (1 + g) + F) / (1 - p);
    return roundCurrency(c_unico);
}

export function platformFeeAmount(booking: Pick<
    BookingOut,
    "price_agreed" | "platform_fee_percent"
> & Partial<Pick<BookingOut, "platform_fee_amount" | "status" | "first_booking_promo_applied" | "payment_mode">>): number {
    if (booking.payment_mode === "direct" || booking.first_booking_promo_applied) return 0;
    if (booking.platform_fee_amount != null) {
        const fee = Number(booking.platform_fee_amount);
        if (
            Number.isFinite(fee) &&
            (fee > 0 ||
                (fee === 0 &&
                    (booking.platform_fee_percent == null ||
                        Number(booking.platform_fee_percent) === 0)))
        ) {
            return roundCurrency(fee);
        }
    }
    const total = contractorPayableTotal(booking);
    const price = booking.price_agreed != null ? Number(booking.price_agreed) : 0;
    if (total == null || total <= 0) return 0;
    return roundCurrency(total - price);
}

export function platformAppFeeAmount(booking: Pick<
    BookingOut,
    "price_agreed" | "platform_fee_percent"
> & Partial<Pick<BookingOut, "first_booking_promo_applied" | "payment_mode">>): number {
    if (booking.payment_mode === "direct" || booking.first_booking_promo_applied) return 0;
    const price = booking.price_agreed != null ? Number(booking.price_agreed) : 0;
    const g_percent = booking.platform_fee_percent != null ? Number(booking.platform_fee_percent) : 0;
    const g = g_percent / 100;
    return roundCurrency(price * g);
}

export function platformGatewayFeeAmount(booking: Pick<
    BookingOut,
    "price_agreed" | "platform_fee_percent"
> & Partial<Pick<BookingOut, "platform_fee_amount" | "first_booking_promo_applied" | "payment_mode">>): number {
    if (booking.payment_mode === "direct" || booking.first_booking_promo_applied) return 0;
    const total = contractorPayableTotal(booking);
    const appFee = platformAppFeeAmount(booking);
    const price = booking.price_agreed != null ? Number(booking.price_agreed) : 0;
    if (total == null || total <= 0) return 0;
    return roundCurrency(total - price - appFee);
}
