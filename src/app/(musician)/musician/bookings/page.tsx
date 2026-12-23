import { Suspense } from "react";
import MusicianBookingsView from "@/components/dashboard/musician-bookings-view";

export const metadata = { title: "Mis reservas" };

export default function MusicianBookingsPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <MusicianBookingsView />
        </Suspense>
    );
}
