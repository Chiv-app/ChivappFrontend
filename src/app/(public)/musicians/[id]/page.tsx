import { notFound, permanentRedirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getMusicianById } from "@/lib/musicians";

type PageProps = {
    params: Promise<{ id: string }>;
};

export default async function LegacyMusicianDetailRedirect({ params }: PageProps) {
    const { id } = await params;
    try {
        const musician = await getMusicianById(id);
        permanentRedirect(`/${musician.slug || id}`);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            notFound();
        }
        permanentRedirect(`/${id}`);
    }
}
