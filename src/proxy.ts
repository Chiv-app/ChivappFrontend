import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

type JWTPayload = {
    sub?: string;
    role?: "musician" | "contractor" | "admin" | string;
    exp?: number;
};

function parseJwt(token: string): JWTPayload | null {
    try {
        const parts = token.split(".");
        if (parts.length !== 3) return null;
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split("")
                .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
                .join("")
        );
        return JSON.parse(jsonPayload);
    } catch {
        return null;
    }
}

export function proxy(request: NextRequest) {
    const url = request.nextUrl.clone();
    let urlChanged = false;

    // 1. Redirecciones SEO: Forzar HTTPS y redirigir www a dominio base
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const isHttp = url.protocol === "http:" || forwardedProto === "http";

    if ((url.hostname === "chiv.app" || url.hostname === "www.chiv.app") && isHttp) {
        url.protocol = "https:";
        url.port = "";
        urlChanged = true;
    }

    if (url.hostname === "www.chiv.app") {
        url.hostname = "chiv.app";
        url.port = "";
        urlChanged = true;
    }

    if (urlChanged) {
        return NextResponse.redirect(url, 308); // 308 Permanent Redirect for SEO
    }

    // 2. Control de Autenticacion y Autorizacion
    const { pathname, search } = url;
    const token = request.cookies.get("access_token")?.value;

    const payload = token ? parseJwt(token) : null;
    const isExpired = payload?.exp ? payload.exp * 1000 < Date.now() : false;
    const isAuthenticated = Boolean(payload && !isExpired);
    const userRole = isAuthenticated ? payload?.role : null;

    // /forgot-password y /reset-password deben permanecer accesibles aunque exista sesión
    // (por ejemplo, cuentas invitadas sin contraseña o usuarios que abren un enlace de recuperación).
    // /register?step=profile es el Paso 3 del onboarding unificado (ya autenticado).
    const isRegisterProfileStep =
        pathname === "/register" && url.searchParams.get("step") === "profile";
    const isAuthRoute =
        pathname.startsWith("/login") ||
        (pathname.startsWith("/register") && !isRegisterProfileStep);

    const isMusicianDashboard =
        pathname === "/musician" || pathname.startsWith("/musician/");
    const isContractorDashboard =
        pathname === "/contractor" || pathname.startsWith("/contractor/");
    const isAdminDashboard =
        pathname === "/admin" || pathname.startsWith("/admin/");
    const isProtectedDashboard =
        isMusicianDashboard || isContractorDashboard || isAdminDashboard;

    // Redirigir a login si intenta ingresar a un dashboard sin sesion valida
    if (isProtectedDashboard && !isAuthenticated) {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set("redirect", pathname + search);
        return NextResponse.redirect(loginUrl);
    }

    // Redirigir usuarios autenticados que visitan login/registro
    if (isAuthRoute && isAuthenticated) {
        if (userRole === "admin") {
            return NextResponse.redirect(new URL("/admin", request.url));
        }
        return NextResponse.redirect(new URL("/", request.url));
    }

    // Control de acceso por rol para evitar cruce de dashboards
    if (isAuthenticated && userRole) {
        if (isMusicianDashboard && userRole !== "musician") {
            const redirectUrl =
                userRole === "contractor" ? "/contractor/bookings" : "/admin";
            return NextResponse.redirect(new URL(redirectUrl, request.url));
        }

        if (isContractorDashboard && userRole !== "contractor") {
            const redirectUrl =
                userRole === "musician" ? "/musician/bookings" : "/admin";
            return NextResponse.redirect(new URL(redirectUrl, request.url));
        }

        if (isAdminDashboard && userRole !== "admin") {
            return NextResponse.redirect(new URL("/", request.url));
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: [
        /*
         * Coincide con todas las rutas excepto:
         * - api (endpoints API)
         * - _next/static (archivos estaticos compilados)
         * - _next/image (optimizacion de imagenes)
         * - favicon.ico, sitemap.xml, robots.txt
         * - archivos estaticos de multimedia
         */
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
    ],
};
