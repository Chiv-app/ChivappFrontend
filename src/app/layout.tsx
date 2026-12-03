import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AnalyticsGate from "@/components/legal/analytics-gate";
import "./globals.css";
import { Providers } from "@/app/providers";
import {
    SITE_DESCRIPTION,
    SITE_NAME,
    SITE_TAGLINE,
    SITE_TITLE,
    getSiteUrl,
    websiteJsonLd,
    organizationJsonLd,
    serializeJsonLd,
} from "@/lib/seo";

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
    userScalable: true,
    viewportFit: "cover",
};

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    metadataBase: new URL(getSiteUrl()),
    title: {
        default: SITE_TITLE,
        template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: [
        "músicos",
        "contratar músicos",
        "contratar músicos en Perú",
        "música para eventos",
        "música para bodas",
        "agrupaciones musicales",
        "banda para fiesta",
        "músico para boda",
        "Chivapp",
    ],
    authors: [{ name: SITE_NAME }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    formatDetection: {
        email: false,
        address: false,
        telephone: false,
    },
    alternates: {
        canonical: "/",
    },
    icons: {
        icon: [
            { url: "/ico_chivapp.png" },
            { url: "/ico_chivapp.png", sizes: "32x32", type: "image/png" },
            { url: "/ico_chivapp.png", sizes: "192x192", type: "image/png" },
            { url: "/ico_chivapp.png", sizes: "512x512", type: "image/png" },
        ],
        shortcut: "/ico_chivapp.png",
        apple: [
            { url: "/ico_chivapp.png", sizes: "180x180", type: "image/png" },
        ],
    },
    manifest: "/manifest.json",
    openGraph: {
        type: "website",
        locale: "es_PE",
        siteName: SITE_NAME,
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        url: "/",
        images: [
            {
                url: "/logo-chivappv2.png",
                width: 865,
                height: 289,
                alt: `${SITE_NAME} - ${SITE_TAGLINE}`,
            },
            {
                url: "/opengraph-image",
                width: 1200,
                height: 630,
                alt: SITE_NAME,
            },
        ],
    },
    twitter: {
        card: "summary_large_image",
        title: SITE_TITLE,
        description: SITE_DESCRIPTION,
        images: ["/logo-chivappv2.png"],
    },
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
        },
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const jsonLd = websiteJsonLd();
    const orgJsonLd = organizationJsonLd();

    return (
        <html
            lang="es"
            suppressHydrationWarning
            data-scroll-behavior="smooth"
            className={`${geistSans.variable} ${geistMono.variable}`}
        >
            <body className="min-h-[100dvh] flex flex-col bg-background text-foreground">
                <a
                    href="#contenido"
                    className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary focus:text-primary-foreground focus:font-semibold focus:shadow-elevated"
                >
                    Saltar al contenido
                </a>
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: serializeJsonLd(jsonLd),
                    }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: serializeJsonLd(orgJsonLd),
                    }}
                />
                <Providers>
                    <main id="contenido" className="flex-1">
                        {children}
                    </main>
                </Providers>
                {process.env.NEXT_PUBLIC_GA_ID || process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID ? (
                    <AnalyticsGate
                        gaId={process.env.NEXT_PUBLIC_GA_ID}
                        clarityId={process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID}
                    />
                ) : null}
            </body>
        </html>
    );
}
