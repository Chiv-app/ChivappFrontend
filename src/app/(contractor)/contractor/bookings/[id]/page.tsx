import { redirect } from "next/navigation";

type PageProps = {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ContractorBookingDetailPage({
    params,
    searchParams,
}: PageProps) {
    const { id } = await params;
    const resolvedSearch = await searchParams;
    const qs = new URLSearchParams();
    qs.set("id", id);
    for (const [key, val] of Object.entries(resolvedSearch)) {
        if (key === "id" || val === undefined) continue;
        if (Array.isArray(val)) {
            for (const v of val) qs.append(key, v);
        } else {
            qs.set(key, val);
        }
    }
    redirect(`/contractor/bookings?${qs.toString()}`);
}
