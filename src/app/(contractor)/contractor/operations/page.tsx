import { Suspense } from "react";
import ContractorOperationsView from "@/components/dashboard/contractor-operations-view";

export const metadata = { title: "Pagos y gastos" };

export default function ContractorOperationsPage() {
    return (
        <Suspense
            fallback={
                <div className="w-full h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            }
        >
            <ContractorOperationsView />
        </Suspense>
    );
}
