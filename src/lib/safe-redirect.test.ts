import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isAllowedAfterLogin } from "@/lib/safe-redirect";
import { resolveAuthRedirect } from "@/lib/profiles";
import { proxy } from "@/proxy";

function token(role: string) {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "HS256" })}.${part({ role, exp: Math.floor(Date.now() / 1000) + 600 })}.x`;
}

function visitLogin(role: string, redirect: string) {
    const request = new NextRequest(`https://chiv.app/login?redirect=${encodeURIComponent(redirect)}`, {
        headers: { cookie: `access_token=${token(role)}` },
    });
    return proxy(request).headers.get("location");
}

describe("destino después de iniciar sesión", () => {
    it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)", "/a/..//evil.com", ""])(
        "no sale del sitio con %j",
        (path) => expect(isAllowedAfterLogin("contractor", path)).toBe(false),
    );

    it("respeta páginas públicas del sitio para cualquier rol", () => {
        for (const role of ["musician", "contractor", "admin"]) {
            for (const path of ["/pay/abc", "/p/abc", "/cotizacion-multiple?ids=1", "/contractors/9", "/#musicians"]) {
                expect(resolveAuthRedirect(role, path)).toBe(path);
            }
        }
    });

    it("bloquea solo el panel de otro rol, también disfrazado", () => {
        expect(resolveAuthRedirect("contractor", "/musician/bookings")).toBe("/");
        expect(resolveAuthRedirect("musician", "/x/../admin")).toBe("/");
        expect(resolveAuthRedirect("musician", "/contractor/bookings/1")).toBe("/");
        expect(resolveAuthRedirect("contractor", "/contractor/bookings/1")).toBe("/contractor/bookings/1");
        expect(resolveAuthRedirect("contractor", "/login?redirect=/login")).toBe("/");
    });

    it("con la sesión ya abierta también lleva al destino pedido", () => {
        expect(visitLogin("contractor", "/contractor/bookings/1?a=2")).toBe("https://chiv.app/contractor/bookings/1?a=2");
        expect(visitLogin("musician", "/contractor/bookings")).toBe("https://chiv.app/");
        expect(visitLogin("contractor", "//evil.com")).toBe("https://chiv.app/");
        expect(visitLogin("admin", "/musician")).toBe("https://chiv.app/admin");
    });
});
