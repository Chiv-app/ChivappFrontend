export type ImportedContact = {
    phone: string;
    name: string;
};

/**
 * Normaliza un número de teléfono a solo dígitos (añade prefijo 51 si es celular peruano de 9 dígitos).
 */
export function normalizeContactPhone(raw: string): string {
    const digits = (raw || "").replace(/\D/g, "");
    if (digits.length < 7) return "";
    if (digits.length === 9 && digits.startsWith("9")) {
        return `51${digits}`;
    }
    return digits;
}

function decodeQuotedPrintableUtf8(value: string): string {
    const unfolded = value.replace(/=\r?\n/g, "");
    const bytes: number[] = [];
    for (let i = 0; i < unfolded.length; i++) {
        if (unfolded[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
            bytes.push(Number.parseInt(unfolded.slice(i + 1, i + 3), 16));
            i += 2;
        } else {
            bytes.push(unfolded.charCodeAt(i));
        }
    }
    try {
        return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
    } catch {
        return unfolded;
    }
}

function cleanVCardValue(rawKey: string, rawVal: string): string {
    const isQp = /ENCODING=QUOTED-PRINTABLE/i.test(rawKey);
    const decoded = isQp ? decodeQuotedPrintableUtf8(rawVal) : rawVal;
    return decoded
        .replace(/\\,/g, ",")
        .replace(/\\;/g, ";")
        .replace(/\\n/gi, " ")
        .trim();
}

function parseVCardContacts(text: string): ImportedContact[] {
    // Desplegar líneas continuadas RFC 6350 (CRLF + espacio/tab)
    const unfolded = text.replace(/\r?\n[ \t]/g, "");
    const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
    const byPhone = new Map<string, string>();

    for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        let fn = "";
        let structuredName = "";
        const phones: string[] = [];

        for (const line of lines) {
            const colonIdx = line.indexOf(":");
            if (colonIdx <= 0) continue;
            const key = line.slice(0, colonIdx).trim();
            const val = line.slice(colonIdx + 1).trim();
            if (!val) continue;

            if (/^FN(?:;|$)/i.test(key)) {
                fn = cleanVCardValue(key, val);
            } else if (/^N(?:;|$)/i.test(key) && !structuredName) {
                const parts = cleanVCardValue(key, val)
                    .split(";")
                    .map((p) => p.trim())
                    .filter(Boolean);
                // N:Apellido;Nombre;...
                structuredName =
                    parts.length >= 2 ? `${parts[1]} ${parts[0]}`.trim() : parts[0] || "";
            } else if (/^(?:item\d+\.)?TEL(?:;|$)/i.test(key)) {
                const norm = normalizeContactPhone(val);
                if (norm) phones.push(norm);
            }
        }

        const displayName = (fn || structuredName).trim().slice(0, 80);
        for (const phone of phones) {
            if (!byPhone.has(phone) || (!byPhone.get(phone) && displayName)) {
                byPhone.set(phone, displayName);
            }
        }
    }

    return Array.from(byPhone.entries()).map(([phone, name]) => ({ phone, name }));
}

function splitCsvLine(line: string, delimiter: string): string[] {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            cells.push(current.trim());
            current = "";
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
}

function parseCsvOrTextContacts(text: string): ImportedContact[] {
    const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    if (lines.length === 0) return [];

    const byPhone = new Map<string, string>();
    const firstLine = lines[0];
    const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
    const headerCells = splitCsvLine(firstLine, delimiter).map((h) => h.toLowerCase());

    const hasHeader = headerCells.some(
        (h) =>
            h.includes("name") ||
            h.includes("nombre") ||
            h.includes("phone") ||
            h.includes("tel") ||
            h.includes("celular"),
    );

    const nameIdx = hasHeader
        ? headerCells.findIndex(
              (h) =>
                  h === "name" ||
                  h === "nombre" ||
                  h.includes("first name") ||
                  h.includes("given name") ||
                  h.includes("full name") ||
                  h.includes("display name"),
          )
        : -1;
    const lastNameIdx = hasHeader
        ? headerCells.findIndex(
              (h) =>
                  h.includes("last name") ||
                  h.includes("family name") ||
                  h.includes("apellido"),
          )
        : -1;
    const phoneIndices = hasHeader
        ? headerCells
              .map((h, idx) =>
                  h.includes("phone") || h.includes("tel") || h.includes("celular") || h.includes("mobile")
                      ? idx
                      : -1,
              )
              .filter((idx) => idx >= 0)
        : [];

    const startIdx = hasHeader ? 1 : 0;
    for (let i = startIdx; i < lines.length; i++) {
        const cells = splitCsvLine(lines[i], delimiter);
        let name = "";
        if (nameIdx >= 0) {
            const first = cells[nameIdx] || "";
            const last = lastNameIdx >= 0 ? cells[lastNameIdx] || "" : "";
            name = [first, last].filter(Boolean).join(" ").trim().slice(0, 80);
        }

        const candidatePhones: string[] = [];
        if (phoneIndices.length > 0) {
            for (const pIdx of phoneIndices) {
                const raw = cells[pIdx] || "";
                for (const part of raw.split(/::|\|/)) {
                    const norm = normalizeContactPhone(part);
                    if (norm) candidatePhones.push(norm);
                }
            }
        } else {
            // Texto libre o CSV sin cabecera: busca columna con teléfono y usa otra columna textual como nombre
            for (const cell of cells) {
                const norm = normalizeContactPhone(cell);
                if (norm && norm.length <= 15) {
                    candidatePhones.push(norm);
                } else if (!name && /[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}/.test(cell)) {
                    name = cell.trim().slice(0, 80);
                }
            }
        }

        for (const phone of candidatePhones) {
            if (!byPhone.has(phone) || (!byPhone.get(phone) && name)) {
                byPhone.set(phone, name);
            }
        }
    }

    return Array.from(byPhone.entries()).map(([phone, name]) => ({ phone, name }));
}

/**
 * Parsea contactos (nombre + teléfono normalizado) desde archivos .vcf (vCard), .csv o .txt
 * 100% en el navegador para mantener privacidad total antes de que el músico elija a quién excluir.
 */
export function parseContactsFile(text: string): ImportedContact[] {
    if (!text || !text.trim()) return [];
    const contacts = /BEGIN:VCARD/i.test(text)
        ? parseVCardContacts(text)
        : parseCsvOrTextContacts(text);

    return contacts.sort((a, b) => {
        if (a.name && !b.name) return -1;
        if (!a.name && b.name) return 1;
        return (a.name || a.phone).localeCompare(b.name || b.phone, "es");
    });
}

type ContactsManagerLike = {
    select: (
        properties: string[],
        options?: { multiple?: boolean },
    ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
};

export function isNativeContactPickerSupported(): boolean {
    if (typeof navigator === "undefined") return false;
    const nav = navigator as Navigator & { contacts?: ContactsManagerLike };
    return Boolean(nav.contacts && typeof nav.contacts.select === "function");
}

/**
 * Abre el selector nativo de contactos del dispositivo (Android Chrome / Edge).
 * Devuelve los contactos elegidos por el usuario normalizados a { phone, name }.
 */
export async function pickNativeContacts(): Promise<ImportedContact[]> {
    if (!isNativeContactPickerSupported()) return [];
    const nav = navigator as Navigator & { contacts: ContactsManagerLike };
    const picked = await nav.contacts.select(["name", "tel"], { multiple: true });
    const byPhone = new Map<string, string>();
    for (const entry of picked || []) {
        const displayName = (entry.name?.[0] || "").trim().slice(0, 80);
        for (const rawTel of entry.tel || []) {
            const phone = normalizeContactPhone(rawTel);
            if (phone && (!byPhone.has(phone) || (!byPhone.get(phone) && displayName))) {
                byPhone.set(phone, displayName);
            }
        }
    }
    return Array.from(byPhone.entries()).map(([phone, name]) => ({ phone, name }));
}
