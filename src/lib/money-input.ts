export const MIN_PRICE = 10;
export const MAX_PRICE = 50_000;

/**
 * Lee un importe escrito por una persona («150.55», «150,5», «S/ 1,200.00»).
 * Se valida el texto y no el número: `80.10 * 100` da 8009.999… y rechazaba uno de cada once precios con céntimos.
 */
export function parseSoles(raw: string): number | null {
    let text = raw.replace(/s\/\.?/i, "").replace(/\s/g, "");
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(text)) text = text.replace(/,/g, "");
    else text = text.replace(",", ".");
    return /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

/** Problema del precio acordado, en palabras de la persona, o null si está bien. */
export function priceError(raw: string): string | null {
    if (!raw.trim()) return "Escribe el monto total acordado.";
    const value = parseSoles(raw);
    if (value == null) return "Escribe un monto válido, con 2 decimales como máximo.";
    if (value < MIN_PRICE || value > MAX_PRICE) return "El monto debe estar entre S/ 10 y S/ 50,000.";
    return null;
}

/** Problema del monto ya abonado (opcional) frente al total, o null si está bien. */
export function advanceError(raw: string, total: number | null): string | null {
    if (!raw.trim()) return null;
    const value = parseSoles(raw);
    if (value == null) return "Escribe un monto válido, con 2 decimales como máximo.";
    if (total != null && value > total) return "Lo abonado no puede ser mayor que el total.";
    return null;
}
