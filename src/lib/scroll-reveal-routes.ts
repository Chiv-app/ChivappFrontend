const RESERVED_ROOT_SEGMENTS = new Set([
    "admin",
    "api",
    "booking-access",
    "calendar-callback",
    "complete-role",
    "contractor",
    "contractors",
    "cotizacion-multiple",
    "forgot-password",
    "invite",
    "legal",
    "login",
    "magic-link",
    "musician",
    "musicians",
    "musicos",
    "p",
    "pay",
    "register",
    "reset-password",
    "robots.txt",
    "set-password",
    "share",
    "sitemap.xml",
    "uploads",
    "verify-email",
]);

/**
 * Páginas donde la barra superior, el botón de compartir y la barra de precio
 * se muestran solo después de hacer scroll:
 * el perfil público de un músico (/[slug] o /musicians/[id]) y su vista previa en onboarding.
 */
export function isScrollRevealRoute(pathname: string | null | undefined): boolean {
    if (!pathname) return false;
    if (
        /^\/musicians\/[^/]+\/?$/.test(pathname) ||
        pathname.startsWith("/musician/onboarding/preview")
    ) {
        return true;
    }
    const singleSegmentMatch = pathname.match(/^\/([^/]+)\/?$/);
    if (singleSegmentMatch) {
        const segment = singleSegmentMatch[1].toLowerCase();
        return !RESERVED_ROOT_SEGMENTS.has(segment);
    }
    return false;
}
