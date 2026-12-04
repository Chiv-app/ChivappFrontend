import { redirect } from "next/navigation";
import { getMusicianById } from "@/lib/musicians";

type PageProps = {
    params: Promise<{ id: string }>;
};

export default async function BookMusicianPage({ params }: PageProps) {
    const { id } = await params;
    try {
        const musician = await getMusicianById(id);
        redirect(`/${musician.slug || id}?reservar=1`);
    } catch {
        redirect(`/${id}?reservar=1`);
    }
}
