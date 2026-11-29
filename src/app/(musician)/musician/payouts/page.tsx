import { Suspense } from "react";
import MusicianPayoutsView from "@/components/dashboard/musician-payouts-view";

export default function MusicianPayoutsPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <MusicianPayoutsView />
        </Suspense>
    );
}
