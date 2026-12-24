import { describe, expect, it } from "vitest";
import {
    parseDirectBookingAdvance,
    contractorPayableTotal,
    estimateNormalServiceFee,
    isDirectExternalBooking,
    platformAppFeeAmount,
    platformFeeAmount,
    platformGatewayFeeAmount,
} from "./platform-fee";

describe("platform-fee 1st booking 0% promo", () => {
    it("charges exact musician price and zero fees when first_booking_promo_applied is true", () => {
        const promoBooking = {
            price_agreed: 500,
            platform_fee_percent: 0,
            platform_fee_amount: 0,
            first_booking_promo_applied: true,
            status: "accepted" as const,
        };

        expect(contractorPayableTotal(promoBooking)).toBe(500);
        expect(platformFeeAmount(promoBooking)).toBe(0);
        expect(platformAppFeeAmount(promoBooking)).toBe(0);
        expect(platformGatewayFeeAmount(promoBooking)).toBe(0);
        // Must NEVER be misclassified as a direct external cash booking
        expect(isDirectExternalBooking(promoBooking)).toBe(false);
    });

    it("still identifies real direct external bookings when promo is false", () => {
        const directBooking = {
            price_agreed: 500,
            platform_fee_percent: 0,
            platform_fee_amount: 0,
            first_booking_promo_applied: false,
            status: "payment_retained" as const,
        };

        expect(isDirectExternalBooking(directBooking)).toBe(true);
    });

    it("estimates normal service fee for strikethrough savings display", () => {
        const normalFee = estimateNormalServiceFee(500, 2);
        expect(normalFee).toBeGreaterThan(20);
        expect(estimateNormalServiceFee(0, 2)).toBe(0);
    });
});

describe("adelanto guardado en las notas", () => {
    it.each([
        ["Monto abonado: S/ 1200.50 · en efectivo", 1200.5, "en efectivo"],
        ["Monto abonado: S/ 1,200.50 · en efectivo", 1200.5, "en efectivo"],
        ["S/ 1,000.00", 1000, null],
        ["150,50", 150.5, null],
    ])("lee %s", (notes, amount, note) => {
        expect(parseDirectBookingAdvance(notes, 3000)).toEqual({
            advanceAmount: amount,
            remainingBalance: 3000 - amount,
            cleanNote: note,
        });
    });
});
