import { permanentRedirect } from "next/navigation";

type Props = {
    params: Promise<{ token: string }>;
};

export default async function LegacyPayRedirectPage({ params }: Props) {
    const { token } = await params;
    permanentRedirect(`/p/${encodeURIComponent(token)}`);
}
