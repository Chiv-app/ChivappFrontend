import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getMusicianById } from "@/lib/musicians";

type PageProps = {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function serializeSearchParams(
    raw: Record<string, string | string[] | undefined>,
): string {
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

export default async function LegacyMusicianDetailRedirect({
    params,
    searchParams,
}: PageProps) {
    const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
    const suffix = serializeSearchParams(resolvedSearch);
    try {
        const musician = await getMusicianById(id);
        const target = `/${musician.slug || id}${suffix}`;
        if (suffix) redirect(target);
        permanentRedirect(target);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            notFound();
        }
        const target = `/${id}${suffix}`;
        if (suffix) redirect(target);
        permanentRedirect(target);
    }
}
