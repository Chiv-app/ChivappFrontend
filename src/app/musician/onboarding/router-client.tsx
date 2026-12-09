"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Spinner } from "@heroui/react";
import MusicianGuidedOnboarding from "@/components/musician/musician-guided-onboarding";
import { useAuth } from "@/contexts/auth-context";

export default function MusicianOnboardingRouter() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, isLoading } = useAuth();

    const isProMode =
        searchParams.get("mode") === "pro" ||
        (Boolean(searchParams.get("step")) && searchParams.get("step") !== "profile");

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
        return <MusicianGuidedOnboarding />;
    }

    return (
        <div className="min-h-[60vh] flex items-center justify-center">
            <Spinner size="lg" color="primary" />
        </div>
    );
}
