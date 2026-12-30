import type { AssistantSpecialDate } from "@/lib/assistant";

/* Fechas conocidas que ya trae el asistente (`assistant_dates.py`) y sugerencias para agregar con un toque. */

export const MAX_SPECIAL_DATES = 40;

export const HOLIDAYS: { key: string; name: string; when: string }[] = [
  { key: "ano_nuevo", name: "Año Nuevo", when: "1 de enero" },
  { key: "san_valentin", name: "Día de San Valentín", when: "14 de febrero" },
  { key: "dia_madre", name: "Día de la Madre", when: "2.º domingo de mayo y su víspera" },
  { key: "dia_padre", name: "Día del Padre", when: "3.er domingo de junio y su víspera" },
  { key: "fiestas_patrias", name: "Fiestas Patrias", when: "28 y 29 de julio" },
  { key: "nochebuena", name: "Nochebuena", when: "24 de diciembre" },
  { key: "navidad", name: "Navidad", when: "25 de diciembre" },
  { key: "fin_de_ano", name: "Fin de Año", when: "31 de diciembre" },
];

export type SpecialDateDraft = Omit<AssistantSpecialDate, "surcharge_value" | "note"> & {
  surcharge_value: string;
  note: string;
};

const newId = () => `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function newSpecialDate(patch: Partial<SpecialDateDraft> = {}): SpecialDateDraft {
  return {
    id: newId(),
    name: "",
    holiday: null,
    start_date: null,
    end_date: null,
    yearly: true,
    action: "quote",
    surcharge_kind: "general",
    surcharge_value: "",
    note: "",
    ...patch,
  };
}

export function specialDateDrafts(items: AssistantSpecialDate[] | undefined): SpecialDateDraft[] {
  return (items ?? []).map((d) => ({
    ...d,
    surcharge_value: d.surcharge_value ? String(d.surcharge_value) : "",
    note: d.note ?? "",
  }));
}

const DAY_MS = 86_400_000;

export function buildSpecialDates(drafts: SpecialDateDraft[]): {
  items: AssistantSpecialDate[];
  issues: string[];
} {
  const issues: string[] = [];
  const items = drafts.map((d, i): AssistantSpecialDate => {
    const name = d.name.trim();
    const label = name ? `«${name}»` : `La fecha especial ${i + 1}`;
    if (!d.holiday) {
      if (name.length < 2) issues.push(`${label} necesita un nombre.`);
      if (!d.start_date) issues.push(`${label}: elige el día.`);
      else if (d.end_date) {
        const days = (Date.parse(d.end_date) - Date.parse(d.start_date)) / DAY_MS;
        if (days < 0 || days > 92)
          issues.push(`${label} debe terminar después de empezar y durar hasta 3 meses.`);
      }
    }
    const withValue =
      d.action === "quote" && (d.surcharge_kind === "percent" || d.surcharge_kind === "amount");
    const value = Number(d.surcharge_value.trim().replace(",", ".") || NaN);
    const max = d.surcharge_kind === "percent" ? 300 : 10000;
    if (withValue && !(value > 0 && value <= max))
      issues.push(`${label}: escribe un recargo entre 1 y ${max}.`);
    return {
      ...d,
      name,
      end_date: d.end_date || null,
      surcharge_value: withValue && value > 0 ? value : 0,
      note: d.note.trim() || null,
    };
  });
  return { items, issues };
}

function shortDay(iso: string, withYear: boolean): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-PE", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

export function specialDateWhen(d: SpecialDateDraft): string {
  if (d.holiday) return HOLIDAYS.find((h) => h.key === d.holiday)?.when ?? "";
  if (!d.start_date) return "Falta elegir el día";
  const range =
    d.end_date && d.end_date !== d.start_date
      ? `${shortDay(d.start_date, false)} al ${shortDay(d.end_date, !d.yearly)}`
      : shortDay(d.start_date, !d.yearly);
  return d.yearly ? `${range}, cada año` : range;
}

export function specialDateRule(d: SpecialDateDraft, generalPercent: number): string {
  if (d.action === "closed") return "No atiendes";
  if (d.action === "handoff") return "Te la paso a ti";
  if (d.surcharge_kind === "none") return "Precio normal";
  if (d.surcharge_kind === "percent") return `+${d.surcharge_value || 0} %`;
  if (d.surcharge_kind === "amount") return `+S/ ${d.surcharge_value || 0}`;
  return generalPercent > 0 ? `+${generalPercent} % (general)` : "Precio normal";
}

/** Próximo día en que cae, para la vista previa del precio. */
export function nextOccurrence(d: SpecialDateDraft, today = new Date()): string | null {
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const now = iso(new Date(today.getTime() - 5 * 3_600_000)); // hora de Lima
  const year = Number(now.slice(0, 4));
  const inYear = (y: number): string | null => {
    const sunday = (month: number, nth: number) => {
      const first = new Date(Date.UTC(y, month, 1));
      return iso(new Date(Date.UTC(y, month, 1 + ((7 - first.getUTCDay()) % 7) + 7 * (nth - 1))));
    };
    switch (d.holiday) {
      case "dia_madre":
        return sunday(4, 2);
      case "dia_padre":
        return sunday(5, 3);
      case "ano_nuevo":
        return `${y}-01-01`;
      case "san_valentin":
        return `${y}-02-14`;
      case "fiestas_patrias":
        return `${y}-07-28`;
      case "nochebuena":
        return `${y}-12-24`;
      case "navidad":
        return `${y}-12-25`;
      case "fin_de_ano":
        return `${y}-12-31`;
      default:
        return d.start_date ? `${y}${d.start_date.slice(4)}` : null;
    }
  };
  if (!d.holiday && !d.yearly) return d.start_date ?? null;
  const next = inYear(year);
  return next && next < now ? inYear(year + 1) : next;
}
