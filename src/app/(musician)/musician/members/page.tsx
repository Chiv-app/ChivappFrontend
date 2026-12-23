import { Suspense } from "react";
import MusicianMembersView from "@/components/dashboard/musician-members-view";
import GroupOnlyGate from "@/components/musician/group-only-gate";

export const metadata = { title: "Integrantes" };

export default function MusicianMembersPage() {
    return (
        <GroupOnlyGate>
            <Suspense
                fallback={
                    <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
                }
            >
                <MusicianMembersView />
            </Suspense>
        </GroupOnlyGate>
    );
}
