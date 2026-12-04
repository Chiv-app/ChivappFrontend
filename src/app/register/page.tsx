import { Suspense } from "react";
import type { Metadata } from "next";
import RegisterOnboarding from "@/components/auth/register-onboarding";

export const metadata: Metadata = {
    title: "Crear cuenta",
    robots: { index: false, follow: false },
};

export default function RegisterPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-[100dvh] bg-background flex items-center justify-center px-4">
                    <div className="w-full max-w-xl h-80 rounded-3xl bg-content1 border border-default-200 animate-pulse" />
                </div>
            }
        >
            <RegisterOnboarding />
        </Suspense>
    );
}
