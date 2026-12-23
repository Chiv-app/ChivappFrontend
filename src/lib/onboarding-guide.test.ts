import { describe, expect, it } from "vitest";
import {
    ADDITIONAL_FLOW,
    CHAPTERS,
    FLOW_STEPS,
    OPTIONAL_STEPS,
    STEP_CHAPTER,
    buildBioDraft,
    dataFromProfile,
    emptyGuideData,
    flowFor,
    guideStepsFor,
    improveStep,
    incompleteSteps,
    minutesLeft,
    resumeStep,
    totalMinutes,
    validateStep,
    type GuideData,
} from "./onboarding-guide";
import type { MusicianProfileOut } from "@/types/api";

function complete(): GuideData {
    return {
        ...emptyGuideData(),
        profileType: "solo",
        name: "Los Hermanos Quispe",
        fullname: "Carlos Quispe Rivera",
        genres: ["Cumbia"],
        instruments: ["Voz"],
        city: "Arequipa",
        price: "450",
        photoUrl: "/uploads/foto.jpg",
        bio: "Soy un grupo de Arequipa que anima celebraciones con música para toda la familia.",
        dniUrl: "/uploads/private/dni.jpg",
        signatureUrl: "/uploads/private/firma.png",
    };
}

describe("validateStep", () => {
    it("pide el nombre artístico con un mensaje claro", () => {
        expect(validateStep("nombre", emptyGuideData())).toEqual({
            field: "name",
            message: "Escribe tu nombre artístico (mínimo 2 letras).",
        });
        expect(validateStep("nombre", { ...emptyGuideData(), name: "Ana" })).toBeNull();
    });

    it("exige género e instrumento por separado", () => {
        expect(validateStep("toca", emptyGuideData())?.field).toBe("genres");
        expect(validateStep("toca", { ...emptyGuideData(), genres: ["Salsa"] })?.field).toBe("instruments");
        expect(validateStep("toca", { ...emptyGuideData(), genres: ["Salsa"], instruments: ["Voz"] })).toBeNull();
    });

    it("exige ciudad y una tarifa mayor que cero", () => {
        expect(validateStep("donde", emptyGuideData())?.field).toBe("city");
        expect(validateStep("donde", { ...emptyGuideData(), city: "Lima" })?.field).toBe("price");
        expect(validateStep("donde", { ...emptyGuideData(), city: "Lima", price: "0" })?.field).toBe("price");
        expect(validateStep("donde", { ...emptyGuideData(), city: "Lima", price: "300" })).toBeNull();
    });

    it("dice cuántos caracteres faltan en la biografía", () => {
        const err = validateStep("bio", { ...emptyGuideData(), bio: "Hola, soy músico" });
        expect(err?.field).toBe("bio");
        expect(err?.message).toContain("Te faltan 24 caracteres");
        expect(validateStep("bio", complete())).toBeNull();
    });

    it("pide nombre completo y documento en el paso de identidad", () => {
        expect(validateStep("dni", emptyGuideData())?.field).toBe("fullname");
        expect(validateStep("dni", { ...emptyGuideData(), fullname: "Carlos Quispe" })?.field).toBe("dni");
        expect(validateStep("dni", { ...emptyGuideData(), fullname: "Carlos Quispe", dniUrl: "/x" })).toBeNull();
    });

    it("acepta contratos con clickwrap sin exigir firma dibujada", () => {
        expect(validateStep("firma", emptyGuideData())).toBeNull();
        expect(validateStep("firma", { ...emptyGuideData(), signatureUrl: "/firma.png" })).toBeNull();
        expect(validateStep("firma", { ...emptyGuideData(), signatureDataUrl: "data:image/png;base64,AAA" })).toBeNull();
    });

    it("la revisión lista lo que falta", () => {
        const err = validateStep("revision", { ...complete(), photoUrl: null, bio: "" });
        expect(err?.field).toBe("review");
        expect(err?.message).toBe("Falta completar: foto, biografía.");
        expect(validateStep("revision", complete())).toBeNull();
    });
});

describe("resumeStep", () => {
    it("empieza por la bienvenida si no hay avance, aunque el nombre venga prellenado", () => {
        expect(resumeStep(emptyGuideData())).toBe("welcome");
        expect(resumeStep({ ...emptyGuideData(), name: "Carlos Quispe" })).toBe("welcome");
    });

    it("retoma en el primer paso incompleto", () => {
        const base: GuideData = { ...emptyGuideData(), profileType: "solo", name: "Grupo Aurora", genres: ["Salsa"], instruments: ["Voz"] };
        expect(resumeStep(base)).toBe("donde");
        expect(resumeStep({ ...base, city: "Lima", price: "300" })).toBe("foto");
    });

    it("va a la revisión cuando todo está completo", () => {
        expect(resumeStep(complete())).toBe("revision");
        expect(incompleteSteps(complete())).toEqual([]);
    });
});

describe("tipo de perfil", () => {
    it("es lo primero que se pide y un grupo debe indicar cuántas personas son", () => {
        expect(validateStep("tipo", emptyGuideData())?.field).toBe("kind");
        expect(validateStep("tipo", { ...emptyGuideData(), profileType: "solo" })).toBeNull();
        expect(validateStep("tipo", { ...emptyGuideData(), profileType: "group" })?.field).toBe("groupSize");
        expect(validateStep("tipo", { ...emptyGuideData(), profileType: "group", groupSize: "4-5" })).toBeNull();
    });

    it("la revisión lo exige, pero no exige los pasos opcionales", () => {
        expect(incompleteSteps({ ...complete(), profileType: null })).toEqual(["tipo"]);
        expect(incompleteSteps(complete())).toEqual([]);
        expect(OPTIONAL_STEPS).toContain("dni");
        for (const step of OPTIONAL_STEPS.filter((s) => s !== "dni")) expect(validateStep(step, emptyGuideData())).toBeNull();
    });

    it("un perfil sin avance vuelve a preguntar el tipo; uno con avance conserva el suyo", () => {
        const fresh = dataFromProfile({ profile_type: "solo", genres: [], instruments: [] } as unknown as MusicianProfileOut);
        expect(fresh.profileType).toBeNull();
        const advanced = dataFromProfile({
            profile_type: "group",
            group_size: "6-8",
            genres: ["Salsa"],
            instruments: ["Voz"],
        } as unknown as MusicianProfileOut);
        expect(advanced.profileType).toBe("group");
        expect(advanced.groupSize).toBe("6-8");
        expect(dataFromProfile({ profile_type: "banda", genres: ["Salsa"] } as unknown as MusicianProfileOut).profileType).toBe("solo");
    });

    it("al cargar solo conserva detalles que el backend acepta", () => {
        const data = dataFromProfile({
            genres: ["Salsa"],
            details: { event_types: ["bodas", "Graduaciones", "x"], duration: "2h", audience: "9999", clave_vieja: 1 },
        } as unknown as MusicianProfileOut);
        expect(data.details).toEqual({ event_types: ["bodas", "Graduaciones"], duration: "2h" });
    });
});

describe("capítulos y tiempo", () => {
    it("cada paso numerado pertenece a un capítulo existente", () => {
        const ids = CHAPTERS.map((c) => c.id);
        for (const step of FLOW_STEPS) expect(ids).toContain(STEP_CHAPTER[step]);
    });

    it("los capítulos siguen el orden de los pasos", () => {
        const order = FLOW_STEPS.map((s) => CHAPTERS.findIndex((c) => c.id === STEP_CHAPTER[s]));
        expect(order).toEqual([...order].sort((a, b) => a - b));
    });

    it("el tiempo restante baja a medida que se avanza", () => {
        expect(minutesLeft("tipo")).toBe(totalMinutes());
        expect(minutesLeft("revision")).toBe(1);
        expect(minutesLeft("tipo")).toBeGreaterThan(minutesLeft("foto"));
        expect(minutesLeft("welcome")).toBe(0);
    });
});

describe("guía corta de un perfil adicional", () => {
    it("omite documento y firma, que ya se dieron con el primer perfil", () => {
        expect(ADDITIONAL_FLOW).not.toContain("dni");
        expect(ADDITIONAL_FLOW).not.toContain("firma");
        expect(ADDITIONAL_FLOW).toHaveLength(FLOW_STEPS.length - 1);
        expect(flowFor(false)).toBe(FLOW_STEPS);
        expect(guideStepsFor(true)).toEqual(["welcome", ...ADDITIONAL_FLOW, "enviado"]);
    });

    it("se puede publicar sin documento", () => {
        const profile: GuideData = { ...complete(), dniUrl: null, signatureUrl: null };
        expect(incompleteSteps(profile)).toEqual([]);
        expect(validateStep("revision", profile)).toBeNull();
    });

    it("el documento y la firma copiados no cuentan como avance del perfil nuevo", () => {
        const fresh: GuideData = { ...emptyGuideData(), dniUrl: "/uploads/private/dni.jpg", signatureUrl: "/uploads/private/firma.png" };
        expect(resumeStep(fresh)).toBe("welcome");
        const loaded = dataFromProfile({
            profile_type: "solo",
            genres: [],
            instruments: [],
            id_document_url: "/uploads/private/dni.jpg",
            signature_image_url: "/uploads/private/firma.png",
        } as unknown as MusicianProfileOut);
        expect(loaded.profileType).toBeNull();
    });

    it("el tiempo restante se calcula sobre la guía corta", () => {
        expect(totalMinutes(ADDITIONAL_FLOW)).toBeLessThan(totalMinutes());
        expect(minutesLeft("tipo", ADDITIONAL_FLOW)).toBe(totalMinutes(ADDITIONAL_FLOW));
    });
});

describe("mejorar un perfil ya publicado", () => {
    it("solo pide foto, biografía y documento", () => {
        expect(flowFor(false, false, true)).toEqual(["foto", "bio", "dni"]);
        expect(flowFor(true, false, true)).toEqual(["foto", "bio"]);
        expect(guideStepsFor(false, false, true)).toEqual(["foto", "bio", "dni", "enviado"]);
    });

    it("empieza por lo primero que falta", () => {
        expect(improveStep({ ...complete(), bio: "" })).toBe("bio");
        expect(improveStep(complete())).toBe("foto");
    });
});

describe("buildBioDraft", () => {
    it("arma un texto con los datos dados y supera el mínimo", () => {
        const text = buildBioDraft({ name: "Los Quispe", city: "Arequipa", genres: ["Cumbia", "Salsa"], instruments: ["Voz"] });
        expect(text).toContain("Soy Los Quispe, artista de Arequipa");
        expect(text).toContain("cumbia, salsa");
        expect(text.length).toBeGreaterThan(40);
    });

    it("no se rompe con datos vacíos", () => {
        const text = buildBioDraft({ name: "", city: "", genres: [], instruments: [] });
        expect(text.length).toBeGreaterThan(40);
    });
});
