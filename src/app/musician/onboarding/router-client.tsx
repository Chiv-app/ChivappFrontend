"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Spinner } from "@heroui/react";
import MusicianGuidedOnboarding from "@/components/musician/musician-guided-onboarding";
import { useAuth } from "@/contexts/auth-context";
import { FLOW_STEPS, type GuideStepId } from "@/lib/onboarding-guide";

export default function MusicianOnboardingRouter() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, isLoading } = useAuth();

    const rawStep = searchParams.get("step");
    const requestedStep: GuideStepId | null =
        rawStep && (FLOW_STEPS as readonly string[]).includes(rawStep)
            ? (rawStep as GuideStepId)
            : null;

    const isProMode =
        searchParams.get("mode") === "pro" || Boolean(requestedStep);

    useEffect(() => {
        if (isProMode || isLoading) return;

        if (!user) {
            router.replace("/register?role=musician");
            return;
        }
        if (user.role !== "musician") {
            router.replace(user.role === "admin" ? "/admin" : "/");
            return;
        }
        router.replace("/register?step=profile&role=musician");
    }, [isProMode, isLoading, user, router]);

    if (isProMode) {
        return (
            <MusicianGuidedOnboarding
                proMode={isProMode}
                initialStep={requestedStep}
            />
        );
    }

    return (
        <div className="min-h-[60vh] flex items-center justify-center">
            <Spinner size="lg" color="primary" />
        </div>
    );
}
