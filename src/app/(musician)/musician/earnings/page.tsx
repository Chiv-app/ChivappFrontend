import { Suspense } from "react";
import MusicianEarningsView from "@/components/dashboard/musician-earnings-view";

export const metadata = { title: "Ingresos" };

export default function MusicianEarningsPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <MusicianEarningsView />
        </Suspense>
    );
}
