"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Card, CardBody, CardHeader, Input, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import ChoiceChip from "@/components/ui/choice-chip";
import { CityAutocompleteInput } from "@/components/ui/city-autocomplete-input";
import CoverageRadiusMap, { type CoverageRing } from "@/components/ui/coverage-radius-map";
import { ApiError } from "@/lib/api";
import { getCityIcon } from "@/lib/onboarding-icons";
import {
    AUDIENCE_OPTIONS,
    DURATION_OPTIONS,
    EVENT_TYPE_OPTIONS,
    EXPERIENCE_OPTIONS,
    FORMAT_OPTIONS,
    GROUP_SIZE_OPTIONS,
    INCLUDE_OPTIONS,
    MAX_CUSTOM_TAG_LENGTH,
    MAX_EVENT_TYPES,
    MAX_INCLUDES,
    MAX_OTHER_CITIES,
    NOTICE_OPTIONS,
    PROFILE_KIND_OPTIONS,
    SETUP_OPTIONS,
    TRAVEL_FEE_OPTIONS,
    YES_NO_OPTIONS,
    type GroupSize,
    type Option,
    type ProfileDetails,
    type ProfileKind,
    parseDetails,
    toggleInList,
    withoutGroupOnly,
} from "@/lib/profile-details";
import { getMusicianProfile, updateMusicianProfile } from "@/lib/profiles";

type SingleKey = "audience" | "duration" | "setup" | "travel_fee" | "notice" | "experience" | "format" | "reduced";
type MultiKey = "event_types" | "includes" | "other_cities";

type FormState = { kind: ProfileKind; size: GroupSize | null; details: ProfileDetails };

function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <fieldset className="grid gap-3">
            <legend className="text-[15px] font-semibold">{label}</legend>
            {hint ? <p className="-mt-1 text-sm text-default-500">{hint}</p> : null}
            <div className="flex flex-wrap gap-2.5">{children}</div>
        </fieldset>
    );
}

type Props = {
    onSaved?: () => void;
};

/**
 * Tipo de perfil y detalles que ven los clientes. Es el lugar donde un perfil ya publicado completa lo que
 * la guía de alta pide ahora. Guardar aquí no manda el perfil a revisión.
 */
export default function ProfileDetailsCard({ onSaved }: Props = {}) {
    const [form, setForm] = useState<FormState | null>(null);
    const [initial, setInitial] = useState<string>("");
    const [loadFailed, setLoadFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [otherCity, setOtherCity] = useState("");
    const [otherEventType, setOtherEventType] = useState("");
    const [otherInclude, setOtherInclude] = useState("");
    const [otherDuration, setOtherDuration] = useState("");
    const [otherSetup, setOtherSetup] = useState("");
    const [homeCity, setHomeCity] = useState("");
    const [coverageCenterLat, setCoverageCenterLat] = useState<number | null>(null);
    const [coverageCenterLng, setCoverageCenterLng] = useState<number | null>(null);
    const [coverageRings, setCoverageRings] = useState<CoverageRing[]>([]);
    const [coverageDirty, setCoverageDirty] = useState(false);
    const [showCoverageMap, setShowCoverageMap] = useState(false);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const profile = await getMusicianProfile();
                if (cancelled) return;
                const state: FormState = {
                    kind: profile.profile_type === "group" ? "group" : "solo",
                    size: GROUP_SIZE_OPTIONS.find((o) => o.value === profile.group_size)?.value ?? null,
                    details: parseDetails(profile.details),
                };
                setForm(state);
                setInitial(JSON.stringify(state));
                setHomeCity(profile.location_city ?? "");
                setCoverageCenterLat(profile.coverage_center_lat ?? null);
                setCoverageCenterLng(profile.coverage_center_lng ?? null);
                const rings = Array.isArray(profile.coverage_rings) ? profile.coverage_rings : [];
                setCoverageRings(rings);
                if (rings.length > 0) setShowCoverageMap(true);
            } catch {
                if (!cancelled) setLoadFailed(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const dirty = useMemo(
        () => (form !== null && JSON.stringify(form) !== initial) || coverageDirty,
        [form, initial, coverageDirty],
    );

    if (loadFailed) return null;
    if (!form) return <div className="h-40 w-full animate-pulse rounded-2xl bg-default-100" />;

    const setDetails = (update: (current: ProfileDetails) => ProfileDetails) => {
        setForm((current) => (current ? { ...current, details: update(current.details) } : current));
        setMessage(null);
    };
    const toggleSingle = (key: SingleKey, value: string) =>
        setDetails((current) => {
            const next = { ...current };
            if (next[key] === value) delete next[key];
            else next[key] = value;
            return next;
        });
    const toggleMulti = (key: MultiKey, value: string) =>
        setDetails((current) => {
            const list = toggleInList(current[key], value);
            const next = { ...current };
            if (list) next[key] = list;
            else delete next[key];
            return next;
        });
    const single = (key: SingleKey, options: Option[]) =>
        options.map((o) => <ChoiceChip key={o.value} label={o.label} icon={o.icon} selected={form.details[key] === o.value} onToggle={() => toggleSingle(key, o.value)} />);
    const multi = (key: MultiKey, options: Option[]) =>
        options.map((o) => <ChoiceChip key={o.value} label={o.label} icon={o.icon} selected={(form.details[key] ?? []).includes(o.value)} onToggle={() => toggleMulti(key, o.value)} />);

    function chooseKind(kind: ProfileKind) {
        setForm((current) =>
            current
                ? {
                      kind,
                      size: kind === "group" ? current.size : null,
                      details: kind === "solo" ? withoutGroupOnly(current.details) : current.details,
                  }
                : current,
        );
        setMessage(null);
    }

    function addOtherCity(cityOverride?: string) {
        const raw = (cityOverride ?? otherCity).trim();
        if (raw.length < 2) return;
        const value = raw.charAt(0).toUpperCase() + raw.slice(1);
        setDetails((current) => {
            const list = current.other_cities ?? [];
            if (list.includes(value) || value === homeCity.trim() || list.length >= MAX_OTHER_CITIES) return current;
            return { ...current, other_cities: [...list, value] };
        });
        setOtherCity("");
    }

    function addCustomMulti(key: "event_types" | "includes", rawInput: string, maxLen: number, clear: () => void) {
        const raw = rawInput.trim();
        if (raw.length < 2) return;
        const value = raw.slice(0, MAX_CUSTOM_TAG_LENGTH);
        const formatted = value.charAt(0).toUpperCase() + value.slice(1);
        setDetails((current) => {
            const list = current[key] ?? [];
            if (list.includes(formatted) || list.length >= maxLen) return current;
            return { ...current, [key]: [...list, formatted] };
        });
        clear();
    }

    function applyCustomSingle(key: "duration" | "setup", rawInput: string, clear: () => void) {
        const raw = rawInput.trim();
        if (raw.length < 2) return;
        setDetails((current) => ({ ...current, [key]: raw.slice(0, MAX_CUSTOM_TAG_LENGTH) }));
        clear();
    }

    async function save() {
        if (!form || saving) return;
        if (form.kind === "group" && !form.size) {
            setMessage("Indica cuántas personas son para guardar un perfil de grupo.");
            return;
        }
        setSaving(true);
        setMessage(null);
        try {
            await updateMusicianProfile({
                profile_type: form.kind,
                group_size: form.kind === "group" ? form.size : null,
                details: form.details,
                ...(coverageDirty
                    ? {
                          coverage_center_lat: coverageCenterLat,
                          coverage_center_lng: coverageCenterLng,
                          coverage_rings: coverageRings,
                      }
                    : {}),
            });
            setInitial(JSON.stringify(form));
            setCoverageDirty(false);
            onSaved?.();
            addToast({ title: "Detalles guardados", description: "Tu perfil se actualiza sin pasar por revisión.", color: "success" });
        } catch (error) {
            const text = error instanceof ApiError && error.message ? error.message : "No pudimos guardar. Inténtalo de nuevo.";
            setMessage(text);
            addToast({ title: "No se pudo guardar", description: text, color: "danger" });
        } finally {
            setSaving(false);
        }
    }

    const selectedCities: Option[] = (form.details.other_cities ?? []).map((city) => ({
        value: city,
        label: city,
        icon: getCityIcon(city),
    }));
    const citiesFull = (form.details.other_cities?.length ?? 0) >= MAX_OTHER_CITIES;
    const customEventOptions: Option[] = (form.details.event_types ?? [])
        .filter((v) => !EVENT_TYPE_OPTIONS.some((o) => o.value === v))
        .map((v) => ({ value: v, label: v, icon: "mdi:star-outline" }));
    const customDurationOption: Option[] =
        form.details.duration && !DURATION_OPTIONS.some((o) => o.value === form.details.duration)
            ? [{ value: form.details.duration, label: form.details.duration, icon: "mdi:clock-outline" }]
            : [];
    const customIncludeOptions: Option[] = (form.details.includes ?? [])
        .filter((v) => !INCLUDE_OPTIONS.some((o) => o.value === v))
        .map((v) => ({ value: v, label: v, icon: "mdi:check-circle-outline" }));
    const customSetupOption: Option[] =
        form.details.setup && !SETUP_OPTIONS.some((o) => o.value === form.details.setup)
            ? [{ value: form.details.setup, label: form.details.setup, icon: "mdi:timer-outline" }]
            : [];
    const eventsFull = (form.details.event_types?.length ?? 0) >= MAX_EVENT_TYPES;
    const includesFull = (form.details.includes?.length ?? 0) >= MAX_INCLUDES;

    return (
        <Card className="w-full" shadow="sm">
            <CardHeader className="flex flex-col items-start gap-1 px-5 pt-5 sm:px-6">
                <h2 className="text-xl font-bold">Detalles de tu perfil</h2>
                <p className="text-sm text-default-500">
                    Completa lo que quieras: los clientes lo ven en tu perfil. Cambiar esto no manda tu perfil a revisión.
                </p>
            </CardHeader>
            <CardBody className="grid gap-7 px-5 pb-6 sm:px-6">
                <div role="radiogroup" aria-label="Cómo trabajas" className="grid gap-3 sm:grid-cols-2">
                    {PROFILE_KIND_OPTIONS.map((option) => {
                        const on = form.kind === option.value;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                onClick={() => chooseKind(option.value)}
                                className={`flex min-h-20 items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none ${
                                    on ? "border-primary-text bg-primary/10" : "border-default-200 bg-content1 hover:border-primary-text"
                                }`}
                            >
                                <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${on ? "bg-primary-text text-background" : "bg-default-100"}`}>
                                    <Icon icon={option.icon} width={24} aria-hidden="true" />
                                </span>
                                <span className="grid">
                                    <span className="font-semibold">{option.title}</span>
                                    <span className="text-sm text-default-500">{option.description}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>
                {form.kind === "group" ? (
                    <>
                        <Group label="¿Cuántas personas son?">
                            {GROUP_SIZE_OPTIONS.map((o) => (
                                <ChoiceChip key={o.value} label={o.label} icon={o.icon} selected={form.size === o.value} onToggle={() => setForm((c) => (c ? { ...c, size: o.value } : c))} />
                            ))}
                        </Group>
                        <Group label="¿Cómo suena tu grupo?">{single("format", FORMAT_OPTIONS)}</Group>
                    </>
                ) : null}

                <fieldset className="grid gap-3">
                    <legend className="text-[15px] font-semibold">Eventos que animas (puedes elegir varios)</legend>
                    <div className="flex flex-wrap gap-2.5">{multi("event_types", [...EVENT_TYPE_OPTIONS, ...customEventOptions])}</div>
                    <div className="flex gap-2">
                        <Input
                            aria-label="Agregar otro tipo de evento"
                            placeholder="Otro tipo de evento (ej. Graduaciones)"
                            variant="bordered"
                            radius="lg"
                            value={otherEventType}
                            onValueChange={setOtherEventType}
                            isDisabled={eventsFull}
                            maxLength={MAX_CUSTOM_TAG_LENGTH}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    addCustomMulti("event_types", otherEventType, MAX_EVENT_TYPES, () => setOtherEventType(""));
                                }
                            }}
                        />
                        <Button
                            type="button"
                            variant="bordered"
                            radius="lg"
                            className="h-12 shrink-0"
                            isDisabled={otherEventType.trim().length < 2 || eventsFull}
                            onPress={() => addCustomMulti("event_types", otherEventType, MAX_EVENT_TYPES, () => setOtherEventType(""))}
                        >
                            Agregar
                        </Button>
                    </div>
                </fieldset>
                <Group label="¿Con cuántos invitados sueles trabajar?">{single("audience", AUDIENCE_OPTIONS)}</Group>
                <fieldset className="grid gap-3">
                    <legend className="text-[15px] font-semibold">Duración habitual de tu show</legend>
                    <div className="flex flex-wrap gap-2.5">{single("duration", [...DURATION_OPTIONS, ...customDurationOption])}</div>
                    <div className="flex gap-2">
                        <Input
                            aria-label="Otra duración del show"
                            placeholder="Otra duración (ej. 90 minutos)"
                            variant="bordered"
                            radius="lg"
                            value={otherDuration}
                            onValueChange={setOtherDuration}
                            maxLength={MAX_CUSTOM_TAG_LENGTH}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    applyCustomSingle("duration", otherDuration, () => setOtherDuration(""));
                                }
                            }}
                        />
                        <Button
                            type="button"
                            variant="bordered"
                            radius="lg"
                            className="h-12 shrink-0"
                            isDisabled={otherDuration.trim().length < 2}
                            onPress={() => applyCustomSingle("duration", otherDuration, () => setOtherDuration(""))}
                        >
                            Usar
                        </Button>
                    </div>
                </fieldset>
                <fieldset className="grid gap-3">
                    <legend className="text-[15px] font-semibold">¿Qué incluye tu tarifa? (puedes elegir varios)</legend>
                    <p className="-mt-1 text-sm text-default-500">El cliente lo ve antes de contratar y te hace menos preguntas.</p>
                    <div className="flex flex-wrap gap-2.5">{multi("includes", [...INCLUDE_OPTIONS, ...customIncludeOptions])}</div>
                    <div className="flex gap-2">
                        <Input
                            aria-label="Agregar otro elemento que incluye tu tarifa"
                            placeholder="Otro (ej. Saxofonista extra)"
                            variant="bordered"
                            radius="lg"
                            value={otherInclude}
                            onValueChange={setOtherInclude}
                            isDisabled={includesFull}
                            maxLength={MAX_CUSTOM_TAG_LENGTH}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    addCustomMulti("includes", otherInclude, MAX_INCLUDES, () => setOtherInclude(""));
                                }
                            }}
                        />
                        <Button
                            type="button"
                            variant="bordered"
                            radius="lg"
                            className="h-12 shrink-0"
                            isDisabled={otherInclude.trim().length < 2 || includesFull}
                            onPress={() => addCustomMulti("includes", otherInclude, MAX_INCLUDES, () => setOtherInclude(""))}
                        >
                            Agregar
                        </Button>
                    </div>
                </fieldset>
                <fieldset className="grid gap-3">
                    <legend className="text-[15px] font-semibold">Tiempo que necesitas para montar</legend>
                    <div className="flex flex-wrap gap-2.5">{single("setup", [...SETUP_OPTIONS, ...customSetupOption])}</div>
                    <div className="flex gap-2">
                        <Input
                            aria-label="Otro tiempo de montaje"
                            placeholder="Otro tiempo (ej. 45 minutos)"
                            variant="bordered"
                            radius="lg"
                            value={otherSetup}
                            onValueChange={setOtherSetup}
                            maxLength={MAX_CUSTOM_TAG_LENGTH}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    applyCustomSingle("setup", otherSetup, () => setOtherSetup(""));
                                }
                            }}
                        />
                        <Button
                            type="button"
                            variant="bordered"
                            radius="lg"
                            className="h-12 shrink-0"
                            isDisabled={otherSetup.trim().length < 2}
                            onPress={() => applyCustomSingle("setup", otherSetup, () => setOtherSetup(""))}
                        >
                            Usar
                        </Button>
                    </div>
                </fieldset>
                {form.kind === "group" ? <Group label="¿Pueden tocar con menos integrantes?">{single("reduced", YES_NO_OPTIONS)}</Group> : null}

                <fieldset className="grid gap-3">
                    <legend className="text-[15px] font-semibold">Otras ciudades donde te presentas (puedes elegir varias)</legend>
                    {selectedCities.length > 0 ? (
                        <div className="flex flex-wrap gap-2.5">{multi("other_cities", selectedCities)}</div>
                    ) : null}
                    <div className="flex gap-2">
                        <CityAutocompleteInput
                            value={otherCity}
                            onChange={setOtherCity}
                            onSelect={(city) => addOtherCity(city)}
                            exclude={[homeCity, ...(form.details.other_cities ?? [])].filter(Boolean)}
                            ariaLabel="Agregar otra ciudad"
                            placeholder="Busca o escribe una ciudad (ej. Arequipa, Bogotá...)"
                            disabled={citiesFull}
                            className="flex-1"
                            inputClassName="h-12 text-sm"
                        />
                        <Button type="button" variant="bordered" radius="lg" className="h-12 shrink-0" isDisabled={otherCity.trim().length < 2 || citiesFull} onPress={() => addOtherCity()}>
                            Agregar
                        </Button>
                    </div>
                    <div className="pt-1">
                        {!showCoverageMap ? (
                            <Button
                                type="button"
                                size="sm"
                                variant="flat"
                                color="primary"
                                radius="full"
                                className="font-semibold"
                                startContent={<Icon icon="lucide:radar" width={15} />}
                                onPress={() => setShowCoverageMap(true)}
                            >
                                Definir radios de cobertura y recargos en el mapa
                            </Button>
                        ) : (
                            <CoverageRadiusMap
                                compact
                                centerLat={coverageCenterLat}
                                centerLng={coverageCenterLng}
                                rings={coverageRings}
                                defaultCityQuery={homeCity}
                                onChange={(next) => {
                                    setCoverageCenterLat(next.centerLat);
                                    setCoverageCenterLng(next.centerLng);
                                    setCoverageRings(next.rings);
                                    setCoverageDirty(true);
                                }}
                            />
                        )}
                    </div>
                </fieldset>
                <Group label="¿Cobras viáticos fuera de tu ciudad?">{single("travel_fee", TRAVEL_FEE_OPTIONS)}</Group>
                <Group label="Antelación mínima para reservar">{single("notice", NOTICE_OPTIONS)}</Group>
                <Group label="Años de experiencia">{single("experience", EXPERIENCE_OPTIONS)}</Group>

                {message ? (
                    <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger-text">
                        <Icon icon="material-symbols:error-outline" width={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{message}</span>
                    </p>
                ) : null}
                <div className="flex items-center justify-end gap-3">
                    {!dirty ? <span className="text-sm text-default-500">Sin cambios por guardar</span> : null}
                    <Button color="primary" radius="lg" size="lg" className="font-semibold" isLoading={saving} isDisabled={!dirty} onPress={() => void save()}>
                        Guardar detalles
                    </Button>
                </div>
            </CardBody>
        </Card>
    );
}
