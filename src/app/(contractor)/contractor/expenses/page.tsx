import { redirect } from "next/navigation";

/** Legacy path: egresos unificados en Operaciones. */
export const metadata = { title: "Gastos" };

export default function ContractorExpensesRedirectPage() {
    redirect("/contractor/operations");
}
