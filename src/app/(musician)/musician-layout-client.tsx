"use client";

import RoleDashboardShell from "@/components/dashboard/role-dashboard-shell";
import MusicianOnboardingOverlay from "@/components/layout/musician-onboarding-overlay";
import MusicianProfileStatusBanner from "@/components/musician/musician-profile-status-banner";
import { MUSICIAN_NAV } from "@/lib/dashboard-nav";

export default function MusicianLayoutClient({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <RoleDashboardShell
            role="musician"
            profilePath="/musician/profile"
            navItems={MUSICIAN_NAV}
        >
            <MusicianProfileStatusBanner />
            {children}
            <MusicianOnboardingOverlay />
        </RoleDashboardShell>
    );
}
