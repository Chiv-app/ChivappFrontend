import { Suspense } from "react";
import MusicianOnboardingRouter from "./router-client";

export const metadata = {
    title: "Activa tu perfil de músico",
};

export default function MusicianOnboardingPage() {
    return (
        <Suspense fallback={null}>
            <MusicianOnboardingRouter />
        </Suspense>
    );
}
