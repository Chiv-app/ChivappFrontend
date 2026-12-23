import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";
import MusicianLayoutClient from "./musician-layout-client";

export const metadata: Metadata = {
    title: { default: "Mi panel", template: `%s | ${SITE_NAME}` },
    robots: { index: false, follow: false },
};

export default function MusicianLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <MusicianLayoutClient>{children}</MusicianLayoutClient>;
}
