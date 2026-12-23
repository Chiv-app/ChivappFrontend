import { Suspense } from "react";
import ContractorBookingsView from "@/components/dashboard/contractor-bookings-view";

export const metadata = { title: "Mis reservas" };

export default function ContractorBookingsPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <ContractorBookingsView />
        </Suspense>
    );
}
