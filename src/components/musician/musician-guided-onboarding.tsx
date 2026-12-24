"use client";

import { FormEvent, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Input, Modal, ModalBody, ModalContent, ModalHeader, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import ConnectedAccountsCard from "@/components/auth/connected-accounts-card";
import AppLogo from "@/components/layout/app-logo";
import CalendarConnectionCard from "@/components/musician/calendar-connection-card";
import ProfilePreview from "@/components/musician/onboarding-preview/profile-preview";
import { isSafePhotoSrc, type PreviewDraft, type PreviewFocus } from "@/components/musician/onboarding-preview/types";
import ChoiceChip from "@/components/ui/choice-chip";
import { CameraCaptureModal } from "@/components/ui/camera-capture-modal";
import { CityAutocompleteInput } from "@/components/ui/city-autocomplete-input";
import CoverageRadiusMap, { type CoverageRing } from "@/components/ui/coverage-radius-map";
import { useAuth } from "@/contexts/auth-context";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ApiError } from "@/lib/api";
import {
    BIO_MIN_LENGTH,
    CHAPTERS,
    GENRE_OPTIONS,
    INSTRUMENT_OPTIONS,
    MAX_GENRES,
    OPTIONAL_STEPS,
    STEP_CHAPTER,
    buildBioDraft,
    dataFromProfile,
    emptyGuideData,
    flowFor,
    guideStepsFor,
    minutesLeft,
    resumeStep,
    improveStep,
    totalMinutes,
    validateStep,
    type GuideData,
    type GuideError,
    type GuideField,
    type GuideStepId,
} from "@/lib/onboarding-guide";
import {
    OTHER_GENRE_ICON,
    OTHER_INSTRUMENT_ICON,
    getCityIcon,
    getGenreIcon,
    getGuideInstrumentIcon,
} from "@/lib/onboarding-icons";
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
    type Option,
    type ProfileDetails,
    SETUP_OPTIONS,
    TRAVEL_FEE_OPTIONS,
    YES_NO_OPTIONS,
    eventLabels,
    profileBadge,
    showRows,
    toggleInList,
    withoutGroupOnly,
} from "@/lib/profile-details";
import {
    consumeOnboardingReturnState,
    setActiveProfileId,
} from "@/lib/active-profile";
import {
    deleteAdditionalMusicianProfile,
    getMusicianProfile,
    invalidateProfileVerificationCache,
    submitMusicianProfile,
    updateMusicianProfile,
} from "@/lib/profiles";
import { resolveUploadUrl, uploadFile, uploadSignatureDataUrl } from "@/lib/uploads";
import { formatRate } from "@/lib/booking-labels";
import { useConfirm } from "@/hooks/use-confirm";

const FOCUS_SELECTORS: Record<GuideField, string> = {
    kind: "#guide-kind button",
    groupSize: "#guide-group-size button",
    name: "#guide-name",
    genres: "#guide-genres button:not([disabled])",
    instruments: "#guide-instruments button",
    city: "#guide-city",
    price: "#guide-price",
    photo: "#guide-photo-pick",
    bio: "#guide-bio",
    fullname: "#guide-fullname",
    dni: "#guide-dni-pick",
    signature: "#guide-signature canvas",
    review: "[data-guide-change]",
};

/** Parte del perfil público que alimenta cada paso (se resalta en la vista previa). */
const STEP_FOCUS: Partial<Record<GuideStepId, PreviewFocus>> = {
    tipo: "name",
    nombre: "name",
    toca: "specialty",
    eventos: "events",
    donde: "location",
    show: "show",
    reservas: "show",
    foto: "photo",
    bio: "bio",
};

/** Texto que explica qué parte del perfil alimenta el paso. */
const STEP_FEEDS: Partial<Record<GuideStepId, string>> = {
    tipo: "Alimenta la etiqueta de tu perfil",
    nombre: "Alimenta el título de tu perfil",
    toca: "Alimenta Instrumentos y Géneros",
    eventos: "Alimenta «Eventos que anima»",
    donde: "Alimenta tu ubicación y la barra de precio",
    show: "Alimenta «Sobre el show»",
    reservas: "Alimenta «Sobre el show»",
    foto: "Alimenta la portada de tu perfil",
    bio: "Alimenta «Sobre el músico»",
};

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function errorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.message) return error.message;
    if (error instanceof Error && error.message) return error.message;
    return fallback;
}

function FieldError({ id, error, field }: { id: string; error: GuideError | null; field: GuideField }) {
    const active = error?.field === field;
    return (
        <p id={id} role="alert" className={active ? "flex items-start gap-2 text-sm font-medium text-danger-text" : "hidden"}>
            {active ? (
                <>
                    <Icon icon="material-symbols:error-outline" width={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{error?.message}</span>
                </>
            ) : null}
        </p>
    );
}

/** Progreso por capítulos: cada tramo se llena a medida que se avanza y el capítulo actual se lee a la vista. */
function ChapterBar({ step, flow, isMember = false }: { step: GuideStepId; flow: GuideStepId[]; isMember?: boolean }) {
    const activeChapters = CHAPTERS.filter((c) => flow.some((s) => STEP_CHAPTER[s] === c.id));
    const currentId = STEP_CHAPTER[step];
    const done = step === "enviado";
    const currentIndex = done ? activeChapters.length : activeChapters.findIndex((c) => c.id === currentId);
    return (
        <div className="grid gap-1.5">
            <div
                role="progressbar"
                aria-label="Progreso del perfil"
                aria-valuemin={0}
                aria-valuemax={activeChapters.length}
                aria-valuenow={Math.max(0, currentIndex)}
                className="flex gap-1.5"
            >
                {activeChapters.map((chapter, index) => {
                    const stepsHere = flow.filter((s) => STEP_CHAPTER[s] === chapter.id);
                    const position = currentId === chapter.id ? stepsHere.indexOf(step) : 0;
                    const fill = index < currentIndex ? 100 : index === currentIndex ? ((position + 0.4) / Math.max(1, stepsHere.length)) * 100 : 0;
                    return (
                        <div key={chapter.id} className="h-[5px] flex-1 overflow-hidden rounded-full bg-default-200">
                            <div className="h-full rounded-full bg-primary-text transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${fill}%` }} />
                        </div>
                    );
                })}
            </div>
            <div className="hidden gap-1.5 sm:flex" aria-hidden="true">
                {activeChapters.map((chapter, index) => (
                    <span key={chapter.id} className={`flex-1 text-[11px] ${index === currentIndex ? "font-semibold text-primary-text" : index < currentIndex ? "text-default-600" : "text-default-400"}`}>
                        {isMember && chapter.id === "verificacion" ? "Confirmación" : chapter.title}
                    </span>
                ))}
            </div>
        </div>
    );
}

type SingleDetailKey = "audience" | "duration" | "setup" | "travel_fee" | "notice" | "experience" | "format" | "reduced";
type MultiDetailKey = "event_types" | "includes" | "other_cities";

function Note({ children }: { children: React.ReactNode }) {
    return (
        <p className="flex items-start gap-2 text-sm text-default-500">
            <Icon icon="material-symbols:lock-outline" width={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{children}</span>
        </p>
    );
}

export default function MusicianGuidedOnboarding({
    proMode = false,
    initialStep = null,
}: {
    proMode?: boolean;
    initialStep?: GuideStepId | null;
} = {}) {
    const router = useRouter();
    const { user, isLoading: isAuthLoading, refresh } = useAuth();
    const isDesktop = useMediaQuery("(min-width: 1024px)");

    const [phase, setPhase] = useState<"loading" | "error" | "ready">("loading");
    const [loadError, setLoadError] = useState<string | null>(null);
    const [step, setStep] = useState<GuideStepId>("welcome");
    const [data, setData] = useState<GuideData>(emptyGuideData());
    const [returnTo, setReturnTo] = useState<GuideStepId | null>(null);
    const [error, setError] = useState<GuideError | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState<"photo" | "dni" | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [dniPreview, setDniPreview] = useState<string | null>(null);
    const [showSaved, setShowSaved] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [otherGenre, setOtherGenre] = useState("");
    const [otherInstrument, setOtherInstrument] = useState("");
    const [otherCity, setOtherCity] = useState("");
    const [coverageCenterLat, setCoverageCenterLat] = useState<number | null>(null);
    const [coverageCenterLng, setCoverageCenterLng] = useState<number | null>(null);
    const [coverageRings, setCoverageRings] = useState<CoverageRing[]>([]);
    const [coverageDirty, setCoverageDirty] = useState(false);
    const [showCoverageMap, setShowCoverageMap] = useState(false);
    const [otherEventType, setOtherEventType] = useState("");
    const [otherInclude, setOtherInclude] = useState("");
    const [otherDuration, setOtherDuration] = useState("");
    const [otherSetup, setOtherSetup] = useState("");
    const [cameraTarget, setCameraTarget] = useState<"photo" | "dni" | null>(null);
    const [chapterNote, setChapterNote] = useState<string | null>(null);
    const [showHour, setShowHour] = useState(false);
    const [isAdditional, setIsAdditional] = useState(false);
    /** Ya publicó: la guía solo pide lo que falta y no vuelve a publicar. */
    const [improving, setImproving] = useState(false);
    const [currentProfileId, setCurrentProfileId] = useState<string | null>(null);
    const { confirm, confirmDialog } = useConfirm();
    const [cancelling, setCancelling] = useState(false);
    const isMember = data.isEnsembleOnly && !isAdditional;
    const flow = useMemo(() => flowFor(isAdditional, isMember, improving), [isAdditional, isMember, improving]);
    const guideSteps = useMemo(() => guideStepsFor(isAdditional, isMember, improving), [isAdditional, isMember, improving]);
    const [announce, setAnnounce] = useState("");
    // El campo que se está editando manda sobre el paso: la vista previa resalta lo que tocas.
    const [fieldFocus, setFieldFocus] = useState<PreviewFocus>(null);

    const headingRef = useRef<HTMLHeadingElement>(null);
    const photoInput = useRef<HTMLInputElement>(null);
    const dniInput = useRef<HTMLInputElement>(null);
    const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(async () => {
        if (isAuthLoading) return;
        if (!user) {
            router.replace("/login?redirect=/musician/onboarding");
            return;
        }
        if (user.role !== "musician") {
            router.replace(user.role === "admin" ? "/admin" : "/contractor/bookings");
            return;
        }
        setPhase("loading");
        setLoadError(null);
        try {
            const profile = await getMusicianProfile();
            const memberAlreadyReady =
                Boolean(profile.is_ensemble_only) &&
                Boolean((profile.fullname || profile.stage_name || "").trim()) &&
                (profile.instruments?.length ?? 0) > 0;
            if (
                (!proMode && profile.status === "published") ||
                memberAlreadyReady
            ) {
                router.replace(memberAlreadyReady ? "/musician/bookings" : "/musician");
                return;
            }
            const initial = dataFromProfile(profile, user.fullname);
            setData(initial);
            setShowHour(Boolean(initial.priceHour));
            const additional = profile.is_primary === false;
            setIsAdditional(additional);
            setCurrentProfileId(profile.id ?? null);
            const improve = profile.status === "published" && !initial.isEnsembleOnly;
            setImproving(improve);
            const flow = flowFor(additional, Boolean(initial.isEnsembleOnly), improve);
            if (initialStep && flow.includes(initialStep)) {
                setStep(initialStep);
            } else {
                setStep(improve ? improveStep(initial, additional) : resumeStep(initial));
            }
            setPhase("ready");
        } catch (err) {
            setLoadError(
                errorMessage(err, "No pudimos cargar tu perfil. Revisa tu conexión e inténtalo de nuevo."),
            );
            setPhase("error");
        }
    }, [isAuthLoading, router, user, proMode, initialStep]);

    useEffect(() => {
        void Promise.resolve().then(() => load());
    }, [load]);

    // El foco va al título del paso (o al primer campo del primer paso): así lo anuncian los lectores de pantalla.
    useEffect(() => {
        if (phase !== "ready") return;
        window.scrollTo({ top: 0 });
        if (step === "nombre") return;
        headingRef.current?.focus({ preventScroll: true });
    }, [step, phase]);

    useEffect(() => {
        if (!showSaved) return;
        savedTimer.current = setTimeout(() => setShowSaved(false), 1800);
        return () => {
            if (savedTimer.current) clearTimeout(savedTimer.current);
        };
    }, [showSaved]);

    useEffect(() => {
        return () => {
            if (noteTimer.current) clearTimeout(noteTimer.current);
        };
    }, []);

    useEffect(() => {
        return () => {
            if (photoPreview) URL.revokeObjectURL(photoPreview);
        };
    }, [photoPreview]);
    useEffect(() => {
        return () => {
            if (dniPreview) URL.revokeObjectURL(dniPreview);
        };
    }, [dniPreview]);

    function patch(partial: Partial<GuideData>, clear?: GuideField) {
        setData((current) => ({ ...current, ...partial }));
        setFormError(null);
        if (clear && error?.field === clear) setError(null);
    }

    function showError(next: GuideError) {
        setError(next);
        requestAnimationFrame(() => {
            const el = document.querySelector<HTMLElement>(FOCUS_SELECTORS[next.field]);
            el?.focus();
        });
    }

    function goTo(next: GuideStepId) {
        setError(null);
        setFormError(null);
        setFieldFocus(null);
        // Al terminar un capítulo se reconoce el avance. Solo hacia adelante y fuera de «Cambiar» desde la revisión.
        const from = STEP_CHAPTER[step];
        const to = STEP_CHAPTER[next];
        const forward = flow.indexOf(next) > flow.indexOf(step);
        if (noteTimer.current) clearTimeout(noteTimer.current);
        if (!returnTo && forward && from && to && from !== to) {
            const done = CHAPTERS.find((c) => c.id === from)?.title;
            const upcoming = CHAPTERS.find((c) => c.id === to)?.title;
            setChapterNote(`${done} listo. Sigue: ${upcoming}.`);
            noteTimer.current = setTimeout(() => setChapterNote(null), 3500);
        } else {
            setChapterNote(null);
        }
        setStep(next);
    }

    function advance() {
        if (returnTo) {
            const target = returnTo;
            setReturnTo(null);
            goTo(target);
            return;
        }
        goTo(guideSteps[guideSteps.indexOf(step) + 1]);
    }

    function goBack() {
        if (returnTo) {
            const target = returnTo;
            setReturnTo(null);
            goTo(target);
            return;
        }
        const index = guideSteps.indexOf(step);
        if (index > 0) goTo(guideSteps[index - 1]);
    }

    async function persist(current: GuideStepId) {
        switch (current) {
            case "tipo":
                if (data.isEnsembleOnly) {
                    await updateMusicianProfile({
                        is_ensemble_only: true,
                        profile_type: "solo",
                        group_size: null,
                    });
                } else {
                    await updateMusicianProfile({
                        // Quien antes eligió «integrante» y cambió de idea debe volver a salir en las búsquedas.
                        is_ensemble_only: false,
                        profile_type: data.profileType ?? "solo",
                        group_size: data.profileType === "group" ? data.groupSize : null,
                        details: data.details,
                    });
                }
                break;
            case "nombre":
                if (data.isEnsembleOnly) {
                    await updateMusicianProfile({
                        is_ensemble_only: true,
                        fullname: data.name.trim(),
                        stage_name: data.name.trim(),
                        ...(data.photoUrl ? { profile_image_url: data.photoUrl } : {}),
                    });
                } else {
                    await updateMusicianProfile({ stage_name: data.name.trim() });
                }
                break;
            case "toca":
                if (data.isEnsembleOnly) {
                    await updateMusicianProfile({
                        is_ensemble_only: true,
                        instruments: data.instruments,
                    });
                } else {
                    await updateMusicianProfile({ genres: data.genres, instruments: data.instruments, details: data.details });
                }
                break;
            case "eventos":
            case "show":
                await updateMusicianProfile({ details: data.details });
                break;
            case "reservas":
                await updateMusicianProfile({
                    details: data.details,
                    ...(coverageDirty
                        ? {
                              coverage_center_lat: coverageCenterLat,
                              coverage_center_lng: coverageCenterLng,
                              coverage_rings: coverageRings,
                          }
                        : {}),
                });
                break;
            case "donde":
                await updateMusicianProfile({
                    location_city: data.city.trim(),
                    price_per_event: Number(data.price),
                    price_per_hour: data.priceHour ? Number(data.priceHour) : null,
                });
                break;
            case "foto":
                await updateMusicianProfile({ profile_image_url: data.photoUrl });
                break;
            case "bio":
                await updateMusicianProfile({ bio: data.bio.trim(), details: data.details });
                break;
            case "dni":
                await updateMusicianProfile({ fullname: data.fullname.trim(), id_document_url: data.dniUrl });
                break;
            case "firma":
                if (data.signatureDataUrl) {
                    const url = await uploadSignatureDataUrl(data.signatureDataUrl);
                    await updateMusicianProfile({ signature_image_url: url });
                    setData((currentData) => ({ ...currentData, signatureUrl: url, signatureDataUrl: null }));
                }
                break;
            default:
                break;
        }
    }

    /** Sale de la guía de un perfil adicional y vuelve al perfil activo previo (si el borrador está vacío, lo descarta). */
    function leaveAdditionalProfile() {
        const isBlankDraft =
            !data.name.trim() &&
            data.genres.length === 0 &&
            data.instruments.length === 0 &&
            !data.photoUrl &&
            !data.bio.trim();
        if (isBlankDraft && currentProfileId) {
            void deleteAdditionalMusicianProfile(currentProfileId).catch(() => {});
        }
        const { previousProfileId, returnPath } = consumeOnboardingReturnState();
        setActiveProfileId(previousProfileId);
        invalidateProfileVerificationCache("musician");
        router.replace(returnPath);
    }

    /** Cancela explícitamente la creación del perfil adicional eliminando el borrador y regresando a la vista anterior. */
    async function cancelAdditionalProfile() {
        if (cancelling || busy) return;
        const accepted = await confirm({
            title: "¿Cancelar este perfil nuevo?",
            description: "Se borrará lo que escribiste y las fotos que subiste para este perfil. Tu perfil anterior no cambia.",
            confirmLabel: "Sí, cancelar",
            cancelLabel: "Seguir creándolo",
        });
        if (!accepted) return;
        setCancelling(true);
        try {
            if (currentProfileId) {
                await deleteAdditionalMusicianProfile(currentProfileId);
            } else {
                await deleteAdditionalMusicianProfile();
            }
        } catch {
            // Si ya no existía o falló la red, igual devolvemos al usuario a su perfil anterior.
        } finally {
            const { previousProfileId, returnPath } = consumeOnboardingReturnState();
            setActiveProfileId(previousProfileId);
            invalidateProfileVerificationCache("musician");
            addToast({
                title: "Creación de perfil cancelada",
                description: "Regresaste a tu perfil anterior.",
                color: "default",
            });
            setCancelling(false);
            router.replace(returnPath);
        }
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (busy || uploading) return;
        if (step === "welcome") {
            goTo("tipo");
            return;
        }
        if (step === "enviado") {
            // Un perfil adicional ya enviado: se vuelve al perfil principal, que es el que tiene el panel completo.
            if (improving) router.replace("/musician");
            else if (isAdditional) leaveAdditionalProfile();
            else if (isMember) router.replace("/musician/bookings");
            else router.replace("/musician");
            return;
        }
        const problem = validateStep(step, data);
        if (problem) {
            showError(problem);
            return;
        }
        setError(null);
        setFormError(null);
        setBusy(true);
        try {
            if (step === "revision") {
                if (isMember) {
                    await updateMusicianProfile({
                        is_ensemble_only: true,
                        fullname: data.name.trim(),
                        stage_name: data.name.trim(),
                        instruments: data.instruments,
                        ...(data.photoUrl ? { profile_image_url: data.photoUrl } : {}),
                    });
                    invalidateProfileVerificationCache("musician");
                    await refresh();
                    goTo("enviado");
                } else {
                    await submitMusicianProfile();
                    await refresh();
                    goTo("enviado");
                }
            } else {
                await persist(step);
                setShowSaved(true);
                advance();
            }
        } catch (err) {
            const message = errorMessage(err, "No pudimos guardar. Inténtalo de nuevo.");
            if (step === "nombre") {
                showError({ field: "name", message });
            } else if (step === "revision") {
                showError({ field: "review", message });
            } else {
                setFormError(message);
            }
            addToast({ title: "No se pudo guardar", description: message, color: "danger" });
        } finally {
            setBusy(false);
        }
    }

    async function handleFile(kind: "photo" | "dni", file: File | undefined) {
        if (!file) return;
        setUploading(kind);
        setError(null);
        setFormError(null);
        try {
            const url = await uploadFile(file, { private: kind === "dni" });
            const preview = URL.createObjectURL(file);
            if (kind === "photo") {
                setPhotoPreview(preview);
                patch({ photoUrl: url }, "photo");
            } else {
                setDniPreview(preview);
                patch({ dniUrl: url }, "dni");
            }
        } catch (err) {
            const message = errorMessage(err, "No pudimos subir el archivo. Inténtalo de nuevo.");
            showError({ field: kind === "photo" ? "photo" : "dni", message });
        } finally {
            setUploading(null);
        }
    }

    // Actualizador funcional: dos toques seguidos no pisan el estado del anterior.
    function toggle(list: "genres" | "instruments", value: string) {
        setData((current) => {
            const items = current[list];
            if (items.includes(value)) return { ...current, [list]: items.filter((item) => item !== value) };
            if (list === "genres" && items.length >= MAX_GENRES) return current;
            return { ...current, [list]: [...items, value] };
        });
        setFormError(null);
        if (error?.field === list) setError(null);
    }

    function chooseKind(value: "solo" | "group") {
        setData((current) => ({
            ...current,
            isEnsembleOnly: false,
            profileType: value,
            groupSize: value === "group" ? current.groupSize : null,
            details: value === "solo" ? withoutGroupOnly(current.details) : current.details,
        }));
        setFormError(null);
        if (error?.field === "kind") setError(null);
    }

    function chooseMember() {
        setData((current) => ({
            ...current,
            isEnsembleOnly: true,
            profileType: "solo",
            groupSize: null,
        }));
        setFormError(null);
        if (error?.field === "kind") setError(null);
    }

    function setDetails(update: (current: ProfileDetails) => ProfileDetails) {
        setData((current) => ({ ...current, details: update(current.details) }));
        setFormError(null);
    }

    function toggleSingle(key: SingleDetailKey, value: string) {
        setDetails((current) => {
            const next = { ...current };
            if (next[key] === value) delete next[key];
            else next[key] = value;
            return next;
        });
    }

    function toggleMulti(key: MultiDetailKey, value: string) {
        setDetails((current) => {
            const list = toggleInList(current[key], value);
            const next = { ...current };
            if (list) next[key] = list;
            else delete next[key];
            return next;
        });
    }

    function addOtherCity(cityOverride?: string) {
        const raw = (cityOverride ?? otherCity).trim();
        if (raw.length < 2) return;
        const value = raw.charAt(0).toUpperCase() + raw.slice(1);
        setDetails((current) => {
            const list = current.other_cities ?? [];
            if (list.includes(value) || value === data.city.trim() || list.length >= MAX_OTHER_CITIES) return current;
            return { ...current, other_cities: [...list, value] };
        });
        setOtherCity("");
        setAnnounce(`${value} agregada`);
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
        setAnnounce(`${formatted} agregado`);
    }

    function applyCustomSingle(key: "duration" | "setup", rawInput: string, clear: () => void) {
        const raw = rawInput.trim();
        if (raw.length < 2) return;
        const value = raw.slice(0, MAX_CUSTOM_TAG_LENGTH);
        setDetails((current) => ({ ...current, [key]: value }));
        clear();
        setAnnounce(`${value} seleccionado`);
    }

    function addOther(list: "genres" | "instruments") {
        const raw = (list === "genres" ? otherGenre : otherInstrument).trim();
        if (!raw) return;
        const value = raw.charAt(0).toUpperCase() + raw.slice(1);
        if (list === "genres" && data.genres.length >= MAX_GENRES && !data.genres.includes(value)) return;
        setData((current) => {
            const items = current[list];
            return items.includes(value) ? current : { ...current, [list]: [...items, value] };
        });
        if (list === "genres") setOtherGenre("");
        else setOtherInstrument("");
        setAnnounce(`${value} agregado`);
        if (error?.field === list) setError(null);
    }

    const flowIndex = flow.indexOf(step) + 1; // 0 si no es un paso numerado
    const inFlow = flowIndex > 0;
    const chapterId = STEP_CHAPTER[step];
    const chapter = CHAPTERS.find((c) => c.id === chapterId);
    const chapterSteps = flow.filter((s) => STEP_CHAPTER[s] === chapterId);
    const chapterPosition = chapterSteps.indexOf(step) + 1;
    const isOptional = OPTIONAL_STEPS.includes(step);
    const photoSrc = photoPreview || resolveUploadUrl(data.photoUrl);
    const genresFull = data.genres.length >= MAX_GENRES;
    const previewFocus = fieldFocus ?? STEP_FOCUS[step] ?? null;
    const previewDraft = useMemo<PreviewDraft>(
        () => ({
            profileType: data.profileType ?? "solo",
            groupSize: data.groupSize ?? "",
            details: data.details,
            name: data.name,
            city: data.city,
            price: data.price,
            genres: data.genres,
            instruments: data.instruments,
            bio: data.bio,
            photo: photoSrc && isSafePhotoSrc(photoSrc) ? photoSrc : null,
        }),
        [data.profileType, data.groupSize, data.details, data.name, data.city, data.price, data.genres, data.instruments, data.bio, photoSrc],
    );
    const ctaLabel =
        step === "welcome"
            ? "Empezar"
            : step === "revision"
              ? isMember
                  ? "Finalizar perfil de integrante"
                  : "Publicar mi perfil"
              : step === "enviado"
                ? isMember
                    ? "Ir a mis eventos"
                    : "Ir a mi panel"
                : returnTo
                  ? "Guardar y volver"
                  : "Continuar";
    const ctaIcon =
        step === "revision"
            ? isMember
                ? "material-symbols:check-circle-outline"
                : "material-symbols:rocket-launch-outline"
            : "material-symbols:arrow-forward";

    if (isAuthLoading || phase === "loading") {
        return (
            <div className="flex min-h-[100dvh] items-center justify-center bg-background" role="status" aria-label="Cargando tu perfil">
                <div className="h-24 w-24 animate-pulse rounded-full bg-default-200 motion-reduce:animate-none" />
            </div>
        );
    }

    if (phase === "error") {
        return (
            <div className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
                <div className="grid max-w-sm gap-4 text-center" role="alert">
                    <h1 className="text-xl font-bold">No pudimos cargar tu perfil</h1>
                    <p className="text-default-500">{loadError}</p>
                    <Button color="primary" size="lg" onPress={() => void load()}>
                        Reintentar
                    </Button>
                </div>
            </div>
        );
    }

    function renderStep() {
        const title = (text: string, lead?: string) => (
            <div>
                {OPTIONAL_STEPS.includes(step) ? (
                    <span className="mb-2 inline-flex rounded-full bg-default-100 px-2.5 py-0.5 text-xs font-medium text-default-600">
                        Opcional · puedes omitirlo
                    </span>
                ) : null}
                <h1 ref={headingRef} tabIndex={-1} className="text-[28px] font-bold leading-tight tracking-tight outline-none">
                    {text}
                </h1>
                {lead ? <p className="mt-2.5 max-w-[42ch] text-default-500">{lead}</p> : null}
                {/* Texto informativo: sin fondo ni borde para que no parezca un botón. */}
                {!isMember && STEP_FEEDS[step] ? (
                    <p className="mt-3 flex items-center gap-1.5 text-sm text-primary-text">
                        <Icon icon="material-symbols:visibility-outline" width={16} aria-hidden="true" />
                        {STEP_FEEDS[step]}
                    </p>
                ) : null}
            </div>
        );
        const inputClasses = { inputWrapper: "min-h-14", input: "text-[17px]" };
        const singleChips = (key: SingleDetailKey, options: Option[]) =>
            options.map((option) => (
                <ChoiceChip key={option.value} label={option.label} icon={option.icon} selected={data.details[key] === option.value} onToggle={() => toggleSingle(key, option.value)} />
            ));
        const multiChips = (key: MultiDetailKey, options: Option[]) =>
            options.map((option) => (
                <ChoiceChip key={option.value} label={option.label} icon={option.icon} selected={(data.details[key] ?? []).includes(option.value)} onToggle={() => toggleMulti(key, option.value)} />
            ));
        const genreOptions = [...GENRE_OPTIONS, ...data.genres.filter((g) => !GENRE_OPTIONS.includes(g))];
        const instrumentOptions = [...INSTRUMENT_OPTIONS, ...data.instruments.filter((i) => !INSTRUMENT_OPTIONS.includes(i))];

        switch (step) {
            case "welcome":
                return (
                    <>
                        {title(
                            isAdditional ? "Agreguemos tu nuevo perfil" : "Armemos tu perfil",
                            `${flow.length} pasos cortos, unos ${totalMinutes(flow)} minutos. ${flow.filter((s) => OPTIONAL_STEPS.includes(s)).length} son opcionales. Se guarda solo: puedes salir y seguir cuando quieras.`,
                        )}
                        {isAdditional ? <Note>Tu documento, tu firma y tus datos de cobro ya los tenemos: no los repites.</Note> : null}
                        <Note>Tus datos privados, como tu documento, los ve solo el equipo de Chivapp.</Note>
                    </>
                );
            case "tipo":
                return (
                    <>
                        {title("¿Cómo trabajas?", "Así armamos tu perfil con lo que realmente te sirve. Puedes cambiarlo después.")}
                        <div id="guide-kind" role="radiogroup" aria-label="Cómo trabajas" className="grid gap-3">
                            {PROFILE_KIND_OPTIONS.map((option) => {
                                const on = !data.isEnsembleOnly && data.profileType === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        onClick={() => chooseKind(option.value)}
                                        className={`${FOCUS_RING} flex min-h-24 items-start gap-4 rounded-2xl border-2 p-4 text-left transition active:scale-[0.98] motion-reduce:transition-none ${
                                            on ? "border-primary-text bg-primary/10" : "border-default-200 bg-content1 hover:border-primary-text"
                                        }`}
                                    >
                                        <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${on ? "bg-primary-text text-background" : "bg-default-100"}`}>
                                            <Icon icon={option.icon} width={26} aria-hidden="true" />
                                        </span>
                                        <span className="grid gap-0.5">
                                            <span className="text-lg font-semibold">{option.title}</span>
                                            <span className="text-default-600">{option.description}</span>
                                            <span className="text-sm text-default-500">{option.note}</span>
                                        </span>
                                    </button>
                                );
                            })}
                            {!isAdditional ? (
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={data.isEnsembleOnly}
                                    onClick={chooseMember}
                                    className={`${FOCUS_RING} flex min-h-24 items-start gap-4 rounded-2xl border-2 p-4 text-left transition active:scale-[0.98] motion-reduce:transition-none ${
                                        data.isEnsembleOnly ? "border-primary-text bg-primary/10" : "border-default-200 bg-content1 hover:border-primary-text"
                                    }`}
                                >
                                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${data.isEnsembleOnly ? "bg-primary-text text-background" : "bg-default-100"}`}>
                                        <Icon icon="mdi:account-check-outline" width={26} aria-hidden="true" />
                                    </span>
                                    <span className="grid gap-0.5">
                                        <span className="text-lg font-semibold">Soy integrante de una agrupación</span>
                                        <span className="text-default-600">Tocas con una banda, mariachi u orquesta ya registrada.</span>
                                        <span className="text-sm text-default-500">Solo 4 pasos rápidos. Puedes convertirte en Perfil Pro cuando quieras.</span>
                                    </span>
                                </button>
                            ) : null}
                        </div>
                        <FieldError id="err-kind" error={error} field="kind" />
                        {!data.isEnsembleOnly && data.profileType === "group" ? (
                            <div className="grid gap-3 motion-safe:animate-appearance-in" role="group" aria-labelledby="lbl-group-size">
                                <span id="lbl-group-size" className="text-[15px] font-semibold">
                                    ¿Cuántas personas son?
                                </span>
                                <div id="guide-group-size" className="flex flex-wrap gap-2.5">
                                    {GROUP_SIZE_OPTIONS.map((option) => (
                                        <ChoiceChip
                                            key={option.value}
                                            label={option.label}
                                            icon={option.icon}
                                            selected={data.groupSize === option.value}
                                            onToggle={() => patch({ groupSize: option.value }, "groupSize")}
                                        />
                                    ))}
                                </div>
                                <FieldError id="err-group-size" error={error} field="groupSize" />
                            </div>
                        ) : null}
                    </>
                );
            case "nombre":
                return (
                    <>
                        {title(
                            isMember ? "¿Cómo te llamas?" : "¿Cómo te conocen?",
                            isMember
                                ? "Así te identifican el líder de tu agrupación y tus compañeros en cada evento."
                                : "Es lo primero que verá un cliente. Usa tu nombre artístico o el de tu grupo.",
                        )}
                        <div className="grid gap-2">
                            <Input
                                id="guide-name"
                                label={
                                    isMember
                                        ? "Nombre completo"
                                        : data.profileType === "group"
                                          ? "Nombre del grupo"
                                          : "Nombre artístico"
                                }
                                labelPlacement="outside"
                                placeholder={
                                    isMember
                                        ? "Ej. Miguel Torres"
                                        : data.profileType === "group"
                                          ? "Ej. Grupo Aurora"
                                          : "Ej. Carlos Rivera"
                                }
                                variant="bordered"
                                radius="lg"
                                size="lg"
                                classNames={inputClasses}
                                startContent={<Icon icon={!isMember && data.profileType === "group" ? "mdi:account-group-outline" : "mdi:account-music-outline"} width={22} className="text-default-500" aria-hidden="true" />}
                                value={data.name}
                                onValueChange={(value) => patch({ name: value }, "name")}
                                autoComplete={isMember ? "name" : "nickname"}
                                enterKeyHint="next"
                                maxLength={60}
                                autoFocus
                                isInvalid={error?.field === "name"}
                                aria-describedby="err-name"
                            />
                            <FieldError id="err-name" error={error} field="name" />
                        </div>
                        {isMember ? (
                            <div className="grid gap-2.5 rounded-2xl border border-default-200/80 bg-content1 p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        {photoSrc ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={photoSrc} alt="Tu foto de perfil" className="h-12 w-12 rounded-full object-cover shrink-0 border border-default-200" />
                                        ) : (
                                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-default-100 text-default-500">
                                                <Icon icon="mdi:camera-outline" width={22} aria-hidden="true" />
                                            </span>
                                        )}
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-foreground">
                                                Foto de perfil <span className="font-normal text-default-500">(opcional)</span>
                                            </p>
                                            <p className="text-xs text-default-500">
                                                Ayuda a tu líder a reconocerte rápido en la lista de convocados.
                                            </p>
                                        </div>
                                    </div>
                                    <input
                                        ref={photoInput}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="hidden"
                                        onChange={(e) => {
                                            void handleFile("photo", e.target.files?.[0]);
                                            e.target.value = "";
                                        }}
                                    />
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="flat"
                                            color="primary"
                                            radius="full"
                                            className="font-semibold"
                                            isDisabled={uploading === "photo"}
                                            startContent={<Icon icon="material-symbols:camera-outline" width={16} aria-hidden="true" />}
                                            onPress={() => setCameraTarget("photo")}
                                        >
                                            Tomar foto
                                        </Button>
                                        <Button
                                            id="guide-photo-pick"
                                            type="button"
                                            size="sm"
                                            variant="bordered"
                                            radius="full"
                                            className="font-semibold"
                                            isLoading={uploading === "photo"}
                                            onPress={() => photoInput.current?.click()}
                                        >
                                            {photoSrc ? "Cambiar" : "Subir foto"}
                                        </Button>
                                    </div>
                                </div>
                                <FieldError id="err-photo" error={error} field="photo" />
                            </div>
                        ) : null}
                    </>
                );
            case "toca":
                return (
                    <>
                        {title(
                            isMember ? "¿Qué instrumentos tocas?" : "¿Qué tocas?",
                            isMember
                                ? "El líder verá tu especialidad al asignarte a una presentación."
                                : "Así te encuentran cuando buscan por género o instrumento.",
                        )}
                        {!isMember ? (
                            <div className="grid gap-3" role="group" aria-labelledby="lbl-genres">
                                <span id="lbl-genres" className="text-[15px] font-semibold">
                                    Géneros <span className="font-normal text-default-500">({data.genres.length} de {MAX_GENRES})</span>
                                </span>
                                <div id="guide-genres" className="flex flex-wrap gap-2.5">
                                    {genreOptions.map((genre) => (
                                        <ChoiceChip
                                            key={genre}
                                            label={genre}
                                            icon={getGenreIcon(genre)}
                                            selected={data.genres.includes(genre)}
                                            disabled={genresFull && !data.genres.includes(genre)}
                                            onToggle={() => toggle("genres", genre)}
                                        />
                                    ))}
                                </div>
                                {genresFull ? (
                                    <p role="status" className="flex items-start gap-2 text-sm text-default-500">
                                        <Icon icon="material-symbols:info-outline" width={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                                        Llegaste al máximo de {MAX_GENRES} géneros. Quita uno para elegir otro.
                                    </p>
                                ) : null}
                                <div className="flex gap-2">
                                    <Input
                                        aria-label="Agregar otro género"
                                        placeholder="Otro género"
                                        variant="bordered"
                                        radius="lg"
                                        startContent={<Icon icon={OTHER_GENRE_ICON} width={20} className="text-default-500" aria-hidden="true" />}
                                        value={otherGenre}
                                        onValueChange={setOtherGenre}
                                        isDisabled={genresFull}
                                        enterKeyHint="done"
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                                e.preventDefault();
                                                addOther("genres");
                                            }
                                        }}
                                    />
                                    <Button
                                        type="button"
                                        variant="bordered"
                                        radius="lg"
                                        className="h-12 shrink-0"
                                        isDisabled={!otherGenre.trim() || genresFull}
                                        startContent={<Icon icon="material-symbols:add" width={20} aria-hidden="true" />}
                                        onPress={() => addOther("genres")}
                                    >
                                        Agregar
                                    </Button>
                                </div>
                                <FieldError id="err-genres" error={error} field="genres" />
                            </div>
                        ) : null}
                        <div className="grid gap-3" role="group" aria-labelledby="lbl-instruments">
                            <span id="lbl-instruments" className="text-[15px] font-semibold">
                                Instrumentos
                            </span>
                            <div id="guide-instruments" className="flex flex-wrap gap-2.5">
                                {instrumentOptions.map((instrument) => (
                                    <ChoiceChip
                                        key={instrument}
                                        label={instrument}
                                        icon={getGuideInstrumentIcon(instrument)}
                                        selected={data.instruments.includes(instrument)}
                                        onToggle={() => toggle("instruments", instrument)}
                                    />
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Agregar otro instrumento"
                                    placeholder="Otro instrumento"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon={OTHER_INSTRUMENT_ICON} width={20} className="text-default-500" aria-hidden="true" />}
                                    value={otherInstrument}
                                    onValueChange={setOtherInstrument}
                                    enterKeyHint="done"
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            addOther("instruments");
                                        }
                                    }}
                                />
                                <Button
                                    type="button"
                                    variant="bordered"
                                    radius="lg"
                                    className="h-12 shrink-0"
                                    isDisabled={!otherInstrument.trim()}
                                    startContent={<Icon icon="material-symbols:add" width={20} aria-hidden="true" />}
                                    onPress={() => addOther("instruments")}
                                >
                                    Agregar
                                </Button>
                            </div>
                            <FieldError id="err-instruments" error={error} field="instruments" />
                        </div>
                        {!isMember && data.profileType === "group" ? (
                            <fieldset className="grid gap-3">
                                <legend className="text-[15px] font-semibold">
                                    ¿Cómo suena tu grupo? <span className="font-normal text-default-500">(opcional)</span>
                                </legend>
                                <div className="flex flex-wrap gap-2.5">{singleChips("format", FORMAT_OPTIONS)}</div>
                            </fieldset>
                        ) : null}
                    </>
                );
            case "eventos": {
                const customEventOptions: Option[] = (data.details.event_types ?? [])
                    .filter((v) => !EVENT_TYPE_OPTIONS.some((o) => o.value === v))
                    .map((v) => ({ value: v, label: v, icon: "mdi:star-outline" }));
                const eventsFull = (data.details.event_types?.length ?? 0) >= MAX_EVENT_TYPES;
                return (
                    <>
                        {title("¿Qué eventos animas?", "Elige los que más haces. Un cliente que busca una boda te encuentra más rápido.")}
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">
                                Tipos de evento <span className="font-normal text-default-500">(puedes elegir varios)</span>
                            </legend>
                            <div className="flex flex-wrap gap-2.5">{multiChips("event_types", [...EVENT_TYPE_OPTIONS, ...customEventOptions])}</div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Agregar otro tipo de evento"
                                    placeholder="Otro tipo de evento (ej. Graduaciones, Serenatas)"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon="mdi:plus-circle-outline" width={20} className="text-default-500" aria-hidden="true" />}
                                    value={otherEventType}
                                    onValueChange={setOtherEventType}
                                    isDisabled={eventsFull}
                                    maxLength={MAX_CUSTOM_TAG_LENGTH}
                                    enterKeyHint="done"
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
                                    startContent={<Icon icon="material-symbols:add" width={20} aria-hidden="true" />}
                                    onPress={() => addCustomMulti("event_types", otherEventType, MAX_EVENT_TYPES, () => setOtherEventType(""))}
                                >
                                    Agregar
                                </Button>
                            </div>
                        </fieldset>
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">¿Con cuántos invitados sueles trabajar?</legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("audience", AUDIENCE_OPTIONS)}</div>
                        </fieldset>
                    </>
                );
            }
            case "show": {
                const customDurationOption: Option[] =
                    data.details.duration && !DURATION_OPTIONS.some((o) => o.value === data.details.duration)
                        ? [{ value: data.details.duration, label: data.details.duration, icon: "mdi:clock-outline" }]
                        : [];
                const customIncludeOptions: Option[] = (data.details.includes ?? [])
                    .filter((v) => !INCLUDE_OPTIONS.some((o) => o.value === v))
                    .map((v) => ({ value: v, label: v, icon: "mdi:check-circle-outline" }));
                const customSetupOption: Option[] =
                    data.details.setup && !SETUP_OPTIONS.some((o) => o.value === data.details.setup)
                        ? [{ value: data.details.setup, label: data.details.setup, icon: "mdi:timer-outline" }]
                        : [];
                const includesFull = (data.details.includes?.length ?? 0) >= MAX_INCLUDES;
                return (
                    <>
                        {title("Cuéntanos de tu show", "Lo que dejes claro aquí es lo que el cliente ya no te tendrá que preguntar.")}
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">Duración habitual de tu show</legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("duration", [...DURATION_OPTIONS, ...customDurationOption])}</div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Otra duración del show"
                                    placeholder="Otra duración (ej. 90 minutos, 2 sets de 45 min)"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon="mdi:clock-edit-outline" width={20} className="text-default-500" aria-hidden="true" />}
                                    value={otherDuration}
                                    onValueChange={setOtherDuration}
                                    maxLength={MAX_CUSTOM_TAG_LENGTH}
                                    enterKeyHint="done"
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
                                    startContent={<Icon icon="material-symbols:check" width={20} aria-hidden="true" />}
                                    onPress={() => applyCustomSingle("duration", otherDuration, () => setOtherDuration(""))}
                                >
                                    Usar
                                </Button>
                            </div>
                        </fieldset>
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">
                                ¿Qué incluye tu tarifa? <span className="font-normal text-default-500">(puedes elegir varios)</span>
                            </legend>
                            <p className="-mt-1 text-sm text-default-500">El cliente lo ve antes de contratar y te hace menos preguntas.</p>
                            <div className="flex flex-wrap gap-2.5">{multiChips("includes", [...INCLUDE_OPTIONS, ...customIncludeOptions])}</div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Agregar otro elemento que incluye tu tarifa"
                                    placeholder="Otro (ej. Saxofonista extra, Micrófono inalámbrico)"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon="mdi:plus-circle-outline" width={20} className="text-default-500" aria-hidden="true" />}
                                    value={otherInclude}
                                    onValueChange={setOtherInclude}
                                    isDisabled={includesFull}
                                    maxLength={MAX_CUSTOM_TAG_LENGTH}
                                    enterKeyHint="done"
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
                                    startContent={<Icon icon="material-symbols:add" width={20} aria-hidden="true" />}
                                    onPress={() => addCustomMulti("includes", otherInclude, MAX_INCLUDES, () => setOtherInclude(""))}
                                >
                                    Agregar
                                </Button>
                            </div>
                        </fieldset>
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">Tiempo que necesitas para montar</legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("setup", [...SETUP_OPTIONS, ...customSetupOption])}</div>
                            <div className="flex gap-2">
                                <Input
                                    aria-label="Otro tiempo de montaje"
                                    placeholder="Otro tiempo (ej. 15 minutos, 45 minutos)"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon="mdi:timer-edit-outline" width={20} className="text-default-500" aria-hidden="true" />}
                                    value={otherSetup}
                                    onValueChange={setOtherSetup}
                                    maxLength={MAX_CUSTOM_TAG_LENGTH}
                                    enterKeyHint="done"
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
                                    startContent={<Icon icon="material-symbols:check" width={20} aria-hidden="true" />}
                                    onPress={() => applyCustomSingle("setup", otherSetup, () => setOtherSetup(""))}
                                >
                                    Usar
                                </Button>
                            </div>
                        </fieldset>
                        {data.profileType === "group" ? (
                            <fieldset className="grid gap-3">
                                <legend className="text-[15px] font-semibold">¿Pueden tocar con menos integrantes?</legend>
                                <div className="flex flex-wrap gap-2.5">{singleChips("reduced", YES_NO_OPTIONS)}</div>
                            </fieldset>
                        ) : null}
                    </>
                );
            }
            case "reservas": {
                const selectedCities: Option[] = (data.details.other_cities ?? []).map((city) => ({
                    value: city,
                    label: city,
                    icon: getCityIcon(city),
                }));
                const citiesFull = (data.details.other_cities?.length ?? 0) >= MAX_OTHER_CITIES;
                return (
                    <>
                        {title("Cómo recibes reservas", "Para que solo te lleguen solicitudes que puedes atender.")}
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">
                                Otras ciudades donde te presentas <span className="font-normal text-default-500">(puedes elegir varias)</span>
                            </legend>
                            {selectedCities.length > 0 ? (
                                <div className="flex flex-wrap gap-2.5">{multiChips("other_cities", selectedCities)}</div>
                            ) : null}
                            <div className="flex gap-2">
                                <CityAutocompleteInput
                                    value={otherCity}
                                    onChange={setOtherCity}
                                    onSelect={(city) => addOtherCity(city)}
                                    exclude={[data.city, ...(data.details.other_cities ?? [])].filter(Boolean)}
                                    ariaLabel="Agregar otra ciudad"
                                    placeholder="Busca o escribe una ciudad (ej. Arequipa, Bogotá, Madrid...)"
                                    disabled={citiesFull}
                                    className="flex-1"
                                    inputClassName="h-12 text-sm"
                                />
                                <Button
                                    type="button"
                                    variant="bordered"
                                    radius="lg"
                                    className="h-12 shrink-0"
                                    isDisabled={otherCity.trim().length < 2 || citiesFull}
                                    startContent={<Icon icon="material-symbols:add" width={20} aria-hidden="true" />}
                                    onPress={() => addOtherCity()}
                                >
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
                                        Opcional: definir radios de cobertura en el mapa
                                    </Button>
                                ) : (
                                    <CoverageRadiusMap
                                        compact
                                        centerLat={coverageCenterLat}
                                        centerLng={coverageCenterLng}
                                        rings={coverageRings}
                                        defaultCityQuery={data.city}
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
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">¿Cobras viáticos fuera de tu ciudad?</legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("travel_fee", TRAVEL_FEE_OPTIONS)}</div>
                        </fieldset>
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">Antelación mínima para reservar</legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("notice", NOTICE_OPTIONS)}</div>
                        </fieldset>
                    </>
                );
            }
            case "donde":
                return (
                    <>
                        {title("¿Dónde trabajas y cuánto cobras?", "Con tu ciudad y tu tarifa apareces en las búsquedas.")}
                        <div className="grid gap-2.5" role="group" aria-labelledby="lbl-city">
                            <label htmlFor="guide-city" id="lbl-city" className="text-[15px] font-semibold">
                                Ciudad
                            </label>
                            <CityAutocompleteInput
                                id="guide-city"
                                ariaLabel="Ciudad"
                                value={data.city}
                                onChange={(value) => {
                                    setFieldFocus("location");
                                    patch({ city: value }, "city");
                                }}
                                onSelect={(city) => {
                                    setFieldFocus("location");
                                    patch({ city }, "city");
                                }}
                                placeholder="Busca o escribe tu ciudad (ej. Lima, Cusco, Bogotá, Madrid...)"
                                inputClassName="min-h-14 text-[17px]"
                            />
                            <p className="text-xs text-default-500">
                                Puedes elegir una ciudad sugerida o escribir cualquier ciudad del mundo.
                            </p>
                            <FieldError id="err-city" error={error} field="city" />
                        </div>
                        <div className="grid gap-2">
                            <Input
                                id="guide-price"
                                label="Tarifa por evento"
                                labelPlacement="outside"
                                placeholder="Ej. 300"
                                variant="bordered"
                                radius="lg"
                                size="lg"
                                classNames={inputClasses}
                                startContent={<span className="font-semibold text-default-500">S/</span>}
                                inputMode="numeric"
                                enterKeyHint="done"
                                maxLength={6}
                                value={data.price}
                                onValueChange={(value) => patch({ price: value.replace(/[^0-9]/g, "") }, "price")}
                                onFocus={() => setFieldFocus("price")}
                                onBlur={() => setFieldFocus(null)}
                                isInvalid={error?.field === "price"}
                                aria-describedby="err-price"
                            />
                            <FieldError id="err-price" error={error} field="price" />
                            <Note>Tú recibes esta tarifa completa. La comisión de Chivapp la paga quien te contrata.</Note>
                        </div>
                        {showHour ? (
                            <Input
                                id="guide-price-hour"
                                label="Tarifa por hora (opcional)"
                                labelPlacement="outside"
                                placeholder="Ej. 120"
                                variant="bordered"
                                radius="lg"
                                size="lg"
                                classNames={inputClasses}
                                startContent={<span className="font-semibold text-default-500">S/</span>}
                                inputMode="numeric"
                                maxLength={6}
                                value={data.priceHour}
                                onValueChange={(value) => patch({ priceHour: value.replace(/[^0-9]/g, "") })}
                            />
                        ) : (
                            <div>
                                <Button
                                    type="button"
                                    variant="light"
                                    radius="lg"
                                    className="min-h-11 px-2 text-primary-text"
                                    startContent={<Icon icon="material-symbols:add-circle-outline" width={20} aria-hidden="true" />}
                                    onPress={() => setShowHour(true)}
                                >
                                    Agregar también una tarifa por hora
                                </Button>
                            </div>
                        )}
                    </>
                );
            case "foto":
                return (
                    <>
                        {title("Ponle cara a tu perfil", "Una foto clara genera confianza desde el primer vistazo.")}
                        <div className="grid justify-items-center gap-5">
                            <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full border border-default-200 bg-default-100 text-default-400">
                                {photoSrc ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={photoSrc} alt="Tu foto de perfil" className="h-full w-full object-cover" />
                                ) : (
                                    <Icon icon="material-symbols:camera-outline" width={40} aria-hidden="true" />
                                )}
                            </div>
                            <div className="flex flex-wrap justify-center gap-2.5">
                                <Button
                                    type="button"
                                    color="primary"
                                    variant="flat"
                                    radius="lg"
                                    size="lg"
                                    isDisabled={uploading === "photo"}
                                    startContent={<Icon icon="material-symbols:camera-outline" width={20} aria-hidden="true" />}
                                    onPress={() => setCameraTarget("photo")}
                                >
                                    Tomar foto
                                </Button>
                                <Button
                                    id="guide-photo-pick"
                                    type="button"
                                    variant="bordered"
                                    radius="lg"
                                    size="lg"
                                    isLoading={uploading === "photo"}
                                    startContent={<Icon icon="material-symbols:upload-file-outline" width={20} aria-hidden="true" />}
                                    onPress={() => photoInput.current?.click()}
                                >
                                    {photoSrc ? "Cambiar foto" : "Subir foto"}
                                </Button>
                            </div>
                            <input
                                ref={photoInput}
                                type="file"
                                accept="image/*"
                                hidden
                                aria-label="Subir foto de perfil"
                                onChange={(e) => {
                                    void handleFile("photo", e.target.files?.[0]);
                                    e.target.value = "";
                                }}
                            />
                            <FieldError id="err-photo" error={error} field="photo" />
                        </div>
                    </>
                );
            case "bio": {
                const bioLength = data.bio.trim().length;
                return (
                    <>
                        {title("Cuéntanos de ti", "Tres frases bastan: quién eres, qué tocas y qué eventos animas.")}
                        <fieldset className="grid gap-3">
                            <legend className="text-[15px] font-semibold">
                                Años de experiencia <span className="font-normal text-default-500">(opcional)</span>
                            </legend>
                            <div className="flex flex-wrap gap-2.5">{singleChips("experience", EXPERIENCE_OPTIONS)}</div>
                        </fieldset>
                        <div className="grid gap-3">
                            <div>
                                <Button
                                    type="button"
                                    variant="bordered"
                                    radius="lg"
                                    startContent={<Icon icon="material-symbols:auto-awesome-outline" width={20} aria-hidden="true" />}
                                    onPress={() => patch({ bio: buildBioDraft(data) }, "bio")}
                                >
                                    Usar un borrador con mis datos
                                </Button>
                            </div>
                            <Textarea
                                id="guide-bio"
                                label="Tu biografía"
                                labelPlacement="outside"
                                placeholder="Cuéntales quién eres y qué te gusta de animar un evento."
                                variant="bordered"
                                radius="lg"
                                minRows={5}
                                maxLength={400}
                                classNames={{ input: "text-[17px]" }}
                                value={data.bio}
                                onValueChange={(value) => patch({ bio: value }, "bio")}
                                isInvalid={error?.field === "bio"}
                                aria-describedby="err-bio"
                            />
                            <p className={`flex items-center gap-1.5 text-sm tabular-nums ${bioLength >= BIO_MIN_LENGTH ? "text-success-text" : "text-default-500"}`}>
                                <Icon icon={bioLength >= BIO_MIN_LENGTH ? "material-symbols:check" : "material-symbols:edit-outline"} width={16} aria-hidden="true" />
                                {bioLength >= BIO_MIN_LENGTH ? "Suficiente" : `${bioLength} de ${BIO_MIN_LENGTH} caracteres como mínimo`}
                            </p>
                            <FieldError id="err-bio" error={error} field="bio" />
                        </div>
                    </>
                );
            }
            case "dni":
                return (
                    <>
                        {title("Consigue la etiqueta «Verificado»", "Sube una foto de tu DNI, carné de extranjería o pasaporte. Tu perfil funciona igual mientras lo revisamos.")}
                        <div className="grid gap-2">
                            <Input
                                id="guide-fullname"
                                label="Nombre completo"
                                labelPlacement="outside"
                                placeholder="Como aparece en tu documento"
                                variant="bordered"
                                radius="lg"
                                size="lg"
                                classNames={inputClasses}
                                startContent={<Icon icon="material-symbols:person-outline" width={22} className="text-default-500" aria-hidden="true" />}
                                value={data.fullname}
                                onValueChange={(value) => patch({ fullname: value }, "fullname")}
                                autoComplete="name"
                                enterKeyHint="done"
                                isInvalid={error?.field === "fullname"}
                                aria-describedby="err-fullname"
                            />
                            <FieldError id="err-fullname" error={error} field="fullname" />
                        </div>
                        <div className="grid gap-3">
                            <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 p-4 text-center text-sm text-primary-text">
                                {dniPreview ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={dniPreview} alt="Foto de tu documento" className="max-h-64 w-full object-contain" />
                                ) : data.dniUrl ? (
                                    <span className="inline-flex items-center gap-2 font-semibold">
                                        <Icon icon="material-symbols:check-circle-outline" width={18} aria-hidden="true" /> Documento recibido
                                    </span>
                                ) : (
                                    <span>Coloca el documento dentro del cuadro, sin reflejos</span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2.5">
                                <Button
                                    type="button"
                                    color="primary"
                                    variant="flat"
                                    radius="lg"
                                    size="lg"
                                    isDisabled={uploading === "dni"}
                                    startContent={<Icon icon="material-symbols:camera-outline" width={20} aria-hidden="true" />}
                                    onPress={() => setCameraTarget("dni")}
                                >
                                    Tomar foto
                                </Button>
                                <Button
                                    id="guide-dni-pick"
                                    type="button"
                                    variant="bordered"
                                    radius="lg"
                                    size="lg"
                                    isLoading={uploading === "dni"}
                                    startContent={<Icon icon="material-symbols:upload-file-outline" width={20} aria-hidden="true" />}
                                    onPress={() => dniInput.current?.click()}
                                >
                                    {data.dniUrl ? "Cambiar foto del documento" : "Subir foto"}
                                </Button>
                            </div>
                            <input
                                ref={dniInput}
                                type="file"
                                accept="image/*"
                                hidden
                                aria-label="Subir foto del documento"
                                onChange={(e) => {
                                    void handleFile("dni", e.target.files?.[0]);
                                    e.target.value = "";
                                }}
                            />
                            <FieldError id="err-dni" error={error} field="dni" />
                            <Note>Solo la ve el equipo de Chivapp para validar tu identidad. Nunca aparece en tu perfil.</Note>
                        </div>
                    </>
                );
            case "firma":
                return (
                    <>
                        {title("Contrato electrónico listo", "Tus contratos se firman automáticamente mediante aceptación electrónica (clickwrap) con fecha, IP y hash SHA-256, sin necesidad de dibujar una firma.")}
                        <div id="guide-signature" className="rounded-2xl border border-success/30 bg-success/5 p-4 flex items-start gap-3">
                            <Icon icon="material-symbols:verified-user-outline" width={22} className="text-success-text shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="space-y-1 text-sm">
                                <p className="font-semibold text-foreground">Aceptación electrónica activa (estándar internacional)</p>
                                <p className="text-xs text-default-600 leading-relaxed">
                                    Al enviar una cotización o recibir una reserva, el contrato digital queda respaldado con tu identidad verificada, sello de tiempo UTC y huella criptográfica SHA-256.
                                </p>
                            </div>
                        </div>
                        <details className="text-sm text-default-500">
                            <summary className={`${FOCUS_RING} min-h-11 cursor-pointer text-primary-text underline underline-offset-4`}>Ver un resumen del contrato</summary>
                            <div className="grid max-w-[46ch] gap-2 pb-2">
                                <p>1. Objeto: el músico presta servicios musicales en la fecha, hora y lugar acordados.</p>
                                <p>2. Tarifa: la acordada con el cliente; el pago queda resguardado hasta el evento.</p>
                                <p>3. Cancelación: reembolso según la anticipación de la cancelación.</p>
                                <p>Podrás personalizarlo después desde tu perfil.</p>
                            </div>
                        </details>
                    </>
                );
            case "revision": {
                const SIN_COMPLETAR = "Sin completar";
                const events = eventLabels(data.details).join(", ");
                const showText = showRows(data.details, data.profileType ?? "solo")
                    .filter((row) => ["duration", "includes", "setup", "format", "reduced"].includes(row.key))
                    .map((row) => (row.key === "includes" ? `incluye ${row.value.toLowerCase()}` : row.value))
                    .join(" · ");
                const bookingText = showRows(data.details, data.profileType ?? "solo")
                    .filter((row) => ["notice", "cities", "travel"].includes(row.key))
                    .map((row) => row.value)
                    .join(" · ");
                const allRows: { label: string; value: React.ReactNode; go: GuideStepId; optional?: boolean }[] = isMember
                    ? [
                          { label: "Cómo trabajas", value: "Integrante de agrupación", go: "tipo" },
                          {
                              label: "Nombre",
                              value: (
                                  <span className="inline-flex items-center gap-2.5">
                                      {photoSrc ? (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img src={photoSrc} alt="Tu foto" className="h-8 w-8 rounded-full object-cover shrink-0" />
                                      ) : null}
                                      <span>{data.name.trim() || "—"}</span>
                                  </span>
                              ),
                              go: "nombre",
                          },
                          { label: "Instrumentos", value: data.instruments.join(", ") || "—", go: "toca" },
                      ]
                    : [
                          {
                              label: "Cómo trabajas",
                              value: data.profileType ? profileBadge(data.profileType, data.groupSize) : "—",
                              go: "tipo",
                          },
                          { label: "Nombre", value: data.name.trim() || "—", go: "nombre" },
                          { label: "Toca", value: `${data.genres.join(", ")} · ${data.instruments.join(", ")}`, go: "toca" },
                          { label: "Eventos", value: events || SIN_COMPLETAR, go: "eventos", optional: true },
                          { label: "Ciudad", value: `${data.city || "—"} · ${data.price ? formatRate(data.price) : "—"} por evento`, go: "donde" },
                          { label: "Tu show", value: showText || SIN_COMPLETAR, go: "show", optional: true },
                          { label: "Reservas", value: bookingText || SIN_COMPLETAR, go: "reservas", optional: true },
                          {
                              label: "Foto",
                              value: photoSrc ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={photoSrc} alt="Tu foto" className="h-10 w-10 rounded-full object-cover" />
                              ) : (
                                  "—"
                              ),
                              go: "foto",
                          },
                          { label: "Biografía", value: data.bio.trim() || "—", go: "bio" },
                          { label: "Documento", value: data.dniUrl ? <span className="font-semibold text-success-text">Recibido ✓</span> : "—", go: "dni" },
                          { label: "Firma", value: data.signatureDataUrl || data.signatureUrl ? <span className="font-semibold text-success-text">Lista ✓</span> : "—", go: "firma" },
                      ];
                // En un perfil adicional el documento y la firma ya están dados: no hay nada que cambiar aquí.
                const rows = isAdditional ? allRows.filter((row) => row.go !== "dni" && row.go !== "firma") : allRows;
                const skipped = rows.filter((row) => row.optional && row.value === SIN_COMPLETAR).length;
                const renderRow = (row: (typeof rows)[number]) => {
                    const empty = row.value === SIN_COMPLETAR;
                    return (
                        <div key={row.label} className="flex min-w-0 items-start justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1">
                                <span className="block text-[11px] font-medium uppercase tracking-wide text-default-500">
                                    {row.label}
                                </span>
                                <div className={`mt-0.5 line-clamp-2 text-sm font-medium ${empty ? "text-default-400 font-normal" : "text-foreground"}`}>
                                    {row.value}
                                </div>
                            </div>
                            <button
                                type="button"
                                data-guide-change
                                aria-label={`${empty ? "Completar" : "Cambiar"} ${row.label.toLowerCase()}`}
                                className={`${FOCUS_RING} inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-primary-text transition-colors hover:bg-primary/10`}
                                onClick={() => {
                                    setReturnTo("revision");
                                    goTo(row.go);
                                }}
                            >
                                <Icon icon={empty ? "material-symbols:add" : "material-symbols:edit-outline"} width={15} aria-hidden="true" />
                                {empty ? "Completar" : "Cambiar"}
                            </button>
                        </div>
                    );
                };

                const rowByGo = (go: GuideStepId) => rows.find((r) => r.go === go);
                const reviewSections = isMember
                    ? [
                          {
                              id: "member",
                              title: "Tu perfil de integrante",
                              icon: "mdi:account-check-outline",
                              items: rows,
                          },
                      ]
                    : [
                          {
                              id: "identidad",
                              title: "Identidad y foto",
                              icon: "mdi:account-circle-outline",
                              items: (["tipo", "nombre", "foto", "bio"] as GuideStepId[])
                                  .map(rowByGo)
                                  .filter((r): r is (typeof rows)[number] => Boolean(r)),
                          },
                          {
                              id: "musica",
                              title: "Tu música y eventos",
                              icon: "mdi:music-note-outline",
                              items: (["toca", "eventos"] as GuideStepId[])
                                  .map(rowByGo)
                                  .filter((r): r is (typeof rows)[number] => Boolean(r)),
                          },
                          {
                              id: "show",
                              title: "Ubicación, tarifa y show",
                              icon: "mdi:map-marker-radius-outline",
                              items: (["donde", "show", "reservas"] as GuideStepId[])
                                  .map(rowByGo)
                                  .filter((r): r is (typeof rows)[number] => Boolean(r)),
                          },
                          ...(!isAdditional
                              ? [
                                    {
                                        id: "verificacion",
                                        title: "Verificación y firma",
                                        icon: "mdi:shield-check-outline",
                                        items: (["dni", "firma"] as GuideStepId[])
                                            .map(rowByGo)
                                            .filter((r): r is (typeof rows)[number] => Boolean(r)),
                                    },
                                ]
                              : []),
                      ];

                return (
                    <>
                        {title(
                            isMember ? "Revisa y finaliza" : "Revisa y publica",
                            isMember
                                ? "Tu perfil de integrante queda activo al instante, sin esperar revisión."
                                : "Confirma tus datos. Al publicar, los clientes ya pueden encontrarte y reservarte.",
                        )}
                        {skipped > 0 ? (
                            <p className="flex items-start gap-2 rounded-xl bg-primary/10 p-3 text-sm text-primary-text">
                                <Icon icon="mdi:lightbulb-on-outline" width={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                                <span>
                                    Omitiste {skipped} {skipped === 1 ? "paso opcional" : "pasos opcionales"}. Puedes publicar así y completarlo luego desde «Mi perfil», pero los clientes te verán con menos detalle.
                                </span>
                            </p>
                        ) : null}
                        <div className={isMember ? "grid gap-4" : "grid grid-cols-1 gap-4 md:grid-cols-2"}>
                            {reviewSections.map((section) => {
                                const missingOptional = section.items.filter((r) => r.optional && r.value === SIN_COMPLETAR).length;
                                return (
                                    <section
                                        key={section.id}
                                        className="flex flex-col rounded-2xl border border-default-200 bg-content1 p-4"
                                    >
                                        <div className="mb-3 flex items-center justify-between gap-2 border-b border-default-200/80 pb-2.5">
                                            <div className="flex min-w-0 items-center gap-2">
                                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-text">
                                                    <Icon icon={section.icon} width={16} aria-hidden="true" />
                                                </span>
                                                <h2 className="truncate text-sm font-semibold text-foreground">{section.title}</h2>
                                            </div>
                                            {missingOptional > 0 ? (
                                                <span className="shrink-0 rounded-full bg-default-100 px-2 py-0.5 text-[11px] font-medium text-default-600">
                                                    {missingOptional} {missingOptional === 1 ? "opcional" : "opcionales"}
                                                </span>
                                            ) : (
                                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success-text">
                                                    <Icon icon="material-symbols:check" width={13} aria-hidden="true" />
                                                    Completo
                                                </span>
                                            )}
                                        </div>
                                        <div className="divide-y divide-default-200/60">
                                            {section.items.map(renderRow)}
                                        </div>
                                    </section>
                                );
                            })}
                        </div>
                        <FieldError id="err-review" error={error} field="review" />
                    </>
                );
            }
            case "enviado":
                if (isMember) {
                    return (
                        <div className="grid justify-items-center gap-6 text-center">
                            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-success/15 text-success-text">
                                <Icon icon="material-symbols:check" width={40} aria-hidden="true" />
                            </span>
                            {title(
                                "¡Tu perfil de integrante está listo!",
                                "Ya puedes recibir convocatorias de tu agrupación y revisar tus eventos.",
                            )}
                            <div className="w-full text-left flex flex-col gap-4 pt-2">
                                <div className="space-y-1">
                                    <h2 className="text-base font-bold text-foreground">
                                        Activa tus integraciones (opcional)
                                    </h2>
                                    <p className="text-sm text-default-500">
                                        Conecta tu calendario para ver tus presentaciones automáticamente y vincula tu cuenta para entrar más rápido.
                                    </p>
                                </div>
                                <CalendarConnectionCard />
                                <Suspense fallback={null}>
                                    <ConnectedAccountsCard />
                                </Suspense>
                            </div>
                        </div>
                    );
                }
                return (
                    <div className="grid justify-items-center gap-5 text-center">
                        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-success/15 text-success-text">
                            <Icon icon="material-symbols:check" width={40} aria-hidden="true" />
                        </span>
                        {improving
                            ? title("Tu perfil quedó actualizado", "Los clientes ya ven los cambios. Lo demás lo completas cuando quieras en «Mi perfil».")
                            : title("¡Tu perfil está publicado!", "Los clientes ya pueden encontrarte. Mientras más completo esté, más fácil es que te elijan.")}
                        <ol className="grid w-full max-w-sm gap-3 text-left text-sm">
                            {data.dniUrl && !isAdditional ? (
                                <li className="flex items-start gap-3">
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
                                        <Icon icon="mdi:shield-search" width={20} aria-hidden="true" />
                                    </span>
                                    <span>
                                        <span className="block font-semibold">Tu documento</span>
                                        <span className="text-default-500">Lo revisa nuestro equipo. Al aprobarlo, tu perfil muestra la etiqueta «Verificado».</span>
                                    </span>
                                </li>
                            ) : null}
                            {[
                                ["mdi:party-popper", "Tu show", "Eventos que animas, qué incluye, duración y dónde te presentas.", "show"],
                                ["mdi:image-multiple-outline", "Fotos y videos", "Un video ayuda a que el cliente se decida.", "media"],
                                ["mdi:playlist-music-outline", "Repertorio", "Las canciones que ofreces.", "repertoire"],
                                ["mdi:calendar-clock-outline", "Disponibilidad", "Los días y horas en que tocas.", "availability"],
                            ].map(([icon, heading, text, section]) => (
                                <li key={heading} className="flex items-start gap-3">
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
                                        <Icon icon={icon} width={20} aria-hidden="true" />
                                    </span>
                                    <span>
                                        <Link href={`/musician/profile?section=${section}`} className={`${FOCUS_RING} rounded font-semibold text-primary-text underline-offset-4 hover:underline`}>
                                            {heading}
                                        </Link>
                                        <span className="block text-default-500">{text}</span>
                                    </span>
                                </li>
                            ))}
                        </ol>
                        <div className="w-full text-left flex flex-col gap-4 pt-2">
                            <div className="space-y-1">
                                <h2 className="text-base font-bold text-foreground">
                                    Activa tus integraciones (opcional)
                                </h2>
                                <p className="text-sm text-default-500">
                                    Conecta Google Calendar para sincronizar tus eventos y vincula tu cuenta para entrar más rápido.
                                </p>
                            </div>
                            <CalendarConnectionCard />
                            <Suspense fallback={null}>
                                <ConnectedAccountsCard />
                            </Suspense>
                        </div>
                    </div>
                );
            default:
                return null;
        }
    }

    return (
        <div className="min-h-[100dvh] bg-background text-foreground">
            <header className="flex w-full items-center justify-between gap-3 px-3 sm:px-6 py-4">
                <AppLogo height={38} priority color="dynamic" />
                {step !== "enviado" ? (
                    <div className="flex items-center gap-2">
                        {isAdditional ? (
                            <>
                                <Button
                                    type="button"
                                    variant="flat"
                                    radius="lg"
                                    size="sm"
                                    className="min-h-10 font-medium"
                                    startContent={<Icon icon="material-symbols:arrow-back" width={18} aria-hidden="true" />}
                                    isDisabled={busy || cancelling}
                                    onPress={leaveAdditionalProfile}
                                >
                                    Volver a mi perfil
                                </Button>
                                <Button
                                    type="button"
                                    color="danger"
                                    variant="light"
                                    radius="lg"
                                    size="sm"
                                    className="min-h-10 font-medium"
                                    isLoading={cancelling}
                                    isDisabled={busy}
                                    onPress={() => void cancelAdditionalProfile()}
                                >
                                    Cancelar creación
                                </Button>
                            </>
                        ) : (
                            <Button
                                type="button"
                                variant="light"
                                radius="lg"
                                size="sm"
                                className="min-h-10 text-xs sm:text-sm font-medium text-default-600"
                                isDisabled={busy}
                                onPress={() => router.push("/musician/bookings")}
                            >
                                Guardar y salir
                            </Button>
                        )}
                    </div>
                ) : null}
            </header>

            <p className="sr-only" role="status" aria-live="polite">
                {announce}
            </p>

            <div
                className={
                    isMember
                        ? "mx-auto w-full max-w-2xl px-3 sm:px-6 pb-8"
                        : "grid w-full gap-10 px-3 sm:px-6 pb-8 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem] lg:gap-14"
                }
            >
                <form onSubmit={handleSubmit} noValidate aria-label="Crear tu perfil" className="flex min-h-[calc(100dvh-6rem)] flex-col">
                    <div className="grid gap-1.5 pb-3">
                        <div className="flex min-h-11 items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                                {inFlow ? (
                                    <button type="button" aria-label="Volver al paso anterior" onClick={goBack} className={`${FOCUS_RING} -ml-2.5 flex h-11 w-11 items-center justify-center rounded-full hover:bg-default-100`}>
                                        <Icon icon="material-symbols:chevron-left" width={24} aria-hidden="true" />
                                    </button>
                                ) : null}
                                <span className="inline-flex items-center gap-1.5 text-sm text-default-600" aria-live="polite">
                                    {inFlow && chapter ? <Icon icon={chapter.icon} width={18} className="text-primary-text" aria-hidden="true" /> : null}
                                    {inFlow
                                        ? `${isMember && chapter?.id === "verificacion" ? "Confirmación" : chapter?.title} · ${chapterPosition} de ${chapterSteps.length}`
                                        : step === "enviado"
                                          ? "Listo"
                                          : "Tu perfil en Chivapp"}
                                </span>
                            </div>
                            <div className="flex items-center gap-1">
                                <span role="status" className={`text-[13px] text-success-text transition-opacity motion-reduce:transition-none ${showSaved ? "opacity-100" : "opacity-0"}`}>
                                    {showSaved ? "Guardado ✓" : ""}
                                </span>
                                {isAdditional && step !== "enviado" ? (
                                    <Button type="button" variant="light" radius="lg" size="sm" className="min-h-11 px-2 text-default-600" onPress={leaveAdditionalProfile}>
                                        Salir
                                    </Button>
                                ) : null}
                                {inFlow ? <span className="text-[12px] sm:text-[13px] text-default-500">≈ {minutesLeft(step, flow)} min</span> : null}
                                {inFlow && !isDesktop && !isMember ? (
                                    <Button type="button" variant="light" radius="lg" size="sm" className="min-h-11 px-2 text-primary-text" startContent={<Icon icon="material-symbols:visibility-outline" width={18} aria-hidden="true" />} onPress={() => setPreviewOpen(true)}>
                                        Ver cómo te ven
                                    </Button>
                                ) : null}
                            </div>
                        </div>
                        <ChapterBar step={step} flow={flow} isMember={isMember} />
                    </div>

                    {chapterNote ? (
                        <p role="status" className="flex items-center gap-2 rounded-xl bg-success/10 px-3 py-2 text-sm font-medium text-success-text motion-safe:animate-appearance-in">
                            <Icon icon="material-symbols:check-circle-outline" width={18} aria-hidden="true" />
                            {chapterNote}
                        </p>
                    ) : null}

                    <div key={step} className="grid flex-1 content-start gap-6 py-4 motion-safe:animate-appearance-in">
                        {renderStep()}
                        {formError ? (
                            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger-text">
                                <Icon icon="material-symbols:error-outline" width={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                                <span>{formError}</span>
                            </p>
                        ) : null}
                    </div>

                    <div className="sticky bottom-0 -mx-4 grid gap-1 border-t border-default-200 bg-background px-4 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] pt-3 lg:static lg:mx-0 lg:border-0 lg:px-0">
                        <Button
                            type="submit"
                            color="primary"
                            size="lg"
                            radius="lg"
                            fullWidth
                            className="h-14 text-[17px] font-semibold"
                            isLoading={busy || uploading !== null}
                            endContent={busy || uploading ? null : <Icon icon={ctaIcon} width={22} aria-hidden="true" />}
                        >
                            {uploading ? "Subiendo…" : busy && step === "revision" ? (isMember ? "Guardando…" : "Publicando…") : ctaLabel}
                        </Button>
                        {isMember && step === "enviado" ? (
                            <Button
                                type="button"
                                variant="light"
                                radius="lg"
                                fullWidth
                                className="min-h-11 font-medium text-default-600"
                                onPress={() => router.replace("/musician/profile")}
                            >
                                Ver mi perfil
                            </Button>
                        ) : null}
                        {isOptional && !returnTo ? (
                            <Button type="button" variant="light" radius="lg" fullWidth className="min-h-11" isDisabled={busy || cancelling} onPress={advance}>
                                Omitir por ahora
                            </Button>
                        ) : null}
                        {isAdditional && step === "welcome" ? (
                            <Button
                                type="button"
                                variant="light"
                                color="danger"
                                radius="lg"
                                fullWidth
                                className="min-h-11"
                                isLoading={cancelling}
                                isDisabled={busy}
                                onPress={() => void cancelAdditionalProfile()}
                            >
                                Cancelar y volver a mi perfil
                            </Button>
                        ) : null}
                    </div>
                </form>

                {isDesktop && !isMember ? (
                    <aside aria-label="Vista previa de tu perfil" className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:pb-2">
                        <ProfilePreview draft={previewDraft} focus={previewFocus} />
                    </aside>
                ) : null}
            </div>

            {!isDesktop && !isMember ? (
                <Modal isOpen={previewOpen} onOpenChange={setPreviewOpen} placement="bottom" size="lg" scrollBehavior="inside">
                    <ModalContent>
                        <ModalHeader className="text-base">Vista previa de tu perfil</ModalHeader>
                        <ModalBody className="pb-6">
                            <ProfilePreview draft={previewDraft} focus={previewFocus} scale={0.7} />
                        </ModalBody>
                    </ModalContent>
                </Modal>
            ) : null}

            {confirmDialog}

            <CameraCaptureModal
                open={cameraTarget !== null}
                onClose={() => setCameraTarget(null)}
                defaultFacingMode={cameraTarget === "dni" ? "environment" : "user"}
                title={cameraTarget === "dni" ? "Foto de tu documento" : "Foto de perfil"}
                subtitle={
                    cameraTarget === "dni"
                        ? "Coloca tu documento dentro del cuadro, con buena luz y sin reflejos."
                        : "Una foto clara genera confianza desde el primer vistazo."
                }
                fileNamePrefix={cameraTarget === "dni" ? "documento-chivapp" : "perfil-chivapp"}
                onCapture={(file) => {
                    if (cameraTarget) void handleFile(cameraTarget, file);
                }}
            />
        </div>
    );
}
