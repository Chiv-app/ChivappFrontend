import { Suspense } from "react";
import MusicianAssistantView from "@/components/musician/musician-assistant-view";

export const metadata = { title: "Asistente IA" };

export default function MusicianAssistantPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <MusicianAssistantView />
        </Suspense>
    );
}
