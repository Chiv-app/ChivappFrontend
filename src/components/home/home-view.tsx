"use client";

import HeroSearchSection from "@/components/home/hero-search-section";
import HomeIntroSection from "@/components/home/home-intro-section";
import ProcessSection from "@/components/home/process-view";
import WhyChivappSection from "@/components/home/why-chivapp-view";
import FaqSection from "@/components/home/faq-view";
import MusicianCtaSection from "@/components/home/musician-cta-view";
import ProfileCompletionBanner from "@/components/profile/profile-completion-banner";
import type { MusicianCard as MusicianCardModel } from "@/types/ui/musician";
import type { PlatformStatsOut } from "@/types/api";
import type { PublicLatestReview } from "@/lib/musicians";

type Props = {
    musicians: MusicianCardModel[];
    hasMoreMusicians?: boolean;
    stats: PlatformStatsOut | null;
    reviews?: PublicLatestReview[];
};

export default function HomeView({ musicians, hasMoreMusicians = false, stats = null, reviews = [] }: Props) {
    return (
        <div className="relative w-full overflow-x-clip">
            <ProfileCompletionBanner className="relative z-30 max-w-7xl mx-auto px-3 sm:px-6 pt-[calc(var(--app-navbar-height)+1.25rem)] -mb-14 sm:-mb-20" />

            <HeroSearchSection stats={stats} />
            <HomeIntroSection musicians={musicians} hasMoreMusicians={hasMoreMusicians} />
            <ProcessSection />
            <WhyChivappSection reviews={reviews} />
            <FaqSection />
            <MusicianCtaSection />
        </div>
    );
}
