"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Spinner } from "@heroui/react";
import { useAuth } from "@/contexts/auth-context";
import { resolveAuthRedirect } from "@/lib/profiles";

export default function ContractorOnboardingRedirect() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, isLoading } = useAuth();

    useEffect(() => {
        if (isLoading) return;
        const redirect = searchParams.get("redirect");

        if (!user) {
            const params = new URLSearchParams({ role: "contractor" });
            if (redirect) params.set("redirect", redirect);
            router.replace(`/register?${params.toString()}`);
            return;
        }

        if (user.role !== "contractor") {
            router.replace(user.role === "admin" ? "/admin" : "/musician");
            return;
        }

        const isComplete = Boolean(user.fullname?.trim() && user.phone?.trim());
        if (isComplete) {
            const safeDest = redirect
                ? resolveAuthRedirect("contractor", redirect, true, false)
                : "/contractor/profile";
            router.replace(safeDest);
            return;
        }

        const params = new URLSearchParams({
            step: "profile",
            role: "contractor",
        });
        if (redirect) params.set("redirect", redirect);
        router.replace(`/register?${params.toString()}`);
    }, [isLoading, user, router, searchParams]);

    return (
        <div className="min-h-[60vh] flex items-center justify-center">
            <Spinner size="lg" color="primary" />
        </div>
    );
}
