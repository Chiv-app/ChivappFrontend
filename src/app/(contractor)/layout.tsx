import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo";
import ContractorLayoutClient from "./contractor-layout-client";

export const metadata: Metadata = {
    title: { default: "Mi panel", template: `%s | ${SITE_NAME}` },
    robots: { index: false, follow: false },
};

export default function ContractorLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <ContractorLayoutClient>{children}</ContractorLayoutClient>;
}
