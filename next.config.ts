import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";

/** Origen (scheme://host[:port]) de una URL absoluta de env; null si es relativa o inválida. */
function originOf(value: string | undefined): string | null {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const gcsBucketOrigin = originOf(process.env.NEXT_PUBLIC_GCS_BUCKET_URL);
const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL);
const uploadsOrigin = originOf(process.env.NEXT_PUBLIC_UPLOADS_URL);
const cspReportUri = process.env.CSP_REPORT_URI?.trim() || "/api/csp-report";

/** Archivos subidos: bucket GCS (NEXT_PUBLIC_GCS_BUCKET_URL) y, si aplica, un host de uploads propio. */
const uploadSources = [
  "https://storage.googleapis.com",
  gcsBucketOrigin,
  uploadsOrigin,
].filter((value): value is string => Boolean(value));

// Inventario de orígenes externos usados por el frontend:
// - Mercado Pago: SDK (sdk.mercadopago.com), security.js (www.mercadopago.com),
//   Bricks/iframes (*.mercadopago.com, *.mercadopago.com.pe, *.mercadolibre.com),
//   estáticos (*.mlstatic.com) y reCAPTCHA que usa su antifraude.
// - Google Analytics (@next/third-parties): googletagmanager.com, google-analytics.com.
// - Videos: YouTube/Vimeo embeds (youtube.com, youtube-nocookie.com, player.vimeo.com)
//   y miniaturas (img.youtube.com, i.ytimg.com).
// - Mapas: Google Maps Platform (maps.googleapis.com, maps.gstatic.com).
//   La geocodificación va por el servidor (/api/geocode) usando Google Geocoding API.
// - Imágenes: lh3.googleusercontent.com (avatar Google), images.pexels.com,
//   ui-avatars.com, storage.googleapis.com / bucket de uploads.
// - Fuentes: next/font/google las autoaloja en build; Google Maps usa fonts.gstatic.com.
const googleMapsSources = [
  "https://maps.googleapis.com",
  "https://maps.gstatic.com",
];
const mercadoPagoSources = [
  "https://sdk.mercadopago.com",
  "https://www.mercadopago.com",
  "https://*.mercadopago.com",
  "https://*.mercadopago.com.pe",
  "https://*.mercadolibre.com",
  "https://*.mlstatic.com",
];
const googleAnalyticsSources = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
];
// Microsoft Clarity (mapas de calor y sesiones anónimas, solo tras consentimiento de cookies).
const claritySources = [
  "https://www.clarity.ms",
  "https://*.clarity.ms",
  "https://c.bing.com",
];
// SDK de Facebook para "Conectar WhatsApp" (Embedded Signup): el flujo de Meta corre en una ventana de facebook.com.
const facebookSources = ["https://connect.facebook.net", "https://www.facebook.com", "https://web.facebook.com"];
const recaptchaSources = ["https://www.google.com/recaptcha/", "https://www.gstatic.com/recaptcha/"];

const reportOnlyDirectives: Record<string, string[]> = {
  "default-src": ["'self'"],
  // 'unsafe-inline' es temporal: Next/HeroUI inyectan scripts/estilos inline sin nonce.
  "script-src": [
    "'self'",
    "'unsafe-inline'",
    ...(isProduction ? [] : ["'unsafe-eval'"]),
    ...mercadoPagoSources,
    ...googleAnalyticsSources,
    ...googleMapsSources,
    ...claritySources,
    ...recaptchaSources,
    ...facebookSources,
  ],
  "style-src": ["'self'", "'unsafe-inline'", "https://*.mlstatic.com", "https://fonts.googleapis.com"],
  "img-src": [
    "'self'",
    "data:",
    "blob:",
    "https://img.youtube.com",
    "https://i.ytimg.com",
    "https://lh3.googleusercontent.com",
    "https://images.pexels.com",
    "https://ui-avatars.com",
    ...uploadSources,
    ...mercadoPagoSources,
    ...googleAnalyticsSources,
    ...googleMapsSources,
    ...claritySources,
  ],
  "font-src": ["'self'", "data:", "https://*.mlstatic.com", "https://fonts.gstatic.com"],
  "connect-src": [
    "'self'",
    ...(apiOrigin ? [apiOrigin] : []),
    ...uploadSources,
    "https://api.mercadopago.com",
    "https://api.mercadolibre.com",
    ...mercadoPagoSources,
    ...googleAnalyticsSources,
    ...googleMapsSources,
    ...claritySources,
    ...facebookSources,
    ...(isProduction ? [] : ["ws:", "wss:", "http://localhost:*", "http://127.0.0.1:*"]),
  ],
  "frame-src": [
    "'self'",
    "blob:",
    "https://www.youtube.com",
    "https://www.youtube-nocookie.com",
    "https://player.vimeo.com",
    "https://www.google.com",
    ...uploadSources,
    ...mercadoPagoSources,
    ...facebookSources,
  ],
  "media-src": ["'self'", "blob:", ...uploadSources],
  "worker-src": ["'self'", "blob:"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'", "https://*.mercadopago.com", "https://*.mercadopago.com.pe"],
  "frame-ancestors": ["'none'"],
  "report-uri": [cspReportUri],
};

const serializeCsp = (directives: Record<string, string[]>) =>
  Object.entries(directives)
    .map(([directive, sources]) => `${directive} ${Array.from(new Set(sources)).join(" ")}`)
    .join("; ");

// CSP ENFORCED mínima: anti-clickjacking, sin plugins, base/form acotados.
// La política completa va en Report-Only mientras se valida; el plan es migrar
// a nonces (sin 'unsafe-inline') y luego pasarla a enforced.
const enforcedCsp =
  "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://*.mercadopago.com https://*.mercadopago.com.pe";
const reportOnlyCsp = serializeCsp(reportOnlyDirectives);

const baseSecurityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(), microphone=(self), geolocation=(self), payment=(self "https://www.mercadopago.com" "https://www.mercadopago.com.pe" "https://mercadopago.com" "https://mercadopago.com.pe" "https://sdk.mercadopago.com" "https://api.mercadopago.com")',
  },
];

const devImagePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = isProduction
  ? []
  : [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
      },
    ];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: {
    root: projectRoot,
  },
  reactCompiler: false,
  experimental: {
    optimizePackageImports: ["@heroui/react", "framer-motion", "recharts", "@iconify/react"],
  },
  transpilePackages: ["@heroui/react", "@heroui/theme"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: baseSecurityHeaders,
      },
      {
        // Todo excepto /uploads y la vista previa del perfil: no se permite embeber el sitio en iframes.
        source: "/((?!uploads/|musician/onboarding/preview).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: enforcedCsp },
          { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp },
        ],
      },
      {
        // La vista previa del perfil se muestra en un iframe de la propia guía: solo del mismo origen.
        source: "/:path(musician/onboarding/preview)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: enforcedCsp.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
          },
          { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
        ],
      },
      {
        // /uploads define su propia CSP en el route handler; los PDFs se
        // previsualizan en iframes del mismo origen.
        source: "/uploads/:path*",
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/auth/complete-role",
        destination: "/complete-role",
        permanent: false,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.chiv.app' }],
        destination: 'https://chiv.app/:path*',
        permanent: true,
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // Next 16 blocks optimizer fetches to private IPs by default.
    // Prefer same-origin /uploads paths; allow local IP in development as fallback.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "chiv.app",
      },
      {
        protocol: "https",
        hostname: "api.chiv.app",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
      {
        protocol: "https",
        hostname: "img.youtube.com",
      },
      // Solo en desarrollo: backend local.
      ...devImagePatterns,
    ],
  },
};

export default nextConfig;
