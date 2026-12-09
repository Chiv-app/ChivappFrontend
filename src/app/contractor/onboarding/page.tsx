import { Suspense } from "react";
import ContractorOnboardingRedirect from "./redirect-client";

export const metadata = {
    title: "Completa tu perfil de contratante",
};

export default function ContractorOnboardingPage() {
    return (
        <Suspense fallback={null}>
            <ContractorOnboardingRedirect />
        </Suspense>
    );
}
