import { Suspense } from "react";
import MusicianExpressOnboarding from "@/components/musician/musician-express-onboarding";

export const metadata = {
    title: "Activa tu perfil de artista",
};

export default function MusicianOnboardingPage() {
    return (
        <Suspense fallback={null}>
            <MusicianExpressOnboarding />
        </Suspense>
    );
}
