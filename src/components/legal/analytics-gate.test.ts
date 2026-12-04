import { describe, expect, it } from "vitest";
import { isClarityBlockedRoute } from "./analytics-gate";

describe("isClarityBlockedRoute", () => {
    it("blocks admin, auth, payment, financial, and private PII routes", () => {
        const blocked = [
            "/admin",
            "/admin/users",
            "/admin/payments",
            "/login",
            "/register",
            "/forgot-password",
            "/reset-password",
            "/set-password",
            "/magic-link",
            "/verify-email",
            "/complete-role",
            "/calendar-callback",
            "/invite/member/abc123",
            "/pay/tok_123",
            "/p/tok_456",
            "/share/tok_789",
            "/musician/payouts",
            "/musician/earnings",
            "/musician/reports",
            "/musician/bookings",
            "/musician/bookings/42",
            "/musician/assistant",
            "/musician/profile",
            "/musician/members",
            "/contractor/bookings",
            "/contractor/bookings/99",
            "/contractor/expenses",
            "/contractor/profile",
            "/contractor/operations",
            "/ADMIN/Payments/",
            "",
            null,
            undefined,
        ];

        for (const path of blocked) {
            expect(isClarityBlockedRoute(path), `Expected blocked: ${String(path)}`).toBe(true);
        }
    });

    it("allows public discovery and funnel routes", () => {
        const allowed = [
            "/",
            "/musicians",
            "/musicians/123",
            "/musicians/123/book",
            "/musicos/mariachi",
            "/musicos/mariachi/lima",
            "/cotizacion-multiple",
            "/legal/privacidad",
            "/mariachi-los-reyes",
            "/musician/onboarding",
            "/contractor/onboarding",
            "/pagos-info",
            "/personalizado",
        ];

        for (const path of allowed) {
            expect(isClarityBlockedRoute(path), `Expected allowed: ${path}`).toBe(false);
        }
    });
});
