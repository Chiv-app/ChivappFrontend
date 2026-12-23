/**
 * Destinos internos permitidos después de iniciar sesión.
 * Lo usan el login (cliente) y `proxy.ts` (servidor), por eso no depende de nada más.
 */

const PANEL_BY_ROLE: Record<string, string> = {
    musician: "/musician",
    contractor: "/contractor",
    admin: "/admin",
};

const PLACEHOLDER_ORIGIN = "https://interno.invalid";

function under(path: string, prefix: string): boolean {
    return path === prefix || path.startsWith(`${prefix}/`);
}

/** Ruta normalizada si `path` se queda en este sitio; null si podría salir de él. */
export function internalPathname(path: string | null | undefined): string | null {
    if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
    // Los navegadores leen «\» como «/» y descartan tabulaciones y saltos: «/\evil.com» sale del sitio.
    if (path.includes("\\") || /[\u0000-\u001f]/.test(path)) return null;
    try {
        const url = new URL(path, PLACEHOLDER_ORIGIN);
        if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith("//")) return null;
        return url.pathname;
    } catch {
        return null;
    }
}

/** Se respeta cualquier página del sitio, salvo el panel de otro rol y las propias de acceso (harían un bucle). */
export function isAllowedAfterLogin(role: string, path: string | null | undefined): path is string {
    const pathname = internalPathname(path);
    if (pathname == null) return false;
    if (["/login", "/register", "/api"].some((prefix) => under(pathname, prefix))) return false;
    return Object.entries(PANEL_BY_ROLE).every(
        ([panelRole, prefix]) => panelRole === role || !under(pathname, prefix),
    );
}
