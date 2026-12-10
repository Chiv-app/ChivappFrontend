"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, CardBody, Chip, Input, Spinner, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import AppLogo from "@/components/layout/app-logo";
import MusicianGuidedOnboarding from "@/components/musician/musician-guided-onboarding";
import { CityAutocompleteInput } from "@/components/ui/city-autocomplete-input";
import { useAuth } from "@/contexts/auth-context";
import { consumeOnboardingReturnState } from "@/lib/active-profile";
import {
    activateMusicianBasicProfile,
    getMusicianProfile,
    invalidateProfileVerificationCache,
    updateMusicianProfile,
} from "@/lib/profiles";
import { resolveUploadUrl, uploadFile } from "@/lib/uploads";
import { UI } from "@/lib/ui-classes";
import type { MusicianProfileOut } from "@/types/api";

const QUICK_GENRES = [
    "Mariachi",
    "Salsa",
    "Cumbia",
    "Orquesta",
    "DJ",
    "Rock",
    "Jazz",
    "Acústico",
    "Folclore",
    "Criolla",
    "Pop",
    "Boleros",
] as const;

export default function MusicianExpressOnboarding({
    embedded = false,
}: {
    embedded?: boolean;
} = {}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, refresh: refreshAuth } = useAuth();
    const isProMode =
        !embedded &&
        (searchParams.get("mode") === "pro" ||
            (Boolean(searchParams.get("step")) && searchParams.get("step") !== "profile"));

    const [profile, setProfile] = useState<MusicianProfileOut | null>(null);
    const [loading, setLoading] = useState(!isProMode);
    const [isEnsembleOnly, setIsEnsembleOnly] = useState(false);

    const [profileType, setProfileType] = useState<"solo" | "group">("group");
    const [stageName, setStageName] = useState("");
    const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
    const [locationCity, setLocationCity] = useState("");
    const [pricePerEvent, setPricePerEvent] = useState("");
    const [phone, setPhone] = useState("");
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [activatedProfile, setActivatedProfile] = useState<MusicianProfileOut | null>(null);

    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (isProMode) return;
        let cancelled = false;
        getMusicianProfile()
            .then((data) => {
                if (cancelled) return;
                setProfile(data);
                if (data.is_ensemble_only) {
                    setIsEnsembleOnly(true);
                    return;
                }
                setProfileType(data.profile_type === "solo" ? "solo" : "group");
                const isAdditionalProfile = data.is_primary === false;
                setStageName(data.stage_name || (isAdditionalProfile ? "" : user?.fullname || ""));
                setSelectedGenres(Array.isArray(data.genres) ? data.genres.slice(0, 3) : []);
                setLocationCity(data.location_city || "");
                const initialPrice = data.price_per_event ?? data.price_per_hour;
                setPricePerEvent(initialPrice != null && Number(initialPrice) > 0 ? String(initialPrice) : "");
                setPhone(user?.phone || "");
                setPhotoUrl(data.profile_image_url || null);
            })
            .catch(() => {
                if (!cancelled) {
                    setStageName(user?.fullname || "");
                    setPhone(user?.phone || "");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isProMode, user?.fullname, user?.phone]);

    const resolvedPhoto = useMemo(
        () => (photoUrl ? resolveUploadUrl(photoUrl) : null),
        [photoUrl],
    );

    if (isProMode || isEnsembleOnly) {
        return <MusicianGuidedOnboarding />;
    }

    if (loading) {
        return (
            <div className="min-h-[70vh] flex items-center justify-center">
                <Spinner size="lg" color="primary" />
            </div>
        );
    }

    function toggleGenre(genre: string) {
        setSelectedGenres((prev) => {
            if (prev.includes(genre)) {
                return prev.filter((item) => item !== genre);
            }
            if (prev.length >= 3) {
                return [...prev.slice(1), genre];
            }
            return [...prev, genre];
        });
    }

    async function handlePhotoUpload(file: File | null) {
        if (!file) return;
        setUploadingPhoto(true);
        try {
            const uploadedUrl = await uploadFile(file);
            setPhotoUrl(uploadedUrl);
            addToast({
                title: "Foto cargada",
                description: "Tu foto ya aparece en la vista previa de tu tarjeta.",
                color: "success",
            });
        } catch (err) {
            addToast({
                title: "No se pudo subir la foto",
                description: err instanceof Error ? err.message : "Intenta con otra imagen.",
                color: "danger",
            });
        } finally {
            setUploadingPhoto(false);
        }
    }

    async function handleActivate(e: FormEvent) {
        e.preventDefault();
        setFormError(null);

        const cleanName = stageName.trim();
        const cleanCity = locationCity.trim();
        const numericPrice = Number(pricePerEvent.replace(",", "."));

        if (cleanName.length < 2) {
            setFormError("Escribe tu nombre artístico o el nombre de tu agrupación.");
            return;
        }
        if (selectedGenres.length === 0) {
            setFormError("Elige al menos 1 género musical.");
            return;
        }
        if (cleanCity.length < 2) {
            setFormError("Indica tu ciudad principal.");
            return;
        }
        if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
            setFormError("Ingresa una tarifa referencial mayor a 0.");
            return;
        }

        setSubmitting(true);
        try {
            const cleanPhone = phone.trim();
            await updateMusicianProfile({
                profile_type: profileType,
                stage_name: cleanName,
                genres: selectedGenres,
                location_city: cleanCity,
                availability_type: "both",
                price_per_event: numericPrice,
                ...(cleanPhone ? { phone: cleanPhone } : {}),
                ...(photoUrl ? { profile_image_url: photoUrl } : {}),
            });
            const active = await activateMusicianBasicProfile();
            consumeOnboardingReturnState();
            invalidateProfileVerificationCache("musician");
            await refreshAuth().catch(() => undefined);
            setActivatedProfile(active);
            addToast({
                title: "¡Perfil activo en Chivapp!",
                description: "Ya puedes crear enlaces de pago y gestionar tus reservas.",
                color: "success",
            });
        } catch (err) {
            const message =
                err instanceof Error && err.message
                    ? err.message
                    : "No pudimos activar tu perfil. Intenta nuevamente.";
            setFormError(message);
            addToast({
                title: "Error al activar",
                description: message,
                color: "danger",
            });
        } finally {
            setSubmitting(false);
        }
    }

    if (activatedProfile) {
        const publicSlug = activatedProfile.slug || user?.username || "";
        const publicUrl =
            typeof window !== "undefined" && publicSlug
                ? `${window.location.origin}/${publicSlug}`
                : publicSlug
                  ? `https://chiv.app/${publicSlug}`
                  : null;
        const hasPhoto = Boolean(activatedProfile.profile_image_url || photoUrl);

        return (
            <div
                className={
                    embedded
                        ? "w-full max-w-2xl mx-auto flex flex-col gap-6"
                        : "min-h-[80vh] w-full max-w-2xl mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6"
                }
            >
                {!embedded ? (
                    <div className="flex items-center justify-between">
                        <AppLogo height={40} priority color="dynamic" />
                        <Chip color="success" variant="flat" size="sm" className="font-semibold">
                            Perfil activo
                        </Chip>
                    </div>
                ) : null}

                <Card className="border border-success/30 bg-content1 shadow-soft rounded-3xl">
                    <CardBody className="p-6 sm:p-8 flex flex-col gap-5">
                        <div className="flex items-start gap-3.5">
                            <div className="size-12 rounded-2xl bg-success/15 text-success-text flex items-center justify-center shrink-0">
                                <Icon icon="lucide:sparkles" width={24} />
                            </div>
                            <div className="space-y-1 min-w-0">
                                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                                    ¡Listo, {activatedProfile.stage_name}!
                                </h1>
                                <p className="text-sm text-default-600 leading-relaxed">
                                    Tu perfil básico ya está activo. Puedes crear enlaces de pago, gestionar tu agenda y compartir tu página hoy mismo.
                                </p>
                            </div>
                        </div>

                        {publicUrl ? (
                            <div className="rounded-2xl border border-default-200 bg-default-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-default-500">
                                        Tu enlace público en Chivapp
                                    </p>
                                    <p className="text-sm font-bold text-primary-text truncate">
                                        {publicUrl}
                                    </p>
                                </div>
                                <Button
                                    size="sm"
                                    variant="flat"
                                    color="primary"
                                    radius="full"
                                    className="shrink-0 whitespace-nowrap font-semibold"
                                    startContent={<Icon icon="lucide:copy" width={15} />}
                                    onPress={async () => {
                                        try {
                                            await navigator.clipboard.writeText(publicUrl);
                                            addToast({ title: "Enlace copiado", color: "success" });
                                        } catch {
                                            addToast({
                                                title: "Copia el enlace manualmente",
                                                color: "warning",
                                            });
                                        }
                                    }}
                                >
                                    Copiar link
                                </Button>
                            </div>
                        ) : null}

                        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="text-sm font-bold text-foreground">
                                    ¿Quieres aparecer en el Top del catálogo?
                                </p>
                                <Chip size="sm" color="primary" variant="flat" className="font-semibold">
                                    Perfil Profesional
                                </Chip>
                            </div>
                            <p className="text-xs text-default-600 leading-relaxed">
                                {!hasPhoto
                                    ? "Sube al menos 1 foto para aparecer en el catálogo público. Agrega además un video de YouTube y tu biografía para recibir hasta 3x más solicitudes."
                                    : "Tu tarjeta ya tiene foto. Agrega un video de YouTube, tu biografía y tu repertorio para destacar en los primeros lugares."}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <Button
                                as={Link}
                                href="/musician/profile"
                                color="primary"
                                radius="full"
                                size="lg"
                                className="font-bold shadow-soft"
                                startContent={<Icon icon="lucide:award" width={18} />}
                            >
                                Mejorar a Perfil Profesional
                            </Button>
                            <Button
                                as={Link}
                                href="/musician/links"
                                color="secondary"
                                variant="flat"
                                radius="full"
                                size="lg"
                                className="font-bold"
                                startContent={<Icon icon="lucide:link" width={18} />}
                            >
                                Crear enlace de pago
                            </Button>
                        </div>

                        <Button
                            variant="light"
                            size="sm"
                            className="self-center text-default-500 font-semibold"
                            onPress={() => router.push("/musician")}
                        >
                            Ir directo a mi panel
                        </Button>
                    </CardBody>
                </Card>
            </div>
        );
    }

    return (
        <div
            className={
                embedded
                    ? "w-full flex flex-col gap-6"
                    : "min-h-screen w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 flex flex-col gap-6"
            }
        >
            {!embedded ? (
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <AppLogo height={40} priority color="dynamic" />
                    <div className="flex items-center gap-2">
                        <Chip size="sm" variant="flat" color="primary" className="font-semibold">
                            Alta rápida · 30 segundos
                        </Chip>
                        {profile?.status === "published" ? (
                            <Button as={Link} href="/musician" size="sm" variant="light">
                                Ir a mi panel
                            </Button>
                        ) : null}
                    </div>
                </header>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <Card className="lg:col-span-7 border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                    <CardBody className="p-5 sm:p-7">
                        <form onSubmit={handleActivate} className="flex flex-col gap-5">
                            <div className="space-y-1">
                                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                                    Activa tu perfil de artista
                                </h1>
                                <p className="text-sm text-default-500">
                                    Completa estos datos básicos para empezar a cobrar y recibir reservas hoy mismo. Luego podrás añadir videos, repertorio y más.
                                </p>
                            </div>

                            {/* Tipo: Agrupación vs Solista */}
                            <div className="space-y-2">
                                <span className="text-xs font-semibold text-foreground">
                                    ¿Cómo te presentas?
                                </span>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setProfileType("group")}
                                        className={`rounded-2xl border-2 p-3 text-left transition-all cursor-pointer ${
                                            profileType === "group"
                                                ? "border-primary bg-primary/10"
                                                : "border-default-200 hover:border-default-300"
                                        }`}
                                    >
                                        <p className="text-sm font-bold text-foreground">
                                            Agrupación / Banda
                                        </p>
                                        <p className="text-[11px] text-default-500 mt-0.5">
                                            Mariachi, orquesta, dúo o grupo
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setProfileType("solo")}
                                        className={`rounded-2xl border-2 p-3 text-left transition-all cursor-pointer ${
                                            profileType === "solo"
                                                ? "border-primary bg-primary/10"
                                                : "border-default-200 hover:border-default-300"
                                        }`}
                                    >
                                        <p className="text-sm font-bold text-foreground">
                                            Solista / DJ
                                        </p>
                                        <p className="text-[11px] text-default-500 mt-0.5">
                                            Cantante, violinista, DJ o saxo
                                        </p>
                                    </button>
                                </div>
                            </div>

                            <Input
                                label="Nombre artístico o de tu agrupación"
                                labelPlacement="outside"
                                placeholder="Ej. Mariachi América o DJ Carlos"
                                value={stageName}
                                onValueChange={setStageName}
                                variant="bordered"
                                radius="lg"
                                isRequired
                                classNames={UI.input}
                            />

                            {/* Géneros rápidos */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-foreground">
                                        Género musical principal (elige hasta 3) *
                                    </span>
                                    <span className="text-[11px] text-default-500">
                                        {selectedGenres.length}/3
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {QUICK_GENRES.map((genre) => {
                                        const active = selectedGenres.includes(genre);
                                        return (
                                            <button
                                                key={genre}
                                                type="button"
                                                onClick={() => toggleGenre(genre)}
                                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                                                    active
                                                        ? "bg-primary text-primary-foreground border-primary"
                                                        : "bg-default-50 text-default-700 border-default-200 hover:border-primary/50"
                                                }`}
                                            >
                                                {genre}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                <div className="flex flex-col gap-1.5">
                                    <label
                                        htmlFor="express-city"
                                        className="text-sm font-semibold text-foreground/90 leading-5"
                                    >
                                        Ciudad principal <span className="text-danger">*</span>
                                    </label>
                                    <CityAutocompleteInput
                                        id="express-city"
                                        ariaLabel="Ciudad principal"
                                        placeholder="Ej. Lima, Arequipa..."
                                        value={locationCity}
                                        onChange={setLocationCity}
                                    />
                                </div>
                                <Input
                                    label="Tarifa referencial (desde)"
                                    labelPlacement="outside"
                                    type="number"
                                    min={10}
                                    max={50000}
                                    step="1"
                                    placeholder="Ej. 350"
                                    value={pricePerEvent}
                                    onValueChange={setPricePerEvent}
                                    variant="bordered"
                                    radius="lg"
                                    isRequired
                                    classNames={UI.input}
                                    startContent={<span className="text-default-500 text-sm font-medium">S/</span>}
                                    description="Puedes ajustarla en cada cotización."
                                />
                            </div>

                            <Input
                                type="tel"
                                inputMode="tel"
                                autoComplete="tel"
                                label="Celular / WhatsApp (opcional)"
                                labelPlacement="outside"
                                placeholder="Ej. +51 987 654 321"
                                value={phone}
                                onValueChange={setPhone}
                                variant="bordered"
                                radius="lg"
                                classNames={UI.input}
                                startContent={
                                    <Icon
                                        icon="lucide:phone"
                                        className="text-default-400 shrink-0"
                                        width={16}
                                    />
                                }
                                description="Lo usamos para avisarte cuando recibas una reserva o pago."
                            />

                            {/* Foto opcional */}
                            <div className="rounded-2xl border border-dashed border-default-300 bg-default-50/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    {resolvedPhoto ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={resolvedPhoto}
                                            alt="Vista previa"
                                            className="size-12 rounded-xl object-cover border border-default-200 shrink-0"
                                        />
                                    ) : (
                                        <div className="size-12 rounded-xl bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
                                            <Icon icon="lucide:camera" width={20} />
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-foreground">
                                            Foto de perfil (opcional ahora)
                                        </p>
                                        <p className="text-[11px] text-default-500">
                                            Con 1 foto ya apareces en el catálogo público.
                                        </p>
                                    </div>
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(ev) =>
                                        void handlePhotoUpload(ev.target.files?.[0] ?? null)
                                    }
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="flat"
                                    color="primary"
                                    radius="full"
                                    isLoading={uploadingPhoto}
                                    className="shrink-0 whitespace-nowrap font-semibold"
                                    onPress={() => fileInputRef.current?.click()}
                                >
                                    {resolvedPhoto ? "Cambiar foto" : "Subir foto"}
                                </Button>
                            </div>

                            {formError ? (
                                <p
                                    role="alert"
                                    className="text-xs font-semibold text-danger-text bg-danger/10 border border-danger/25 rounded-xl px-3 py-2"
                                >
                                    {formError}
                                </p>
                            ) : null}

                            <div className="flex flex-col gap-2 pt-1">
                                <Button
                                    type="submit"
                                    color="primary"
                                    size="lg"
                                    radius="full"
                                    isLoading={submitting}
                                    className="font-bold shadow-soft"
                                    endContent={
                                        submitting ? null : (
                                            <Icon icon="lucide:arrow-right" width={18} />
                                        )
                                    }
                                >
                                    Activar mi perfil ahora
                                </Button>
                                <p className="text-[11px] text-center text-default-500">
                                    Sin esperas. Tu documento y cuenta bancaria solo se piden cuando solicites un retiro de dinero.
                                </p>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                {/* Vista previa en vivo de la tarjeta */}
                <div className="lg:col-span-5 flex flex-col gap-3 lg:sticky lg:top-8">
                    <p className="text-xs font-semibold uppercase tracking-wider text-default-500 px-1">
                        Vista previa de tu tarjeta
                    </p>
                    <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl overflow-hidden">
                        <div className="aspect-[16/10] w-full bg-gradient-to-br from-primary/15 via-secondary/10 to-default-100 flex items-center justify-center relative overflow-hidden">
                            {resolvedPhoto ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={resolvedPhoto}
                                    alt={stageName || "Tu perfil"}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="flex flex-col items-center gap-1.5 text-default-400">
                                    <Icon icon="lucide:music" width={36} />
                                    <span className="text-xs font-medium">
                                        Tu foto aparecerá aquí
                                    </span>
                                </div>
                            )}
                            <Chip
                                size="sm"
                                color="primary"
                                variant="solid"
                                className="absolute top-3 left-3 font-semibold"
                            >
                                {profileType === "group" ? "Agrupación" : "Solista"}
                            </Chip>
                        </div>
                        <CardBody className="p-5 flex flex-col gap-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <h2 className="text-lg font-bold text-foreground truncate">
                                        {stageName.trim() || "Tu nombre artístico"}
                                    </h2>
                                    <p className="text-xs text-default-500 flex items-center gap-1 mt-0.5">
                                        <Icon icon="lucide:map-pin" width={13} />
                                        {locationCity.trim() || "Tu ciudad"}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-[10px] text-default-500">Desde</p>
                                    <p className="text-base font-extrabold text-primary-text whitespace-nowrap tabular-nums">
                                        {Number(pricePerEvent) > 0
                                            ? `S/ ${Number(pricePerEvent).toFixed(0)}`
                                            : "S/ —"}
                                    </p>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {(selectedGenres.length > 0
                                    ? selectedGenres
                                    : ["Tu género musical"]
                                ).map((g) => (
                                    <Chip key={g} size="sm" variant="flat" color="default">
                                        {g}
                                    </Chip>
                                ))}
                            </div>
                        </CardBody>
                    </Card>
                </div>
            </div>
        </div>
    );
}
