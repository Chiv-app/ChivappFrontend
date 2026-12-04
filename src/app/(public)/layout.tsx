import AppNavbar from "@/components/layout/app-navbar";
import Footer from "@/components/layout/footer";
import PublicLayoutShell from "@/components/layout/public-layout-shell";

export default function PublicLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <AppNavbar />
            <PublicLayoutShell>{children}</PublicLayoutShell>
            <Footer />
        </>
    );
}
