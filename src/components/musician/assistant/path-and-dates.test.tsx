import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MusicianAssistantConfigOut } from "@/lib/assistant";
import { DEFAULT_REPLY_PATH, buildReplyPath, currentPreset } from "./path-options";
import ReplyPathCard from "./reply-path-card";
import SpecialDatesCard from "./special-dates-card";
import { buildSpecialDates, newSpecialDate, nextOccurrence } from "./special-dates";
import { buildSection, draftFromConfig, type TrainingDraft } from "./training-draft";

const config = {
  id: "p",
  profile_id: "p",
  enabled: true,
  packages: [],
  zone_surcharges: [],
  night_surcharge_amount: 0,
  night_surcharge_start_hour: 23,
  special_date_surcharge_percent: 20,
  max_discount_amount: 0,
  max_discount_percent: 0,
  updated_at: "",
} as MusicianAssistantConfigOut;

describe("El camino de tus clientes", () => {
  function Harness() {
    const [path, setPath] = useState(DEFAULT_REPLY_PATH);
    return <ReplyPathCard path={path} contactPhone="999888777" onChange={setPath} />;
  }

  it("empieza en automático y un toque cambia todo el camino", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByRole("button", { name: /La IA hace todo/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Tu teléfono")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Que me llamen/ }));
    expect(screen.getByLabelText("Tu teléfono")).toHaveValue("999888777");
    expect(screen.getAllByText(/Llámanos al 999 888 777, de 9:00 a\.\sm\. a 9:00 p\.\sm\.$/).length).toBe(4);
  });

  it("agrega y quita un caso propio", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Agregar un caso", hidden: true }));
    await user.type(screen.getByLabelText("Cuándo se aplica"), "Es una empresa");
    expect(screen.getByText("1 caso definido")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quitar caso 1", hidden: true }));
    expect(screen.queryByLabelText("Cuándo se aplica")).not.toBeInTheDocument();
  });

  it("no deja guardar enlaces, teléfonos ni horarios inválidos y completa el https", () => {
    const steps = DEFAULT_REPLY_PATH.steps;
    const link = (url: string) =>
      buildReplyPath({ ...DEFAULT_REPLY_PATH, steps: { ...steps, price: { action: "link", url } } });
    expect(link("tuweb.pe/precios").payload.steps.price.url).toBe("https://tuweb.pe/precios");
    expect(link("tuweb.pe/precios").issues).toEqual([]);
    expect(link("hola").issues).toEqual(["«Preguntan el precio»: escribe un enlace válido."]);
    const call = { ...DEFAULT_REPLY_PATH, steps: { ...steps, call: { action: "call" as const } } };
    expect(buildReplyPath(call).issues).toHaveLength(1);
    expect(buildReplyPath({ ...call, phone: "999 888 777", call_from: "22:00" }).issues).toHaveLength(1);
    expect(buildReplyPath({ ...call, phone: "999 888 777" }).payload.phone).toBe("999888777");
    expect(currentPreset(call)).toBeNull();
  });
});

describe("Fechas especiales", () => {
  function Harness() {
    const [draft, setDraft] = useState<TrainingDraft>(() => draftFromConfig(config));
    return <SpecialDatesCard draft={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />;
  }

  it("ajusta una fecha conocida y agrega una propia", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /Ajustar Navidad/ }));
    const list = screen.getByRole("list", { name: "Fechas que definiste" });
    expect(within(list).getByText(/25 de diciembre · \+20 % \(general\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ajustar Navidad/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Agregar una fecha" }));
    await user.type(screen.getByLabelText("Nombre"), "Aniversario");
    expect(within(list).getByText("Aniversario")).toBeInTheDocument();
    expect(within(list).getByText(/Falta elegir el día/)).toBeInTheDocument();
  });

  it("avisa lo que falta y lo guarda con precios", () => {
    const base = draftFromConfig({ ...config, additional_hour_price: 1 });
    const draft = { ...base, special_dates: [newSpecialDate({ name: "Feria" })] };
    expect(buildSection("training", draft).issues).toContain("«Feria»: elige el día.");
    const ok = newSpecialDate({ name: "Feria", start_date: "2027-03-01", surcharge_kind: "percent", surcharge_value: "30" });
    expect(buildSpecialDates([ok])).toMatchObject({ issues: [], items: [{ surcharge_value: 30, note: null }] });
    expect(buildSpecialDates([{ ...ok, surcharge_value: "" }]).issues).toHaveLength(1);
    expect(buildSpecialDates([{ ...ok, end_date: "2027-02-01" }]).issues).toHaveLength(1);
  });

  it("encuentra la próxima vez que cae cada fecha", () => {
    const today = new Date("2027-05-10T15:00:00Z");
    expect(nextOccurrence(newSpecialDate({ holiday: "dia_madre" }), today)).toBe("2028-05-14");
    expect(nextOccurrence(newSpecialDate({ holiday: "dia_padre" }), today)).toBe("2027-06-20");
    expect(nextOccurrence(newSpecialDate({ name: "X", start_date: "2020-08-30" }), today)).toBe("2027-08-30");
  });
});
