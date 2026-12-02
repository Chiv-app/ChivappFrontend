"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Input,
    Select,
    SelectItem,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import ConnectedAccountsCard from "@/components/auth/connected-accounts-card";
import FileUploadField from "@/components/ui/file-upload-field";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import ChangePasswordModal from "@/components/profile/change-password-modal";
import ProfileSettingsShell, {
    readInitialSection,
    syncSectionUrl,
    type ProfileSettingsGroup,
    type ProfileStatusPill,
} from "@/components/profile/profile-settings-shell";
import {
    getContractorProfile,
    getContractorProfileStatus,
    submitContractorProfile,
    updateContractorProfile,
} from "@/lib/profiles";
import { useAuth } from "@/contexts/auth-context";
import {
    collectMissingFieldLabels,
    labelProfileField,
} from "@/lib/profile-validation/field-labels";
import { validateContractorForm } from "@/lib/profile-validation/contractor";
import type { ContractorProfileOut, ContractorProfileUpdate, ProfileValidationOut } from "@/types/api";

type ContractorSectionId = "personal" | "documents" | "integrations" | "security";

const VALID_CONTRACTOR_SECTIONS: ContractorSectionId[] = [
    "personal",
    "documents",
    "integrations",
    "security",
];

const CONTRACTOR_SECTION_META: Record<ContractorSectionId, { title: string; description: string }> = {
    personal: {
        title: "Datos personales y ubicación",
        description: "Tu nombre, contacto y dirección para coordinaciones y contratos de reserva.",
    },
    documents: {
        title: "Documento de identidad",
        description: "Confirma tu documento oficial para validar tu cuenta y firmar contratos.",
    },
    integrations: {
        title: "Integraciones",
        description: "Vincula cuentas externas para iniciar sesión más rápido.",
    },
    security: {
        title: "Correo y contraseña",
        description: "Administra el correo registrado y tu contraseña de acceso.",
    },
};

export default function ContractorProfileWizard() {
    const { user, refresh } = useAuth();
    const [profile, setProfile] = useState<ContractorProfileOut | null>(null);
    const [validation, setValidation] = useState<ProfileValidationOut | null>(null);
    const [activeSection, setActiveSection] = useState<ContractorSectionId>(
        () => readInitialSection(VALID_CONTRACTOR_SECTIONS, "personal", "integrations") as ContractorSectionId,
    );
    const [pendingSection, setPendingSection] = useState<ContractorSectionId | null>(null);
    const [savedSnapshot, setSavedSnapshot] = useState<string>("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

    const [fullname, setFullname] = useState("");
    const [username, setUsername] = useState("");
    const [usernameCheck, setUsernameCheck] = useState<{available: boolean, message: string} | null>(null);
    const [, setIsCheckingUsername] = useState(false);
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [documentType, setDocumentType] = useState("DNI");
    const [documentNumber, setDocumentNumber] = useState("");
    const [address, setAddress] = useState("");
    const [city, setCity] = useState("");
    const [bio, setBio] = useState("");
    const [idDocumentUrl, setIdDocumentUrl] = useState<string | null>(null);

    const liveValidation = useMemo(() => {
        if (!validation) return null;
        return validateContractorForm(
            {
                fullname,
                username,
                phone,
                documentType,
                documentNumber,
                address,
                city,
                idDocumentUrl,
            },
            validation.status,
            validation.is_public,
        );
    }, [validation, fullname, username, phone, documentType, documentNumber, address, city, idDocumentUrl]);
    const displayValidation = liveValidation ?? validation;

    function snapshotFromValues(vals: {
        fullname: string;
        username: string;
        phone: string;
        documentType: string;
        documentNumber: string;
        address: string;
        city: string;
        bio: string;
        idDocumentUrl: string | null;
    }) {
        return JSON.stringify(vals);
    }

    const currentSnapshot = useMemo(
        () =>
            snapshotFromValues({
                fullname,
                username,
                phone,
                documentType,
                documentNumber,
                address,
                city,
                bio,
                idDocumentUrl,
            }),
        [fullname, username, phone, documentType, documentNumber, address, city, bio, idDocumentUrl],
    );
    const isDirty = savedSnapshot !== "" && currentSnapshot !== savedSnapshot;

    function applyProfileData(profileData: ContractorProfileOut) {
        const nextFullname = profileData.fullname ?? user?.fullname ?? "";
        const nextUsername = profileData.username ?? user?.username ?? "";
        const nextPhone = profileData.phone ?? user?.phone ?? "";
        const nextEmail = profileData.email ?? user?.email ?? "";
        const nextDocType = profileData.document_type ?? "DNI";
        const nextDocNum = profileData.document_number ?? "";
        const nextAddress = profileData.address ?? "";
        const nextCity = profileData.city ?? "";
        const nextBio = profileData.bio ?? "";
        const nextDocUrl = profileData.id_document_url;

        setFullname(nextFullname);
        setUsername(nextUsername);
        setPhone(nextPhone);
        setEmail(nextEmail);
        setDocumentType(nextDocType);
        setDocumentNumber(nextDocNum);
        setAddress(nextAddress);
        setCity(nextCity);
        setBio(nextBio);
        setIdDocumentUrl(nextDocUrl);
        setSavedSnapshot(
            snapshotFromValues({
                fullname: nextFullname,
                username: nextUsername,
                phone: nextPhone,
                documentType: nextDocType,
                documentNumber: nextDocNum,
                address: nextAddress,
                city: nextCity,
                bio: nextBio,
                idDocumentUrl: nextDocUrl,
            }),
        );
    }

    function buildPayload(): ContractorProfileUpdate {
        return {
            fullname: fullname.trim() || null,
            username: username.trim() || null,
            phone: phone.trim() || null,
            document_type: documentType,
            document_number: documentNumber,
            address,
            city,
            bio,
            id_document_url: idDocumentUrl,
        };
    }

    async function refreshValidation() {
        const statusData = await getContractorProfileStatus();
        setValidation(statusData);
        return statusData;
    }

    async function loadData() {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [profileData, statusData] = await Promise.all([
                getContractorProfile(),
                getContractorProfileStatus(),
            ]);
            setProfile(profileData);
            setValidation(statusData);
            applyProfileData(profileData);
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "No se pudo cargar tu perfil de contratista.";
            setLoadError(message);
            addToast({ title: "Error", description: message, color: "danger" });
        } finally {
            setIsLoading(false);
        }
    }


    useEffect(() => {
        if (!username || username === user?.username) {
            void Promise.resolve().then(() => setUsernameCheck(null));
            return;
        }
        void Promise.resolve().then(() => setIsCheckingUsername(true));
        const timer = setTimeout(async () => {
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

    async function handleSave(showToast = true) {
        setIsSaving(true);
        try {
            const updated = await updateContractorProfile(buildPayload());
            setProfile(updated);
            applyProfileData(updated);
            try {
                await refresh();
            } catch {
                // auth refresh is non-blocking
            }
            const statusData = await refreshValidation();
            if (showToast) {
                if (updated.status === "published") {
                    addToast({
                        title: "Cambios guardados",
                        description: "Tu cuenta de contratista está activa y verificada.",
                        color: "success",
                    });
                } else {
                    addToast({
                        title: "Cambios guardados",
                        description: statusData.can_submit
                            ? "Listo. Ya tienes todos los campos obligatorios completos."
                            : "Guardado. Completa los campos obligatorios pendientes para verificar tu cuenta automáticamente.",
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

            const updated = await submitContractorProfile();
            setProfile(updated);
            applyProfileData(updated);
            try {
                await refresh();
            } catch {
                // auth refresh is non-blocking
            }
            await refreshValidation();
            addToast({
                title: "¡Perfil verificado!",
                description: "Tu perfil de contratista quedó verificado automáticamente.",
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

    function handleSelectSection(nextId: string) {
        const next = nextId as ContractorSectionId;
        if (next === activeSection) return;
        if (isDirty) {
            setPendingSection(next);
            return;
        }
        setActiveSection(next);
        syncSectionUrl(next);
    }

    function renderSectionContent() {
        switch (activeSection) {
            case "personal":
                return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <Input
                            label="Nombre completo"
                            labelPlacement="outside"
                            placeholder="Ej. Juan Pérez Gómez"
                            value={fullname}
                            onValueChange={setFullname}
                            variant="bordered"
                            radius="lg"
                            isRequired
                            description="Nombre de la persona o entidad que realiza las contrataciones"
                        />
                        <Input
                            label="Nombre de usuario (opcional)"
                            labelPlacement="outside"
                            placeholder="Ej. juan-perez"
                            description={usernameCheck ? usernameCheck.message : "Identificador único para tu perfil público."}
                            color={usernameCheck ? (usernameCheck.available ? "success" : "danger") : "default"}
                            errorMessage={usernameCheck && !usernameCheck.available ? usernameCheck.message : undefined}
                            value={username}
                            onValueChange={(val) => {
                                const sanitized = val.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9_-]/g, "");
                                setUsername(sanitized);
                            }}
                            variant="bordered"
                            radius="lg"
                        />
                        <Input
                            label="Teléfono"
                            labelPlacement="outside"
                            placeholder="Ej. +51 999 888 777"
                            value={phone}
                            onValueChange={setPhone}
                            variant="bordered"
                            radius="lg"
                            description="Para coordinaciones de eventos y contacto directo"
                        />
                        <Input
                            label="Ciudad"
                            labelPlacement="outside"
                            placeholder="Ej. Lima"
                            value={city}
                            onValueChange={setCity}
                            variant="bordered"
                            radius="lg"
                            isRequired
                        />
                        <Input
                            label="Dirección"
                            labelPlacement="outside"
                            placeholder="Ej. Av. Principal 123, Miraflores"
                            value={address}
                            onValueChange={setAddress}
                            variant="bordered"
                            radius="lg"
                            isRequired
                            className="md:col-span-2"
                        />
                        <Textarea
                            label="Notas adicionales (opcional)"
                            labelPlacement="outside"
                            placeholder="Ej. Organizador frecuente de eventos familiares y corporativos..."
                            value={bio}
                            onValueChange={setBio}
                            variant="bordered"
                            radius="lg"
                            className="md:col-span-2"
                        />
                    </div>
                );

            case "documents":
                return (
                    <div className="flex flex-col gap-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <Select
                                label="Tipo de documento"
                                labelPlacement="outside"
                                selectedKeys={[documentType]}
                                onSelectionChange={(keys) => {
                                    const value = Array.from(keys)[0]?.toString();
                                    if (value) setDocumentType(value);
                                }}
                                variant="bordered"
                                radius="lg"
                                listboxProps={{
                                    itemClasses: {
                                        base: "rounded-xl data-[hover=true]:bg-primary/10 data-[hover=true]:text-foreground data-[selectable=true]:focus:bg-primary/10 data-[selected=true]:bg-primary/15 data-[selected=true]:text-primary-text data-[selected=true]:font-semibold",
                                    },
                                }}
                            >
                                <SelectItem key="DNI">DNI</SelectItem>
                                <SelectItem key="CE">Carnet de extranjería</SelectItem>
                                <SelectItem key="Pasaporte">Pasaporte</SelectItem>
                            </Select>
                            <Input
                                label="Número de documento"
                                labelPlacement="outside"
                                placeholder="Ej. 71234567"
                                value={documentNumber}
                                onValueChange={setDocumentNumber}
                                variant="bordered"
                                radius="lg"
                                isRequired
                            />
                        </div>
                        <FileUploadField
                            label="Foto de documento de identidad"
                            privateUpload
                            value={idDocumentUrl}
                            onChange={setIdDocumentUrl}
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            helperText="Sube una foto clara de tu DNI, CE o pasaporte."
                        />
                    </div>
                );

            case "integrations":
                return (
                    <Suspense fallback={null}>
                        <ConnectedAccountsCard />
                    </Suspense>
                );

            case "security":
                return (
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
                                    <p className="text-sm font-semibold text-foreground">Contraseña de acceso</p>
                                    <p className="text-xs text-default-500">
                                        {user?.has_password
                                            ? "Puedes actualizar tu contraseña de acceso en cualquier momento."
                                            : "Aún no tienes una contraseña configurada para acceso con correo."}
                                    </p>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="flat"
                                color="primary"
                                radius="full"
                                size="sm"
                                startContent={<Icon icon="solar:pen-new-square-linear" className="text-base" />}
                                onPress={() => setIsPasswordModalOpen(true)}
                                className="shrink-0 font-semibold px-4"
                            >
                                {user?.has_password ? "Cambiar contraseña" : "Crear contraseña"}
                            </Button>
                        </div>
                    </div>
                );
        }
    }

    if (isLoading) {
        return (
            <div className="w-full">
                <div className="h-96 rounded-3xl bg-content1 border border-default-200 animate-pulse" />
            </div>
        );
    }

    if (loadError || !displayValidation) {
        return (
            <div className="w-full">
                <Card className="border border-default-200/70 shadow-soft rounded-3xl">
                    <CardBody className="gap-4 p-6">
                        <h1 className="text-2xl font-bold">Mi perfil</h1>
                        <p className="text-default-500">
                            {loadError ?? "No se pudo cargar la información de tu perfil."}
                        </p>
                        <Button color="primary" radius="full" onPress={loadData}>
                            Reintentar
                        </Button>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const personalStep = displayValidation.steps.find((s) => s.key === "personal");
    const documentsStep = displayValidation.steps.find((s) => s.key === "documents");
    const currentValidationStep =
        activeSection === "personal"
            ? personalStep
            : activeSection === "documents"
              ? documentsStep
              : null;

    const statusBadge: ProfileStatusPill =
        profile?.status === "published"
            ? { label: "Verificado · Activo", color: "success" }
            : profile?.status === "pending_review"
              ? { label: "En revisión", color: "warning" }
              : profile?.status === "rejected"
                ? { label: "Requiere correcciones", color: "danger" }
                : { label: "Pendiente de verificar", color: "warning" };

    const groups: ProfileSettingsGroup[] = [
        {
            id: "profile",
            label: "Mi perfil",
            items: [
                {
                    id: "personal",
                    label: "Datos y ubicación",
                    badge: personalStep?.completed ? null : "pending",
                },
            ],
        },
        {
            id: "verification",
            label: "Verificación",
            items: [
                {
                    id: "documents",
                    label: "Documento de identidad",
                    badge: documentsStep?.completed ? null : "pending",
                },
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

    const isEditableSection = activeSection === "personal" || activeSection === "documents";
    const meta = CONTRACTOR_SECTION_META[activeSection];
    const canSubmitNow =
        profile?.status !== "published" &&
        displayValidation.can_submit &&
        displayValidation.status !== "pending_review";

    return (
        <>
            <ConfirmDialog
                isOpen={pendingSection !== null}
                onClose={() => setPendingSection(null)}
                onConfirm={() => {
                    if (profile) applyProfileData(profile);
                    if (pendingSection) {
                        setActiveSection(pendingSection);
                        syncSectionUrl(pendingSection);
                    }
                    setPendingSection(null);
                }}
                title="Tienes cambios sin guardar"
                description="Si cambias de sección ahora, se descartarán los cambios que aún no has guardado."
                confirmLabel="Descartar cambios"
                cancelLabel="Seguir editando"
                color="warning"
            />

            <ProfileSettingsShell
                title="Mi perfil"
                subtitle="Administra tus datos personales, tu verificación y la seguridad de tu cuenta."
                statusBadge={statusBadge}
                headerAction={
                    profile?.status === "published" && profile.id ? (
                        <Button
                            as={Link}
                            href={`/contractors/${profile.id}`}
                            size="sm"
                            variant="bordered"
                            radius="full"
                            className="font-semibold border-default-300"
                            startContent={
                                <Icon icon="material-symbols:visibility-outline" width={16} />
                            }
                        >
                            Ver perfil público
                        </Button>
                    ) : null
                }
                groups={groups}
                activeSection={activeSection}
                onSelectSection={handleSelectSection}
                sectionTitle={meta.title}
                sectionDescription={meta.description}
                sectionHeaderExtra={
                    profile?.status === "rejected" && profile.rejection_reason ? (
                        <div className="mt-3 rounded-2xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger-text">
                            <strong>Motivo de observación:</strong> {profile.rejection_reason}
                        </div>
                    ) : currentValidationStep && !currentValidationStep.completed && currentValidationStep.missing.length > 0 ? (
                        <div className="mt-3 rounded-2xl border border-warning/35 bg-warning/10 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-warning-text">
                                Pendiente en esta sección:
                            </span>
                            {currentValidationStep.missing.map((field) => (
                                <Chip key={field} size="sm" color="warning" variant="flat">
                                    {labelProfileField(field)}
                                </Chip>
                            ))}
                        </div>
                    ) : null
                }
                footer={
                    isEditableSection ? (
                        <>
                            <span className="text-xs text-default-500">
                                {isDirty
                                    ? "Tienes cambios sin guardar."
                                    : "Los cambios se aplican al guardar."}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button
                                    color="primary"
                                    radius="full"
                                    className="font-bold px-6 shadow-soft"
                                    isLoading={isSaving}
                                    isDisabled={!isDirty || isSubmitting}
                                    onPress={() => void handleSave()}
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
                                        onPress={() => void handleSubmitProfile()}
                                        startContent={
                                            !isSubmitting ? (
                                                <Icon icon="material-symbols:verified-outline" width={18} />
                                            ) : undefined
                                        }
                                    >
                                        Verificar perfil
                                    </Button>
                                ) : null}
                            </div>
                        </>
                    ) : undefined
                }
            >
                {renderSectionContent()}
            </ProfileSettingsShell>

            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
            />
        </>
    );
}
