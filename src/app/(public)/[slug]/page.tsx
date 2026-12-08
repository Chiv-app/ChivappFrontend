import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import MusicianDetailView from "@/components/musician/musician-detail-view";
import { ApiError } from "@/lib/api";
import { getMusicianById } from "@/lib/musicians";
import { buildPageMetadata, musicianJsonLd, serializeJsonLd } from "@/lib/seo";
import type { MusicianDetail } from "@/types/ui/musician";

export const dynamic = "force-dynamic";

const getCachedMusicianById = cache((slug: string) => getMusicianById(slug));

type PageProps = {
    params: Promise<{ slug: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function serializeSearchParams(
    raw?: Record<string, string | string[] | undefined>,
): string {
    if (!raw) return "";
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === "string") {
            qs.append(key, value);
        } else if (Array.isArray(value)) {
            for (const item of value) qs.append(key, item);
        }
    }
    const str = qs.toString();
    return str ? `?${str}` : "";
}

const detailFallback = (
    <div className="pt-8 pb-20 px-4 md:px-8">
        <div className="max-w-content mx-auto h-96 rounded-4xl bg-content1 border border-default-200 animate-pulse" />
    </div>
);

function isStaticAssetProbe(slug: string): boolean {
    const lower = slug.toLowerCase();
    return (
        lower === "favicon.ico" ||
        lower === "robots.txt" ||
        lower === "sitemap.xml" ||
        lower === "manifest.json" ||
        lower === "sw.js" ||
        /\.(png|jpg|jpeg|gif|svg|webp|ico|css|js|map|txt|xml|json)$/i.test(lower)
    );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { slug } = await params;
    if (isStaticAssetProbe(slug)) {
        return { title: "No encontrado", robots: { index: false, follow: false } };
    }

    try {
        const musician = await getCachedMusicianById(slug);
        const description =
            musician.bio ??
            musician.portfolioDescription ??
            `Contrata a ${musician.name}${musician.genre ? ` (${musician.genre})` : ""} para tu evento en Chivapp.`;

        return buildPageMetadata({
            title: musician.name,
            description,
            path: `/${musician.slug || slug}`,
            useSegmentOgImage: true,
        });
    } catch {
        return buildPageMetadata({
            title: "Músico no encontrado",
            description: "Este perfil de músico no está disponible en Chivapp.",
            path: `/${slug}`,
            noIndex: true,
        });
    }
}

async function loadMusician(slug: string): Promise<MusicianDetail> {
    if (isStaticAssetProbe(slug)) {
        notFound();
    }
    try {
        return await getCachedMusicianById(slug);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            notFound();
        }
        throw error;
    }
}

export default async function RootMusicianProfilePage({ params, searchParams }: PageProps) {
    const { slug } = await params;
    const musician = await loadMusician(slug);
    const decodedSlug = decodeURIComponent(slug);
    if (musician.slug && musician.slug !== decodedSlug) {
        const resolvedSearch = searchParams ? await searchParams : undefined;
        const suffix = serializeSearchParams(resolvedSearch);
        if (suffix) {
            redirect(`/${musician.slug}${suffix}`);
        }
        permanentRedirect(`/${musician.slug}`);
    }

    const description =
        musician.bio ??
        musician.portfolioDescription ??
        `Contrata a ${musician.name} para tu evento en Chivapp.`;
    const jsonLd = musicianJsonLd({
        name: musician.name,
        description,
        path: `/${musician.slug || slug}`,
        image: musician.image ?? musician.galleryImages[0] ?? null,
        genres: musician.genres.length ? musician.genres : [musician.genre],
        city: musician.city,
        rating: musician.rating,
        ratingCount: musician.ratingCount,
        price: musician.price,
        socialUrls: [
            musician.instagramUrl,
            musician.facebookUrl,
            musician.tiktokUrl,
            musician.youtubeChannelUrl,
            musician.spotifyUrl,
            musician.websiteUrl,
        ].filter(Boolean) as string[],
    });

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: serializeJsonLd(jsonLd),
                }}
            />
            <Suspense fallback={detailFallback}>
                <MusicianDetailView musician={musician} />
            </Suspense>
        </>
    );
}
