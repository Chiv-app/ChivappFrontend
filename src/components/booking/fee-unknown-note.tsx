/** En lugar del total, cuando todavía no se conoce la comisión. */
export default function FeeUnknownNote({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
    if (!failed) return <p className="text-sm text-default-500">Calculando lo que pagará tu cliente…</p>;
    return (
        <p role="alert" className="text-sm text-warning-text">
            No pudimos calcular la tarifa de servicio.{" "}
            <button type="button" onClick={onRetry} className="min-h-6 font-semibold underline underline-offset-2">
                Reintentar
            </button>
        </p>
    );
}
