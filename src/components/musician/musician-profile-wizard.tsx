"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
    Button,
    Card,
    Form,
    CardBody,
    Chip,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalHeader,
    Select,
    SelectItem,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import ChipListInput from "@/components/ui/chip-list-input";
import FileUploadField from "@/components/ui/file-upload-field";
import SignaturePad from "@/components/ui/signature-pad";
import RepertoireListInput from "@/components/ui/repertoire-list-input";
import ConnectedAccountsCard from "@/components/auth/connected-accounts-card";
import CalendarConnectionCard from "@/components/musician/calendar-connection-card";
import MyEnsemblesCard from "@/components/musician/my-ensembles-card";
import ProfileDetailsCard from "@/components/musician/profile-details-card";
import ProfilePreview from "@/components/musician/onboarding-preview/profile-preview";
import {
    isSafePhotoSrc,
    type PreviewDraft,
    type PreviewFocus,
} from "@/components/musician/onboarding-preview/types";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import ChangePasswordModal from "@/components/profile/change-password-modal";
import ProfileSettingsShell, {
    readInitialSection,
    syncSectionUrl,
    type ProfileSettingsGroup,
    type ProfileStatusPill,
} from "@/components/profile/profile-settings-shell";
import { WIZARD_STEPS, type WizardStepKey } from "@/components/musician/profile-wizard/constants";
import { parseDetails } from "@/lib/profile-details";

const ContractDesigner = dynamic(
    () => import("@/components/musician/profile-wizard/contract-designer"),
    { ssr: false },
);
import {
    ensureTitleHeading,
    extractTitleFromHtml,
    getContractDesignerConfig,
    normalizeContractBodyToHtml,
} from "@/lib/contract-templates";
import { COMMON_INSTRUMENTS, getInstrumentIcon } from "@/lib/instrument-icons";
import { createAvailability, deleteAvailability, getMyAvailability } from "@/lib/availability";
import { AVAILABILITY_DAY_LABELS, findOverlappingSlot } from "@/lib/availability-calendar";
import { createMedia, deleteMedia, getMyMedia } from "@/lib/media";
import {
    generateMusicianContractPdf,
    getMusicianProfile,
    getMusicianProfileStatus,
    submitMusicianProfile,
    updateMusicianProfile,
} from "@/lib/profiles";
import { resolveUploadUrl, uploadSignatureDataUrl } from "@/lib/uploads";
import {
    getVideoEmbedUrl,
    getVideoPlatformLabel,
    getYoutubeThumbnailUrl,
    isSupportedVideoUrl,
    isValidSocialUrl,
    normalizeUrl,
} from "@/lib/video-urls";
import {
    collectMissingFieldLabels,
    labelProfileField,
} from "@/lib/profile-validation/field-labels";
import { validateMusicianForm } from "@/lib/profile-validation/musician";
import { useAuth } from "@/contexts/auth-context";
import type {
    AvailabilityOut,
    AvailabilityType,
    MusicianMediaOut,
    MusicianProfileOut,
    MusicianProfileUpdate,
    ProfileValidationOut,
    RepertoireItem,
} from "@/types/api";

function repertoireFromProfile(profileData: MusicianProfileOut): RepertoireItem[] {
    if (profileData.repertoire?.length) {
        return profileData.repertoire.map((item) => ({
            title: item.title,
            youtube_url: item.youtube_url ?? null,
        }));
    }
    return (profileData.songs ?? []).map((title) => ({
        title,
        youtube_url: null,
    }));
}

const dayLabels = AVAILABILITY_DAY_LABELS;

const INSTRUMENT_SUGGESTIONS = COMMON_INSTRUMENTS.map((label) => ({
    label,
    icon: getInstrumentIcon(label),
}));

const SOCIAL_FIELDS = [
    {
        key: "instagram_url" as const,
        label: "Instagram",
        placeholder: "https://instagram.com/tu_usuario",
        icon: "mdi:instagram",
    },
    {
        key: "facebook_url" as const,
        label: "Facebook",
        placeholder: "https://facebook.com/tu_pagina",
        icon: "mdi:facebook",
    },
    {
        key: "tiktok_url" as const,
        label: "TikTok",
        placeholder: "https://tiktok.com/@tu_usuario",
        icon: "mdi:tiktok",
    },
    {
        key: "youtube_channel_url" as const,
        label: "YouTube",
        placeholder: "https://youtube.com/@tu_canal",
        icon: "mdi:youtube",
    },
    {
        key: "spotify_url" as const,
        label: "Spotify",
        placeholder: "https://open.spotify.com/artist/...",
        icon: "mdi:spotify",
    },
    {
        key: "website_url" as const,
        label: "Sitio web",
        placeholder: "https://tu-sitio.com",
        icon: "material-symbols:language",
    },
];

type MusicianSectionId = WizardStepKey | "show" | "integrations" | "security";

const VALID_MUSICIAN_SECTIONS: MusicianSectionId[] = [
    ...WIZARD_STEPS.map((s) => s.key),
    "show",
    "integrations",
    "security",
];

const PUBLIC_PREVIEW_SECTIONS: ReadonlySet<MusicianSectionId> = new Set([
    "identity",
    "specialty",
    "show",
    "location_pricing",
    "repertoire",
    "media",
    "social",
    "availability",
]);

const SECTION_PREVIEW_FOCUS: Partial<Record<MusicianSectionId, PreviewFocus>> = {
    identity: "name",
    specialty: "specialty",
    show: "show",
    location_pricing: "price",
};

function getInitialMusicianSection(): MusicianSectionId {
    if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.has("linked") || params.has("oauth_error")) {
            return "integrations";
        }
        if (params.get("tab") === "settings") {
            return "show";
        }
    }
    return readInitialSection(VALID_MUSICIAN_SECTIONS, "identity", "show") as MusicianSectionId;
}

export default function MusicianProfileWizard() {
    const { user, refresh } = useAuth();
    const [profile, setProfile] = useState<MusicianProfileOut | null>(null);
    const [validation, setValidation] = useState<ProfileValidationOut | null>(null);
    const [activeSectionId, setActiveSectionId] = useState<MusicianSectionId>(getInitialMusicianSection);
    const [pendingSectionId, setPendingSectionId] = useState<MusicianSectionId | null>(null);
    const [isMobilePreviewOpen, setIsMobilePreviewOpen] = useState(false);
    const [availability, setAvailability] = useState<AvailabilityOut[]>([]);
    const [media, setMedia] = useState<MusicianMediaOut[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

    const [username, setUsername] = useState("");
    const [usernameCheck, setUsernameCheck] = useState<{available: boolean, message: string} | null>(null);
    const [, setIsCheckingUsername] = useState(false);
    const [fullname, setFullname] = useState("");
    const [email, setEmail] = useState("");
    const [stageName, setStageName] = useState("");
    const [bio, setBio] = useState("");
    const [genres, setGenres] = useState<string[]>([]);
    const [instruments, setInstruments] = useState<string[]>([]);
    const [repertoire, setRepertoire] = useState<RepertoireItem[]>([]);
    const [locationCity, setLocationCity] = useState("");
    const [locationZone, setLocationZone] = useState("");
    const [pricePerHour, setPricePerHour] = useState("");
    const [pricePerEvent, setPricePerEvent] = useState("");
    const [availabilityType, setAvailabilityType] = useState<AvailabilityType>("both");
    const [portfolioDescription, setPortfolioDescription] = useState("");
    const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
    const [videoUrls, setVideoUrls] = useState<string[]>([]);
    const [showreelVideoUrl, setShowreelVideoUrl] = useState<string | null>(null);
    const [videoDraft, setVideoDraft] = useState("");
    const [instagramUrl, setInstagramUrl] = useState("");
    const [facebookUrl, setFacebookUrl] = useState("");
    const [tiktokUrl, setTiktokUrl] = useState("");
    const [youtubeChannelUrl, setYoutubeChannelUrl] = useState("");
    const [spotifyUrl, setSpotifyUrl] = useState("");
    const [websiteUrl, setWebsiteUrl] = useState("");
    const [idDocumentUrl, setIdDocumentUrl] = useState<string | null>(null);
    const [contractTitle, setContractTitle] = useState("");
    const [contractBody, setContractBody] = useState("");
    const [signatureImageUrl, setSignatureImageUrl] = useState<string | null>(null);
    const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);

    const [payoutMethod, setPayoutMethod] = useState<string>("bank_transfer");
    const [payoutBankName, setPayoutBankName] = useState("");
    const [payoutAccountNumber, setPayoutAccountNumber] = useState("");
    const [payoutCci, setPayoutCci] = useState("");
    const [payoutPhone, setPayoutPhone] = useState("");
    const [payoutBeneficiaryName, setPayoutBeneficiaryName] = useState("");
    const [payoutBeneficiaryDocument, setPayoutBeneficiaryDocument] = useState("");
    const [payoutMpEmail, setPayoutMpEmail] = useState("");
    const [isRevertConfirmOpen, setIsRevertConfirmOpen] = useState(false);
    const [savedPayloadSnapshot, setSavedPayloadSnapshot] = useState<string | null>(null);

    const [availabilityDay, setAvailabilityDay] = useState("1");

    const [availabilityStart, setAvailabilityStart] = useState("18:00");
    const [availabilityEnd, setAvailabilityEnd] = useState("22:00");

    const activeStep = Math.max(
        0,
        WIZARD_STEPS.findIndex((s) => s.key === activeSectionId),
    );
    const currentStepDef = WIZARD_STEPS[activeStep];
    const mediaImageCount = useMemo(
        () => media.filter((item) => item.type === "image").length,
        [media],
    );
    const liveValidation = useMemo(() => {
        if (!validation) return null;
        return validateMusicianForm(
            {
                username,
                fullname,
                stageName,
                bio,
                genres,
                instruments,
                songs: repertoire.map((item) => item.title),
                repertoire,
                locationCity,
                locationZone,
                pricePerHour,
                pricePerEvent,
                availabilityType,
                profileImageUrl,
                videoUrls,
                instagramUrl,
                facebookUrl,
                tiktokUrl,
                youtubeChannelUrl,
                spotifyUrl,
                websiteUrl,
                idDocumentUrl,
                contractBody,
                signatureImageUrl: signatureDataUrl || signatureImageUrl,
                mediaImageCount,
                availabilityCount: availability.length,
            },
            validation.status,
            validation.is_public,
        );
    }, [
        validation,
        username,
        fullname,
        stageName,
        bio,
        genres,
        instruments,
        repertoire,
        locationCity,
        locationZone,
        pricePerHour,
        pricePerEvent,
        availabilityType,
        profileImageUrl,
        videoUrls,
        instagramUrl,
        facebookUrl,
        tiktokUrl,
        youtubeChannelUrl,
        spotifyUrl,
        websiteUrl,
        idDocumentUrl,
        contractBody,
        signatureImageUrl,
        signatureDataUrl,
        mediaImageCount,
        availability.length,
    ]);
    const displayValidation = liveValidation ?? validation;

    function applyProfileData(profileData: MusicianProfileOut) {
        setUsername(profileData.username || user?.username || profileData.slug || "");
        setFullname(profileData.fullname || user?.fullname || "");
        setEmail(profileData.email || user?.email || "");
        setStageName(profileData.stage_name ?? "");
        setBio(profileData.bio ?? "");
        setGenres(profileData.genres ?? []);
        setInstruments(profileData.instruments ?? []);
        setRepertoire(repertoireFromProfile(profileData));
        setLocationCity(profileData.location_city ?? "");
        setLocationZone(profileData.location_zone ?? "");
        setPricePerHour(profileData.price_per_hour?.toString() ?? "");
        setPricePerEvent(profileData.price_per_event?.toString() ?? "");
        setAvailabilityType(profileData.availability_type ?? "both");
        setPortfolioDescription(profileData.portfolio_description ?? "");
        setProfileImageUrl(profileData.profile_image_url);
        setVideoUrls(profileData.videos ?? []);
        setShowreelVideoUrl(profileData.showreel_video_url ?? null);
        setInstagramUrl(profileData.instagram_url ?? "");
        setFacebookUrl(profileData.facebook_url ?? "");
        setTiktokUrl(profileData.tiktok_url ?? "");
        setYoutubeChannelUrl(profileData.youtube_channel_url ?? "");
        setSpotifyUrl(profileData.spotify_url ?? "");
        setWebsiteUrl(profileData.website_url ?? "");
        setIdDocumentUrl(profileData.id_document_url);
        setSignatureImageUrl(profileData.signature_image_url);
        setSignatureDataUrl(null);
        setPayoutMethod(profileData.payout_method || "bank_transfer");
        setPayoutBankName(profileData.payout_bank_name || "");
        setPayoutAccountNumber(profileData.payout_account_number || "");
        setPayoutCci(profileData.payout_cci || "");
        setPayoutPhone(profileData.payout_phone || "");
        setPayoutBeneficiaryName(profileData.payout_beneficiary_name || "");
        setPayoutBeneficiaryDocument(profileData.payout_beneficiary_document || "");
        setPayoutMpEmail(profileData.payout_mp_email || "");
        const normalizedBody = normalizeContractBodyToHtml(profileData.contract_template_body);
        const fallbackTitle =
            profileData.contract_template_title ||
            getContractDesignerConfig("musician").defaultTitle;
        const bodyWithTitle = ensureTitleHeading(normalizedBody, fallbackTitle);
        const resolvedTitle =
            profileData.contract_template_title || extractTitleFromHtml(bodyWithTitle, fallbackTitle);
        setContractTitle(resolvedTitle);
        setContractBody(bodyWithTitle);
        setSavedPayloadSnapshot(
            JSON.stringify({
                username: (profileData.username || user?.username || profileData.slug || "").trim() || null,
                fullname: (profileData.fullname || user?.fullname || "").trim() || null,
                stage_name: profileData.stage_name ?? "",
                bio: profileData.bio ?? "",
                genres: profileData.genres ?? [],
                instruments: profileData.instruments ?? [],
                repertoire: repertoireFromProfile(profileData),
                songs: repertoireFromProfile(profileData).map((item) => item.title),
                location_city: profileData.location_city ?? "",
                location_zone: profileData.location_zone ?? "",
                price_per_hour:
                    (profileData.availability_type ?? "both") === "per_event"
                        ? null
                        : profileData.price_per_hour != null
                          ? Number(profileData.price_per_hour)
                          : null,
                price_per_event:
                    (profileData.availability_type ?? "both") === "hourly"
                        ? null
                        : profileData.price_per_event != null
                          ? Number(profileData.price_per_event)
                          : null,
                availability_type: profileData.availability_type ?? "both",
                portfolio_description: profileData.portfolio_description ?? "",
                profile_image_url: profileData.profile_image_url,
                videos: profileData.videos ?? [],
                showreel_video_url:
                    profileData.showreel_video_url &&
                    (profileData.videos ?? []).includes(profileData.showreel_video_url)
                        ? profileData.showreel_video_url
                        : null,
                instagram_url: (profileData.instagram_url ?? "").trim() || null,
                facebook_url: (profileData.facebook_url ?? "").trim() || null,
                tiktok_url: (profileData.tiktok_url ?? "").trim() || null,
                youtube_channel_url: (profileData.youtube_channel_url ?? "").trim() || null,
                spotify_url: (profileData.spotify_url ?? "").trim() || null,
                website_url: (profileData.website_url ?? "").trim() || null,
                id_document_url: profileData.id_document_url,
                contract_template_title: resolvedTitle,
                contract_template_body: bodyWithTitle,
                signature_image_url: profileData.signature_image_url,
                payout_method: profileData.payout_method || "bank_transfer",
                payout_bank_name: (profileData.payout_bank_name || "").trim() || null,
                payout_account_number: (profileData.payout_account_number || "").trim() || null,
                payout_cci: (profileData.payout_cci || "").trim() || null,
                payout_phone: (profileData.payout_phone || "").trim() || null,
                payout_beneficiary_name: (profileData.payout_beneficiary_name || "").trim() || null,
                payout_beneficiary_document: (profileData.payout_beneficiary_document || "").trim() || null,
                payout_mp_email: (profileData.payout_mp_email || "").trim() || null,
            }),
        );
    }

    function buildPayload(): MusicianProfileUpdate {
        return {
            username: username.trim() || null,
            fullname: fullname.trim() || null,
            stage_name: stageName,
            bio,
            genres,
            instruments,
            repertoire,
            songs: repertoire.map((item) => item.title),
            location_city: locationCity,
            location_zone: locationZone,
            price_per_hour:
                availabilityType === "per_event"
                    ? null
                    : pricePerHour
                      ? Number(pricePerHour)
                      : null,
            price_per_event:
                availabilityType === "hourly"
                    ? null
                    : pricePerEvent
                      ? Number(pricePerEvent)
                      : null,
            availability_type: availabilityType,
            portfolio_description: portfolioDescription,
            profile_image_url: profileImageUrl,
            videos: videoUrls,
            showreel_video_url:
                showreelVideoUrl && videoUrls.includes(showreelVideoUrl)
                    ? showreelVideoUrl
                    : null,
            instagram_url: instagramUrl.trim() || null,
            facebook_url: facebookUrl.trim() || null,
            tiktok_url: tiktokUrl.trim() || null,
            youtube_channel_url: youtubeChannelUrl.trim() || null,
            spotify_url: spotifyUrl.trim() || null,
            website_url: websiteUrl.trim() || null,
            id_document_url: idDocumentUrl,
            contract_template_title: contractTitle,
            contract_template_body: contractBody,
            signature_image_url: signatureImageUrl,
            payout_method: payoutMethod || null,
            payout_bank_name: payoutBankName.trim() || null,
            payout_account_number: payoutAccountNumber.trim() || null,
            payout_cci: payoutCci.trim() || null,
            payout_phone: payoutPhone.trim() || null,
            payout_beneficiary_name: payoutBeneficiaryName.trim() || null,
            payout_beneficiary_document: payoutBeneficiaryDocument.trim() || null,
            payout_mp_email: payoutMpEmail.trim() || null,
        };
    }


    async function resolveSignatureForSave(): Promise<string | null> {
        if (signatureDataUrl) {
            const uploaded = await uploadSignatureDataUrl(
                signatureDataUrl,
                "firma-musico",
            );
            setSignatureImageUrl(uploaded);
            setSignatureDataUrl(null);
            return uploaded;
        }
        return signatureImageUrl;
    }

    async function refreshValidation() {
        const statusData = await getMusicianProfileStatus();
        setValidation(statusData);
        return statusData;
    }

    async function refreshProfileState() {
        const [profileData, statusData] = await Promise.all([
            getMusicianProfile(),
            getMusicianProfileStatus(),
        ]);
        setProfile(profileData);
        setValidation(statusData);
        return profileData;
    }

    async function loadData() {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [profileData, statusData] = await Promise.all([
                getMusicianProfile(),
                getMusicianProfileStatus(),
            ]);
            setProfile(profileData);
            setValidation(statusData);
            applyProfileData(profileData);

            let secondaryFailed = false;
            const [availabilityData, mediaData] = await Promise.all([
                getMyAvailability().catch(() => {
                    secondaryFailed = true;
                    return [] as AvailabilityOut[];
                }),
                getMyMedia().catch(() => {
                    secondaryFailed = true;
                    return [] as MusicianMediaOut[];
                }),
            ]);
            setAvailability(availabilityData);
            setMedia(mediaData);
            if (secondaryFailed) {
                addToast({
                    title: "Carga parcial",
                    description:
                        "No pudimos cargar tu disponibilidad o galería. Recarga antes de editar esas secciones.",
                    color: "warning",
                });
            }
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "No se pudo cargar tu perfil de músico.";
            setLoadError(message);
            addToast({ title: "Error", description: message, color: "danger" });
        } finally {
            setIsLoading(false);
        }
    }


    useEffect(() => {
        if (!username || username === user?.username) {
            return;
        }
        const timer = setTimeout(async () => {
            setIsCheckingUsername(true);
            try {
                const { checkUsername } = await import("@/lib/profiles");
                const res = await checkUsername(username);
                setUsernameCheck(res);
            } catch {
                setUsernameCheck(null);
            } finally {
                setIsCheckingUsername(false);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [username, user?.username]);

    useEffect(() => {
        void Promise.resolve().then(() => loadData());
        // Carga inicial única al montar el wizard.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const currentPayloadSnapshot = JSON.stringify(buildPayload());
    const hasUnsavedChanges =
        Boolean(signatureDataUrl) ||
        (savedPayloadSnapshot !== null && currentPayloadSnapshot !== savedPayloadSnapshot);

    useEffect(() => {
        if (!hasUnsavedChanges) return;
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [hasUnsavedChanges]);

    async function handleSave(showToast = true) {
        setIsSaving(true);
        try {
            const resolvedSignature = await resolveSignatureForSave();
            const payloadToSave = {
                ...buildPayload(),
                signature_image_url: resolvedSignature,
            };
            const updated = await updateMusicianProfile(payloadToSave);
            setProfile(updated);
            setSignatureImageUrl(updated.signature_image_url);
            setSavedPayloadSnapshot(JSON.stringify(payloadToSave));
            await refresh();
            const statusData = await refreshValidation();
            if (showToast) {
                if (updated.status === "published") {
                    addToast({
                        title: "Cambios guardados",
                        description: "Tu perfil está activo y visible en el directorio.",
                        color: "success",
                    });
                } else {
                    addToast({
                        title: "Cambios guardados",
                        description: statusData.can_submit
                            ? "Listo. Ya tienes todos los campos obligatorios completos."
                            : "Guardado. Completa los campos obligatorios pendientes para activar tu perfil automáticamente.",
                        color: statusData.can_submit ? "success" : "warning",
                    });
                }
            }
            return true;
        } catch (error) {
            addToast({
                title: "Error al guardar",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
            return false;
        } finally {
            setIsSaving(false);
        }
    }

    async function handleSubmitProfile() {
        setIsSubmitting(true);
        try {
            // Guarda el cambio actual y valida contra el estado persistido.
            const saved = await handleSave(false);
            if (!saved) return;

            const statusData = await refreshValidation();
            if (!statusData.can_submit) {
                const missing = collectMissingFieldLabels(statusData.steps);
                addToast({
                    title: "Campos obligatorios incompletos",
                    description:
                        missing.length > 0
                            ? `Debes completar: ${missing.join(", ")}.`
                            : "Revisa los campos obligatorios pendientes antes de enviar.",
                    color: "warning",
                });
                return;
            }

            const updated = await submitMusicianProfile();
            setProfile(updated);
            await refresh();
            await refreshValidation();
            addToast({
                title: "Perfil enviado a revisión",
                description:
                    "Nuestro equipo validará tus datos y te notificará por correo y en la app apenas quede publicado.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo enviar",
                description:
                    error instanceof Error
                        ? error.message
                        : "Verifica que todos los campos obligatorios estén completos.",
                color: "danger",
            });
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleGeneratePdf() {
        setIsGeneratingPdf(true);
        try {
            const saved = await handleSave(false);
            if (!saved) return;
            const result = await generateMusicianContractPdf();
            setProfile((current) =>
                current ? { ...current, contract_pdf_url: result.contract_pdf_url } : current,
            );
            addToast({
                title: "PDF generado",
                description: "Tu contrato PDF fue generado correctamente.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "Error al generar PDF",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsGeneratingPdf(false);
        }
    }

    async function handleAddAvailability() {
        const dayOfWeek = Number(availabilityDay);

        if (availabilityEnd <= availabilityStart) {
            addToast({
                title: "Horario inválido",
                description: "La hora de fin debe ser mayor que la hora de inicio.",
                color: "warning",
            });
            return;
        }

        const overlap = findOverlappingSlot(
            availability,
            dayOfWeek,
            availabilityStart,
            availabilityEnd,
        );
        if (overlap) {
            addToast({
                title: "Horario repetido",
                description: `Ya tienes disponibilidad los ${dayLabels[dayOfWeek]} de ${overlap.start_time.slice(0, 5)} a ${overlap.end_time.slice(0, 5)} que se cruza con este horario.`,
                color: "warning",
            });
            return;
        }

        try {
            const created = await createAvailability({
                day_of_week: dayOfWeek,
                start_time: availabilityStart,
                end_time: availabilityEnd,
            });
            setAvailability((current) => [...current, created]);
            await refreshValidation();
        } catch (error) {
            addToast({
                title: "Error",
                description:
                    error instanceof Error
                        ? error.message
                        : "No se pudo agregar la disponibilidad.",
                color: "danger",
            });
        }
    }

    async function handleDeleteAvailability(id: string) {
        await deleteAvailability(id);
        setAvailability((current) => current.filter((item) => item.id !== id));
        await refreshValidation();
    }

    async function handleUploadMediaFiles(files: File[]) {
        if (files.length === 0) return;
        const { uploadFile } = await import("@/lib/uploads");
        const uploaded: MusicianMediaOut[] = [];
        let orderIndex = media.length;
        let failedCount = 0;
        let lastErrorMessage = "";

        for (const file of files) {
            try {
                const url = await uploadFile(file);
                const created = await createMedia({
                    type: "image",
                    url,
                    order_index: orderIndex,
                });
                uploaded.push(created);
                orderIndex += 1;
            } catch (err) {
                failedCount += 1;
                if (err instanceof Error) lastErrorMessage = err.message;
            }
        }

        if (uploaded.length > 0) {
            setMedia((current) => [...current, ...uploaded]);
            await refreshProfileState();
        }

        if (failedCount === 0 && uploaded.length > 0) {
            addToast({
                title: uploaded.length > 1 ? "Fotos cargadas" : "Foto cargada",
                description: `Se ${uploaded.length > 1 ? "agregaron" : "agregó"} ${uploaded.length} ${uploaded.length > 1 ? "imágenes" : "imagen"} a tu galería.`,
                color: "success",
            });
        } else if (failedCount > 0) {
            addToast({
                title: uploaded.length > 0 ? "Algunas imágenes no se pudieron subir" : "Error al subir imágenes",
                description:
                    uploaded.length > 0
                        ? `${uploaded.length} de ${files.length} imágenes se cargaron correctamente.`
                        : lastErrorMessage || "No se pudo cargar la imagen seleccionada.",
                color: uploaded.length > 0 ? "warning" : "danger",
            });
        }
    }

    function handleAddVideoUrl() {
        const normalized = normalizeUrl(videoDraft);
        if (!isSupportedVideoUrl(normalized)) {
            addToast({
                title: "URL no válida",
                description: "Usa un enlace de YouTube o Vimeo.",
                color: "warning",
            });
            return;
        }
        if (videoUrls.includes(normalized)) {
            addToast({
                title: "Video duplicado",
                description: "Ese enlace ya está en tu lista.",
                color: "warning",
            });
            return;
        }
        setVideoUrls((current) => [...current, normalized]);
        if (!showreelVideoUrl && videoUrls.length === 0) {
            setShowreelVideoUrl(normalized);
        }
        setVideoDraft("");
    }

    function renderStepContent() {
        switch (currentStepDef.key) {
            case "identity":
                return (
                    <div className="flex flex-col gap-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="Nombre de usuario"
                                placeholder="Ej. grupo-aurora-oficial"
                                description={usernameCheck ? usernameCheck.message : "Identificador único para tu URL pública."}
                                color={usernameCheck ? (usernameCheck.available ? "success" : "danger") : "default"}
                                errorMessage={usernameCheck && !usernameCheck.available ? usernameCheck.message : undefined}
                                value={username}
                                onValueChange={(val) => {
                                    const nextVal = val.toLowerCase().replace(/\s+/g, "-");
                                    setUsername(nextVal);
                                    if (!nextVal || nextVal === user?.username) {
                                        setUsernameCheck(null);
                                    }
                                }}
                                variant="bordered"
                                isRequired
                            />
                            <Input
                                label="Nombre completo"
                                placeholder="Ej. Juan Pérez González"
                                description="Nombre y apellidos del titular o representante legal."
                                value={fullname}
                                onValueChange={setFullname}
                                variant="bordered"
                                isRequired
                            />
                        </div>
                        <Input
                            label="Nombre artístico"
                            placeholder="Ej. Grupo Musical Aurora"
                            description="Es el nombre que verán los contratistas en tu perfil público."
                            value={stageName}
                            onValueChange={setStageName}
                            variant="bordered"
                            isRequired
                        />
                        <Textarea
                            label="Biografía"
                            placeholder="Cuéntanos tu experiencia, estilo y qué te hace único..."
                            description="Mínimo 40 caracteres. Sé claro y cercano."
                            value={bio}
                            onValueChange={setBio}
                            variant="bordered"
                            minRows={5}
                        />
                        <FileUploadField
                            label="Foto de perfil"
                            value={profileImageUrl}
                            onChange={setProfileImageUrl}
                            accept="image/jpeg,image/png,image/webp"
                            helperText="Usa una foto nítida, preferiblemente en horizontal."
                        />
                    </div>
                );

            case "specialty":
                return (
                    <div className="flex flex-col gap-6">
                        <ChipListInput
                            label="Géneros musicales"
                            values={genres}
                            onChange={setGenres}
                            placeholder="Ej. Cumbia, Salsa, Rock"
                        />
                        <ChipListInput
                            label="Instrumentos"
                            values={instruments}
                            onChange={setInstruments}
                            placeholder="Ej. Guitarra, Voz, Trompeta"
                            suggestions={INSTRUMENT_SUGGESTIONS}
                        />
                        <Select
                            label="Tipo de disponibilidad"
                            description="Indica cómo prefieres cotizar tus servicios. En tu perfil solo se mostrará lo seleccionado."
                            selectedKeys={[availabilityType]}
                            onSelectionChange={(keys) => {
                                const value = Array.from(keys)[0] as AvailabilityType;
                                if (!value) return;
                                setAvailabilityType(value);
                                if (value === "hourly") setPricePerEvent("");
                                if (value === "per_event") setPricePerHour("");
                            }}
                            variant="bordered"
                        >
                            <SelectItem key="hourly">Por hora</SelectItem>
                            <SelectItem key="per_event">Por evento</SelectItem>
                            <SelectItem key="both">Ambos</SelectItem>
                        </Select>
                    </div>
                );

            case "location_pricing":
                return (
                    <div className="flex flex-col gap-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="Ciudad"
                                placeholder="Ej. Lima, Ayacucho, Arequipa"
                                value={locationCity}
                                onValueChange={setLocationCity}
                                variant="bordered"
                            />
                            <Input
                                label="Zona / distrito"
                                placeholder="Ej. Miraflores, Huamanga"
                                value={locationZone}
                                onValueChange={setLocationZone}
                                variant="bordered"
                            />
                        </div>
                        <div
                            className={`grid grid-cols-1 gap-4 ${
                                availabilityType === "both" ? "md:grid-cols-2" : ""
                            }`}
                        >
                            {availabilityType === "hourly" ||
                            availabilityType === "both" ? (
                                <Input
                                    label="Precio por hora (S/)"
                                    placeholder="Ej. 350.00"
                                    value={pricePerHour}
                                    onValueChange={setPricePerHour}
                                    variant="bordered"
                                    type="number"
                                    inputMode="decimal"
                                />
                            ) : null}
                            {availabilityType === "per_event" ||
                            availabilityType === "both" ? (
                                <Input
                                    label="Precio por evento (S/)"
                                    placeholder="Ej. 850.00"
                                    value={pricePerEvent}
                                    onValueChange={setPricePerEvent}
                                    variant="bordered"
                                    type="number"
                                    inputMode="decimal"
                                />
                            ) : null}
                        </div>
                        <Textarea
                            label="Descripción del portafolio"
                            value={portfolioDescription}
                            onValueChange={setPortfolioDescription}
                            variant="bordered"
                            placeholder="Describe el tipo de eventos en los que sueles participar."
                        />

                        <div className="border-t border-default-200/80 pt-5 mt-2 flex flex-col gap-4">
                            <div className="flex flex-col gap-1">
                                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                                    <Icon
                                        icon="material-symbols:account-balance-wallet"
                                        className="text-primary text-xl"
                                    />
                                    Datos para recibir tus pagos
                                </h3>
                                <p className="text-sm text-default-500">
                                    Configura la cuenta donde Chivapp te transferirá el dinero de tus presentaciones una vez finalizado el evento. Esta información es confidencial.
                                </p>
                            </div>

                            <Select
                                label="Método de cobro preferido"
                                selectedKeys={[payoutMethod]}
                                onSelectionChange={(keys) => {
                                    const val = Array.from(keys)[0]?.toString();
                                    if (val) setPayoutMethod(val);
                                }}
                                variant="bordered"
                            >
                                <SelectItem
                                    key="bank_transfer"
                                    startContent={<Icon icon="material-symbols:account-balance" className="text-lg text-default-600" />}
                                >
                                    Transferencia bancaria / CCI
                                </SelectItem>
                                <SelectItem
                                    key="yape_plin"
                                    startContent={<Icon icon="material-symbols:smartphone" className="text-lg text-default-600" />}
                                >
                                    Billetera móvil (Yape / Plin)
                                </SelectItem>
                                <SelectItem
                                    key="mercadopago"
                                    startContent={<Icon icon="material-symbols:credit-card" className="text-lg text-default-600" />}
                                >
                                    Cuenta Mercado Pago
                                </SelectItem>
                            </Select>

                            {payoutMethod === "bank_transfer" && (
                                <div className="flex flex-col gap-4 p-4 rounded-2xl bg-default-50/50 border border-default-200">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <Input
                                            label="Banco"
                                            placeholder="Ej. BCP, BBVA, Interbank, Scotiabank"
                                            value={payoutBankName}
                                            onValueChange={setPayoutBankName}
                                            variant="bordered"
                                        />
                                        <Input
                                            label="Número de cuenta bancaria"
                                            placeholder="Ej. 193-xxxxxxxx-x-xx"
                                            value={payoutAccountNumber}
                                            onValueChange={setPayoutAccountNumber}
                                            variant="bordered"
                                        />
                                    </div>
                                    <Input
                                        label="Código de Cuenta Interbancario (CCI)"
                                        placeholder="20 dígitos (ej. 002193xxxxxxxxxxxxxx)"
                                        value={payoutCci}
                                        onValueChange={setPayoutCci}
                                        variant="bordered"
                                        description="Recomendado para transferencias inmediatas desde cualquier entidad."
                                    />
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <Input
                                            label="Nombre del titular de la cuenta"
                                            placeholder="Nombre completo o razón social"
                                            value={payoutBeneficiaryName}
                                            onValueChange={setPayoutBeneficiaryName}
                                            variant="bordered"
                                        />
                                        <Input
                                            label="DNI o RUC del titular"
                                            placeholder="Ej. 72345678 o 20601234567"
                                            value={payoutBeneficiaryDocument}
                                            onValueChange={setPayoutBeneficiaryDocument}
                                            variant="bordered"
                                        />
                                    </div>
                                </div>
                            )}

                            {payoutMethod === "yape_plin" && (
                                <div className="flex flex-col gap-4 p-4 rounded-2xl bg-default-50/50 border border-default-200">
                                    <Input
                                        label="Número de celular registrado en Yape / Plin"
                                        placeholder="Ej. 987 654 321"
                                        value={payoutPhone}
                                        onValueChange={setPayoutPhone}
                                        variant="bordered"
                                        type="tel"
                                        maxLength={15}
                                        startContent={<span className="text-default-400 text-sm font-semibold">+51</span>}
                                    />
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <Input
                                            label="Nombre del titular en Yape / Plin"
                                            placeholder="Ej. Juan Pérez (tal como aparece registrado)"
                                            value={payoutBeneficiaryName}
                                            onValueChange={setPayoutBeneficiaryName}
                                            variant="bordered"
                                        />
                                        <Input
                                            label="DNI del titular"
                                            placeholder="Ej. 72345678"
                                            value={payoutBeneficiaryDocument}
                                            onValueChange={setPayoutBeneficiaryDocument}
                                            variant="bordered"
                                        />
                                    </div>
                                </div>
                            )}

                            {payoutMethod === "mercadopago" && (
                                <div className="flex flex-col gap-4 p-4 rounded-2xl bg-default-50/50 border border-default-200">
                                    <Input
                                        label="Correo electrónico de Mercado Pago"
                                        placeholder="Ej. usuario@correo.com"
                                        value={payoutMpEmail}
                                        onValueChange={setPayoutMpEmail}
                                        variant="bordered"
                                        type="email"
                                    />
                                    <Input
                                        label="Nombre del titular de la cuenta"
                                        placeholder="Ej. Juan Pérez (registrado en Mercado Pago)"
                                        value={payoutBeneficiaryName}
                                        onValueChange={setPayoutBeneficiaryName}
                                        variant="bordered"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                );


            case "repertoire":
                return (
                    <RepertoireListInput
                        values={repertoire}
                        onChange={setRepertoire}
                    />
                );

            case "media":
                return (
                    <div className="flex flex-col gap-6">
                        <div>
                            <p className="text-sm font-medium mb-3">Galería de fotos</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {media
                                    .filter((item) => item.type === "image")
                                    .map((item) => (
                                        <div
                                            key={item.id}
                                            className="rounded-2xl border border-default-200 overflow-hidden"
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={resolveUploadUrl(item.url) ?? item.url}
                                                alt="Foto del portafolio"
                                                className="h-44 w-full object-cover"
                                            />
                                            <div className="p-3">
                                                <Button
                                                    size="sm"
                                                    color="danger"
                                                    variant="flat"
                                                    onPress={async () => {
                                                        await deleteMedia(item.id);
                                                        setMedia((current) =>
                                                            current.filter(
                                                                (entry) => entry.id !== item.id,
                                                            ),
                                                        );
                                                        await refreshProfileState();
                                                    }}
                                                >
                                                    Eliminar
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                            </div>
                            <Button
                                className="mt-4"
                                variant="flat"
                                startContent={
                                    <Icon icon="material-symbols:add-photo-alternate" width={20} />
                                }
                                onPress={() => {
                                    const input = document.createElement("input");
                                    input.type = "file";
                                    input.accept = "image/jpeg,image/png,image/webp";
                                    input.multiple = true;
                                    input.onchange = async () => {
                                        const files = input.files ? Array.from(input.files) : [];
                                        if (files.length > 0) await handleUploadMediaFiles(files);
                                    };
                                    input.click();
                                }}
                            >
                                Subir fotos
                            </Button>
                            <p className="text-xs text-default-400 mt-2">
                                Puedes seleccionar varias imágenes a la vez.
                            </p>
                        </div>

                        <div className="border-t border-default-200 pt-6">
                            <p className="text-sm font-medium mb-1">Videos (YouTube / Vimeo)</p>
                            <p className="text-xs text-default-500 mb-4">
                                Pega enlaces de YouTube o Vimeo. Marca cuál aparece en la vista
                                principal del perfil (showreel). El resto se muestra en Studio &amp;
                                Live Portafolio.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2">
                                <Input
                                    aria-label="Enlace de video de YouTube o Vimeo"
                                    placeholder="https://www.youtube.com/watch?v=..."
                                    value={videoDraft}
                                    onValueChange={setVideoDraft}
                                    variant="bordered"
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            event.preventDefault();
                                            handleAddVideoUrl();
                                        }
                                    }}
                                />
                                <Button color="primary" variant="flat" onPress={handleAddVideoUrl}>
                                    Agregar video
                                </Button>
                            </div>
                            <div className="mt-4 flex flex-col gap-3">
                                {videoUrls.map((url, index) => {
                                    const embedUrl = getVideoEmbedUrl(url);
                                    const thumb = getYoutubeThumbnailUrl(url);
                                    const isShowreel =
                                        showreelVideoUrl === url ||
                                        (!showreelVideoUrl && index === 0);
                                    return (
                                        <div
                                            key={url}
                                            className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-3 rounded-2xl border p-3 ${
                                                isShowreel
                                                    ? "border-primary/50 bg-primary/5"
                                                    : "border-default-200"
                                            }`}
                                        >
                                            {embedUrl ? (
                                                <div className="h-28 w-full sm:w-44 rounded-lg overflow-hidden bg-default-900 shrink-0">
                                                    <iframe
                                                        src={embedUrl}
                                                        title="Vista previa del video"
                                                        className="h-full w-full"
                                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                                        allowFullScreen
                                                    />
                                                </div>
                                            ) : thumb ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={thumb}
                                                    alt="Miniatura del video"
                                                    className="h-28 w-full sm:w-44 rounded-lg object-cover shrink-0"
                                                />
                                            ) : (
                                                <div className="h-28 w-full sm:w-44 rounded-lg bg-default-100 flex items-center justify-center shrink-0">
                                                    <Icon
                                                        icon="material-symbols:play-circle"
                                                        width={28}
                                                    />
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                                    <Chip size="sm" variant="flat">
                                                        {getVideoPlatformLabel(url)}
                                                    </Chip>
                                                    {isShowreel ? (
                                                        <Chip size="sm" color="primary" variant="flat">
                                                            Vista principal
                                                        </Chip>
                                                    ) : null}
                                                </div>
                                                <p className="text-sm truncate">{url}</p>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                                {!isShowreel ? (
                                                    <Button
                                                        size="sm"
                                                        variant="flat"
                                                        color="primary"
                                                        onPress={() => setShowreelVideoUrl(url)}
                                                    >
                                                        Usar en vista principal
                                                    </Button>
                                                ) : null}
                                                <Button
                                                    isIconOnly
                                                    aria-label="Eliminar video"
                                                    size="sm"
                                                    variant="light"
                                                    color="danger"
                                                    onPress={() => {
                                                        setVideoUrls((current) =>
                                                            current.filter((item) => item !== url),
                                                        );
                                                        setShowreelVideoUrl((current) =>
                                                            current === url ? null : current,
                                                        );
                                                    }}
                                                >
                                                    <Icon icon="material-symbols:delete" width={20} />
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                );

            case "social":
                return (
                    <div className="flex flex-col gap-4">
                        <p className="text-sm text-default-500">
                            Agrega al menos una red social o sitio web para que los contratistas
                            puedan conocerte mejor.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {SOCIAL_FIELDS.map((field) => {
                            const valueMap = {
                                instagram_url: instagramUrl,
                                facebook_url: facebookUrl,
                                tiktok_url: tiktokUrl,
                                youtube_channel_url: youtubeChannelUrl,
                                spotify_url: spotifyUrl,
                                website_url: websiteUrl,
                            };
                            const setters = {
                                instagram_url: setInstagramUrl,
                                facebook_url: setFacebookUrl,
                                tiktok_url: setTiktokUrl,
                                youtube_channel_url: setYoutubeChannelUrl,
                                spotify_url: setSpotifyUrl,
                                website_url: setWebsiteUrl,
                            };
                            const value = valueMap[field.key];
                            const setValue = setters[field.key];
                            const isInvalid = value.trim().length > 0 && !isValidSocialUrl(value);

                            return (
                                <Input
                                    key={field.key}
                                    label={field.label}
                                    placeholder={field.placeholder}
                                    value={value}
                                    onValueChange={setValue}
                                    variant="bordered"
                                    isInvalid={isInvalid}
                                    errorMessage={
                                        isInvalid ? "Ingresa una URL válida" : undefined
                                    }
                                    startContent={
                                        <Icon icon={field.icon} width={20} className="text-default-400" />
                                    }
                                />
                            );
                        })}
                        </div>
                    </div>
                );

            case "availability":
                return (
                    <div className="flex flex-col gap-4">
                        <p className="text-sm text-default-500">
                            Estos horarios definen qué días y franjas verá el contratista
                            en el calendario al solicitar una reserva. Si solo agregas un
                            día (por ejemplo sábado), solo ese día quedará seleccionable.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <Select
                                label="Día"
                                selectedKeys={[availabilityDay]}
                                onSelectionChange={(keys) => {
                                    const value = Array.from(keys)[0]?.toString();
                                    if (value) setAvailabilityDay(value);
                                }}
                                variant="bordered"
                            >
                                {dayLabels.map((label, index) => (
                                    <SelectItem key={String(index)}>{label}</SelectItem>
                                ))}
                            </Select>
                            <Input
                                label="Inicio"
                                type="time"
                                value={availabilityStart}
                                onValueChange={setAvailabilityStart}
                                variant="bordered"
                            />
                            <Input
                                label="Fin"
                                type="time"
                                value={availabilityEnd}
                                onValueChange={setAvailabilityEnd}
                                variant="bordered"
                            />
                            <div className="flex items-end">
                                <Button color="primary" onPress={handleAddAvailability}>
                                    Agregar horario
                                </Button>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2">
                            {availability.map((slot) => (
                                <div
                                    key={slot.id}
                                    className="flex items-center justify-between rounded-2xl border border-default-200 px-4 py-3"
                                >
                                    <span className="text-sm">
                                        {dayLabels[slot.day_of_week]} · {slot.start_time} -{" "}
                                        {slot.end_time}
                                    </span>
                                    <Button
                                        size="sm"
                                        variant="light"
                                        color="danger"
                                        onPress={() => handleDeleteAvailability(slot.id)}
                                    >
                                        Eliminar
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                );

            case "documents":
                return (
                    <FileUploadField
                        label="Foto de documento de identidad"
                        privateUpload
                        value={idDocumentUrl}
                        onChange={setIdDocumentUrl}
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        helperText="Sube una foto clara de tu DNI, CE o pasaporte."
                    />
                );

            case "contract":
                return (
                    <div className="flex flex-col gap-6">
                        <ContractDesigner
                            variant="musician"
                            title={contractTitle}
                            body={contractBody}
                            resetKey={profile?.updated_at ?? profile?.id ?? "new"}
                            stageName={stageName}
                            artistEmail={user?.email ?? ""}
                            artistPhone={user?.phone ?? null}
                            pricePerHour={pricePerHour}
                            pricePerEvent={pricePerEvent}
                            pdfUrl={profile?.contract_pdf_url ?? null}
                            isGeneratingPdf={isGeneratingPdf}
                            onTitleChange={setContractTitle}
                            onBodyChange={setContractBody}
                            onGeneratePdf={handleGeneratePdf}
                        />
                        <div className="rounded-2xl border border-default-200 bg-default-50/60 p-4 flex flex-col gap-4">
                            <div>
                                <h3 className="font-semibold text-foreground">
                                    Tu firma digital
                                </h3>
                                <p className="text-sm text-default-500 mt-1">
                                    Esta firma se insertará automáticamente en el PDF de
                                    cada contrata que generes (lado del artista).
                                </p>
                            </div>
                            {signatureImageUrl && !signatureDataUrl ? (
                                <div className="flex flex-col gap-3">
                                    <div className="overflow-hidden rounded-2xl border border-default-200 bg-content1 p-4 max-w-md">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={
                                                resolveUploadUrl(signatureImageUrl) ||
                                                signatureImageUrl
                                            }
                                            alt="Firma del músico"
                                            className="max-h-28 w-full object-contain"
                                        />
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="flat"
                                        radius="lg"
                                        className="w-fit"
                                        onPress={() => {
                                            setSignatureImageUrl(null);
                                            setSignatureDataUrl(null);
                                        }}
                                    >
                                        Cambiar firma
                                    </Button>
                                </div>
                            ) : (
                                <SignaturePad
                                    value={signatureDataUrl}
                                    onChange={setSignatureDataUrl}
                                    label="Dibuja tu firma"
                                    helperText="Usa el mouse o el dedo. Se guardará con tu plantilla de contrato."
                                />
                            )}
                        </div>
                    </div>
                );

            default:
                return null;
        }
    }

    if (isLoading) {
        return (
            <div className="w-full">
                <div className="h-96 rounded-4xl bg-content1 border border-default-200 animate-pulse" />
            </div>
        );
    }

    if (loadError || !displayValidation) {
        return (
            <div className="w-full">
                <Card className="border border-default-200/70 shadow-soft">
                    <CardBody className="gap-4 p-6">
                        <h1 className="text-2xl font-bold">Completa tu perfil de músico</h1>
                        <p className="text-default-500">
                            {loadError ?? "No se pudo cargar la información de tu perfil."}
                        </p>
                        <Button color="primary" onPress={loadData}>
                            Reintentar
                        </Button>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const isWizardSection =
        activeSectionId !== "show" &&
        activeSectionId !== "integrations" &&
        activeSectionId !== "security";
    const showPhonePreview = PUBLIC_PREVIEW_SECTIONS.has(activeSectionId);
    const isDirty =
        isWizardSection &&
        savedPayloadSnapshot !== null &&
        (JSON.stringify(buildPayload()) !== savedPayloadSnapshot || Boolean(signatureDataUrl));

    const currentValidationStep = isWizardSection
        ? displayValidation.steps.find((step) => step.key === currentStepDef.key)
        : null;
    const isCurrentStepRequired =
        isWizardSection &&
        currentValidationStep?.required !== false &&
        currentStepDef.required !== false;
    const canSubmitNow =
        profile?.status !== "published" &&
        displayValidation.can_submit &&
        displayValidation.status !== "pending_review";

    const stepBadgeFor = (key: WizardStepKey): "suggested" | "pending" | null => {
        if (key === "availability") {
            return availability.length === 0 ? "suggested" : null;
        }
        const def = WIZARD_STEPS.find((s) => s.key === key);
        const match = displayValidation.steps.find((s) => s.key === key);
        if (def?.required && match && !match.completed) return "pending";
        return null;
    };

    const groups: ProfileSettingsGroup[] = [
        {
            id: "public",
            label: "Perfil público",
            items: [
                { id: "identity", label: "Identidad artística", badge: stepBadgeFor("identity") },
                { id: "specialty", label: "Especialidad", badge: stepBadgeFor("specialty") },
                { id: "show", label: "Tu show" },
                { id: "location_pricing", label: "Ubicación y tarifas", badge: stepBadgeFor("location_pricing") },
                { id: "repertoire", label: "Repertorio" },
                { id: "media", label: "Fotos y videos" },
                { id: "social", label: "Redes sociales" },
                { id: "availability", label: "Disponibilidad", badge: stepBadgeFor("availability") },
            ],
        },
        {
            id: "verification",
            label: "Verificación",
            items: [
                { id: "documents", label: "Documento de identidad", badge: stepBadgeFor("documents") },
                { id: "contract", label: "Contrato", badge: stepBadgeFor("contract") },
            ],
        },
        {
            id: "account",
            label: "Cuenta",
            items: [
                { id: "integrations", label: "Integraciones" },
                { id: "security", label: "Correo y contraseña" },
            ],
        },
    ];

    const statusBadge: ProfileStatusPill =
        profile?.status === "published" && displayValidation.is_public
            ? { label: "Verificado · Público", color: "success" }
            : profile?.status === "published" && !displayValidation.is_public
              ? { label: "Cuenta no verificada", color: "danger" }
              : profile?.status === "pending_review"
                ? { label: "En revisión", color: "warning" }
                : profile?.status === "rejected"
                  ? { label: "Requiere correcciones", color: "danger" }
                  : profile?.status === "draft" && profile.rejection_reason
                    ? { label: "Despublicado", color: "danger" }
                    : { label: "Borrador · Pendiente", color: "warning" };

    // Medidor de calidad del perfil (secciones opcionales de alto impacto para convertir más contrataciones)
    const qualityItems: { key: string; label: string; done: boolean }[] = [
        {
            key: "repertoire",
            label: "Repertorio",
            done: Boolean(displayValidation.steps.find((s) => s.key === "repertoire")?.completed),
        },
        {
            key: "media",
            label: "Fotos y videos",
            done: Boolean(displayValidation.steps.find((s) => s.key === "media")?.completed),
        },
        {
            key: "social",
            label: "Redes sociales",
            done: Boolean(displayValidation.steps.find((s) => s.key === "social")?.completed),
        },
        {
            key: "availability",
            label: "Disponibilidad",
            done: availability.length > 0,
        },
        {
            key: "show",
            label: "Detalles de tu show",
            done: Boolean(
                profile?.details &&
                    Object.keys(profile.details as Record<string, unknown>).length > 0,
            ),
        },
    ];
    const qualityDoneCount = qualityItems.filter((item) => item.done).length;
    const qualityPercent = Math.round(
        ((displayValidation.can_submit ? 50 : 25) + (qualityDoneCount / qualityItems.length) * 50),
    );

    const sectionTitle =
        activeSectionId === "show"
            ? "Tu show"
            : activeSectionId === "integrations"
              ? "Integraciones"
              : activeSectionId === "security"
                ? "Correo y contraseña"
                : currentStepDef.title;
    const sectionDescription =
        activeSectionId === "show"
            ? "Detalles de formato, eventos, duración, equipamiento y condiciones de reserva. Se actualizan al instante."
            : activeSectionId === "integrations"
              ? "Conecta tu Google Calendar, vincula cuentas de acceso rápido y revisa tus agrupaciones."
              : activeSectionId === "security"
                ? "Administra el correo de tu cuenta y tu contraseña de acceso."
                : currentStepDef.description;

    const publicProfileHref = profile?.slug
        ? `/${profile.slug}`
        : profile?.id
          ? `/musicians/${profile.id}`
          : null;

    const previewPhotoSrc = resolveUploadUrl(profileImageUrl);
    const previewDraft: PreviewDraft = {
        profileType: profile?.profile_type === "group" ? "group" : "solo",
        groupSize: profile?.group_size ?? "",
        details: parseDetails(profile?.details),
        name: stageName,
        city: locationCity,
        price: pricePerEvent,
        genres,
        instruments,
        bio,
        photo: previewPhotoSrc && isSafePhotoSrc(previewPhotoSrc) ? previewPhotoSrc : null,
    };
    const previewFocus: PreviewFocus = SECTION_PREVIEW_FOCUS[activeSectionId] ?? null;

    const handleCopyPublicLink = () => {
        if (!publicProfileHref || typeof window === "undefined") return;
        const fullUrl = `${window.location.origin}${publicProfileHref}`;
        void navigator.clipboard.writeText(fullUrl).then(() => {
            addToast({
                title: "Enlace copiado",
                description: fullUrl,
                color: "success",
            });
        });
    };

    function handleSelectSection(nextId: string) {
        const next = nextId as MusicianSectionId;
        if (next === activeSectionId) return;
        if (isDirty) {
            setPendingSectionId(next);
            return;
        }
        setActiveSectionId(next);
        syncSectionUrl(next);
    }

    return (
        <>
            <ConfirmDialog
                isOpen={isRevertConfirmOpen}
                onOpenChange={setIsRevertConfirmOpen}
                title="Volver a perfil básico"
                description="¿Estás seguro de que deseas descartar el perfil Pro y volver a tu perfil básico de integrante?"
                confirmLabel="Volver a perfil básico"
                color="danger"
                isLoading={isSaving}
                onConfirm={async () => {
                    try {
                        setIsSaving(true);
                        await updateMusicianProfile({ is_ensemble_only: true });
                        window.location.reload();
                    } catch {
                        addToast({ title: "Error", description: "No se pudo volver a perfil básico", color: "danger" });
                        setIsSaving(false);
                    }
                }}
            />

            <ConfirmDialog
                isOpen={pendingSectionId !== null}
                onClose={() => setPendingSectionId(null)}
                onConfirm={() => {
                    if (profile) applyProfileData(profile);
                    setSignatureDataUrl(null);
                    if (pendingSectionId) {
                        setActiveSectionId(pendingSectionId);
                        syncSectionUrl(pendingSectionId);
                    }
                    setPendingSectionId(null);
                }}
                title="Tienes cambios sin guardar"
                description="Si cambias de sección ahora, se descartarán los cambios que aún no has guardado."
                confirmLabel="Descartar cambios"
                cancelLabel="Seguir editando"
                color="warning"
            />

            <ProfileSettingsShell
                title="Mi perfil"
                subtitle="Edita lo que ven los contratistas. Los cambios se publican al guardar."
                statusBadge={statusBadge}
                headerAction={
                    <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                        {showPhonePreview ? (
                            <Button
                                size="sm"
                                variant="flat"
                                color="primary"
                                radius="full"
                                className="xl:hidden font-semibold"
                                startContent={
                                    <Icon icon="material-symbols:smartphone" width={16} />
                                }
                                onPress={() => setIsMobilePreviewOpen(true)}
                            >
                                Así te verán
                            </Button>
                        ) : null}
                        {user?.is_ensemble_member && profile?.status === "draft" && !profile?.is_ensemble_only ? (
                            <Button
                                size="sm"
                                variant="bordered"
                                color="danger"
                                radius="full"
                                isLoading={isSaving}
                                onPress={() => setIsRevertConfirmOpen(true)}
                            >
                                Volver a integrante
                            </Button>
                        ) : null}
                        {publicProfileHref && profile?.status === "published" ? (
                            <>
                                <Button
                                    isIconOnly
                                    size="sm"
                                    variant="bordered"
                                    radius="full"
                                    className="border-default-300"
                                    aria-label="Copiar enlace de tu perfil público"
                                    title="Copiar enlace público"
                                    onPress={handleCopyPublicLink}
                                >
                                    <Icon icon="lucide:copy" width={15} />
                                </Button>
                                <Button
                                    as={Link}
                                    href={publicProfileHref}
                                    size="sm"
                                    variant="bordered"
                                    radius="full"
                                    className="font-semibold border-default-300"
                                    startContent={
                                        <Icon icon="material-symbols:visibility-outline" width={16} />
                                    }
                                >
                                    <span className="sm:hidden">Ver público</span>
                                    <span className="hidden sm:inline">Ver perfil público</span>
                                </Button>
                            </>
                        ) : null}
                    </div>
                }
                groups={groups}
                activeSection={activeSectionId}
                onSelectSection={handleSelectSection}
                sectionTitle={sectionTitle}
                sectionDescription={sectionDescription}
                preview={
                    showPhonePreview ? (
                        <ProfilePreview
                            draft={previewDraft}
                            focus={previewFocus}
                            scale={0.68}
                        />
                    ) : undefined
                }
                sectionHeaderExtra={
                    <div className="mt-3 space-y-2.5">
                        {profile?.status === "rejected" && profile.rejection_reason ? (
                            <div className="rounded-2xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger-text">
                                <strong>Motivo de observación:</strong> {profile.rejection_reason}
                            </div>
                        ) : profile?.status === "draft" && profile.rejection_reason ? (
                            <div className="rounded-2xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger-text">
                                <strong>Perfil despublicado:</strong> {profile.rejection_reason}
                            </div>
                        ) : profile?.status === "published" && !displayValidation.is_public ? (
                            <div className="rounded-2xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger-text">
                                <strong>Cuenta no verificada:</strong> tu perfil no aparece en el directorio mientras la verificación de tu cuenta esté removida.
                            </div>
                        ) : null}

                        {isWizardSection && isCurrentStepRequired && currentValidationStep && !currentValidationStep.completed && currentValidationStep.missing.length > 0 ? (
                            <div className="rounded-2xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-warning-text">
                                    Pendiente en esta sección:
                                </span>
                                {currentValidationStep.missing.map((field) => (
                                    <Chip key={field} size="sm" color="warning" variant="flat">
                                        {labelProfileField(field)}
                                    </Chip>
                                ))}
                            </div>
                        ) : null}

                        {qualityPercent < 100 ? (
                            <div className="rounded-2xl border border-default-200/80 bg-default-50/70 px-3.5 py-2.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-foreground">
                                        Calidad del perfil · {qualityPercent}%
                                    </span>
                                    <span className="text-default-500">
                                        Completa los opcionales para recibir más cotizaciones
                                    </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-default-200">
                                    <div
                                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                                        style={{ width: `${qualityPercent}%` }}
                                    />
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {qualityItems
                                        .filter((item) => !item.done)
                                        .map((item) => (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => handleSelectSection(item.key)}
                                                className="inline-flex items-center gap-1 rounded-full border border-default-200 bg-background px-2.5 py-1 text-[11px] font-medium text-default-600 transition-colors hover:border-primary hover:text-primary"
                                            >
                                                <Icon icon="material-symbols:add" width={13} aria-hidden="true" />
                                                {item.label}
                                            </button>
                                        ))}
                                </div>
                            </div>
                        ) : null}
                    </div>
                }
                footer={
                    isWizardSection ? (
                        <>
                            <span className="text-xs text-default-500">
                                {isDirty
                                    ? "Tienes cambios sin guardar."
                                    : "Los cambios se publican al guardar."}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    type="submit"
                                    form="wizard-form"
                                    color="primary"
                                    radius="full"
                                    className="font-bold px-6 shadow-soft"
                                    isLoading={isSaving}
                                    isDisabled={!isDirty || isSubmitting}
                                    startContent={
                                        !isSaving ? (
                                            <Icon icon="material-symbols:save" width={18} />
                                        ) : undefined
                                    }
                                >
                                    Guardar cambios
                                </Button>
                                {canSubmitNow ? (
                                    <Button
                                        color="success"
                                        variant="flat"
                                        radius="full"
                                        className="font-bold px-5"
                                        isLoading={isSubmitting}
                                        onPress={handleSubmitProfile}
                                        startContent={
                                            !isSubmitting ? (
                                                <Icon icon="material-symbols:verified-outline" width={18} />
                                            ) : undefined
                                        }
                                    >
                                        Publicar perfil
                                    </Button>
                                ) : null}
                            </div>
                        </>
                    ) : undefined
                }
            >
                {activeSectionId === "show" ? (
                    <ProfileDetailsCard
                        onSaved={() => {
                            void refreshProfileState();
                        }}
                    />
                ) : activeSectionId === "integrations" ? (
                    <div className="flex flex-col gap-5">
                        <CalendarConnectionCard />
                        <Suspense fallback={null}>
                            <ConnectedAccountsCard />
                        </Suspense>
                        <MyEnsemblesCard />
                    </div>
                ) : activeSectionId === "security" ? (
                    <div className="flex flex-col gap-5">
                        <Input
                            label="Correo electrónico"
                            labelPlacement="outside"
                            value={email || user?.email || ""}
                            variant="bordered"
                            radius="lg"
                            isReadOnly
                            description="Correo vinculado a tu cuenta"
                        />
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl border border-default-200/80 bg-default-50/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-primary/10 text-primary-text shrink-0">
                                    <Icon icon="solar:lock-password-bold-duotone" className="text-2xl" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-foreground">
                                        Contraseña de acceso
                                    </p>
                                    <p className="text-xs text-default-500">
                                        {user?.has_password
                                            ? "Actualiza tu contraseña de acceso en cualquier momento."
                                            : "Crea una contraseña para iniciar sesión también con correo."}
                                    </p>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="flat"
                                color="primary"
                                radius="full"
                                size="sm"
                                className="font-semibold shrink-0 px-4"
                                onPress={() => setIsPasswordModalOpen(true)}
                            >
                                {user?.has_password ? "Cambiar contraseña" : "Crear contraseña"}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Form
                        id="wizard-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            void handleSave();
                        }}
                        validationBehavior="native"
                        className="w-full"
                    >
                        {renderStepContent()}
                    </Form>
                )}
            </ProfileSettingsShell>

            <Modal
                isOpen={isMobilePreviewOpen}
                onOpenChange={setIsMobilePreviewOpen}
                placement="bottom"
                size="lg"
                scrollBehavior="inside"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalHeader className="text-base">Así te verán</ModalHeader>
                    <ModalBody className="pb-6 flex items-center justify-center">
                        <ProfilePreview
                            draft={previewDraft}
                            focus={previewFocus}
                            scale={0.68}
                        />
                    </ModalBody>
                </ModalContent>
            </Modal>

            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
            />
        </>
    );
}
