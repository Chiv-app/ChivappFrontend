import { Suspense } from "react";
import MusicianOnboardingRouter from "./router-client";

export const metadata = {
    title: "Activa tu perfil de artista",
};

export default function MusicianOnboardingPage() {
    return (
        <Suspense fallback={null}>
            <MusicianOnboardingRouter />
        </Suspense>
    );
}
