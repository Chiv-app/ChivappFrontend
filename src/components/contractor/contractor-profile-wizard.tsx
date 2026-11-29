"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Button,
    Card,
    CardBody,
    CardHeader,
    Chip,
    Input,
    Select,
    SelectItem,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import FileUploadField from "@/components/ui/file-upload-field";
import ContractorVerifiedPreview from "@/components/contractor/contractor-verified-preview";
import ChangePasswordModal from "@/components/profile/change-password-modal";
import ContractorProfileWizardStepper from "@/components/contractor/profile-wizard/profile-wizard-stepper";
import {
    CONTRACTOR_WIZARD_STEPS,
    getInitialStepIndex,
} from "@/components/contractor/profile-wizard/constants";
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

export default function ContractorProfileWizard() {
    const { user, refresh } = useAuth();
    const [profile, setProfile] = useState<ContractorProfileOut | null>(null);
    const [validation, setValidation] = useState<ProfileValidationOut | null>(null);
    const [isEditingVerified, setIsEditingVerified] = useState(false);
    const [activeStep, setActiveStep] = useState(0);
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

    const currentStepDef = CONTRACTOR_WIZARD_STEPS[activeStep];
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

    function applyProfileData(profileData: ContractorProfileOut) {
        setFullname(profileData.fullname ?? user?.fullname ?? "");
        setUsername(profileData.username ?? user?.username ?? "");
        setPhone(profileData.phone ?? user?.phone ?? "");
        setEmail(profileData.email ?? user?.email ?? "");
        setDocumentType(profileData.document_type ?? "DNI");
        setDocumentNumber(profileData.document_number ?? "");
        setAddress(profileData.address ?? "");
        setCity(profileData.city ?? "");
        setBio(profileData.bio ?? "");
        setIdDocumentUrl(profileData.id_document_url);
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
            setActiveStep(getInitialStepIndex(statusData.steps));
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
        const wasPublished = profile?.status === "published";
        setIsSaving(true);
        try {
            const updated = await updateContractorProfile(buildPayload());
            setProfile(updated);
            try {
                await refresh();
            } catch {
                // auth refresh is non-blocking
            }
            const statusData = await refreshValidation();
            if (wasPublished && updated.status === "draft") {
                setIsEditingVerified(true);
            }
            if (showToast) {
                if (updated.status === "published") {
                    addToast({
                        title: "¡Perfil verificado!",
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

    async function handleNext() {
        const saved = await handleSave(false);
        if (!saved) return;
        if (activeStep < CONTRACTOR_WIZARD_STEPS.length - 1) {
            setActiveStep((current) => current + 1);
            addToast({
                title: "Paso guardado",
                description: `Continúa con "${CONTRACTOR_WIZARD_STEPS[activeStep + 1].title}".`,
                color: "success",
            });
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
                            ? `No hace falta recorrer todos los pasos, pero debes completar: ${missing.join(", ")}.`
                            : "Revisa los campos obligatorios pendientes antes de enviar.",
                    color: "warning",
                });
                return;
            }

            const updated = await submitContractorProfile();
            setProfile(updated);
            try {
                await refresh();
            } catch {
                // auth refresh is non-blocking
            }
            await refreshValidation();
            setIsEditingVerified(false);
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

    function renderStepContent() {
        switch (currentStepDef.key) {
            case "personal":
                return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                            label="Correo electrónico"
                            labelPlacement="outside"
                            value={email || user?.email || ""}
                            variant="bordered"
                            radius="lg"
                            isReadOnly
                            description="Correo vinculado a tu cuenta"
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
                        <div className="md:col-span-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-default-200/80 bg-default-50/50 mt-1">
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
                                size="sm"
                                startContent={<Icon icon="solar:pen-new-square-linear" className="text-base" />}
                                onPress={() => setIsPasswordModalOpen(true)}
                                className="shrink-0"
                            >
                                {user?.has_password ? "Cambiar contraseña" : "Crear contraseña"}
                            </Button>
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
                        <h1 className="text-2xl font-bold">Verificación de contratista</h1>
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

    const showVerifiedPreview =
        profile?.status === "published" &&
        displayValidation.is_public &&
        !isEditingVerified;

    if (showVerifiedPreview && profile) {
        return (
            <ContractorVerifiedPreview
                profile={profile}
                fullname={user?.fullname}
                email={user?.email}
                onEdit={() => {
                    setActiveStep(0);
                    setIsEditingVerified(true);
                }}
            />
        );
    }

    const currentValidationStep = displayValidation.steps.find(
        (step) => step.key === currentStepDef.key,
    );
    const isCurrentStepComplete = currentValidationStep?.completed ?? false;
    const isLastStep = activeStep === CONTRACTOR_WIZARD_STEPS.length - 1;
    const isEditMode =
        isEditingVerified ||
        profile?.status === "rejected" ||
        profile?.status === "published" ||
        Boolean(profile?.submitted_at) ||
        Boolean(profile?.published_at);
    const canReturnToPreview =
        isEditingVerified && profile?.status === "published" && activeStep === 0;
    const canShowSubmit = isEditMode || isLastStep;
    const submitDisabled = displayValidation.status === "pending_review";
    const canSubmitNow =
        displayValidation.can_submit && displayValidation.status !== "pending_review";

    const timelineHeading =
        profile?.status === "pending_review"
            ? "Perfil en revisión"
            : isEditMode
              ? "Edita tu perfil"
              : "Completa tu perfil paso a paso";
    const timelineSubtitle =
        profile?.status === "pending_review"
            ? "Un administrador está revisando tu información."
            : isEditMode
              ? "Modifica lo que necesites; tu perfil se mantiene verificado mientras tenga los campos obligatorios."
              : "Completa tus datos e identidad para verificar tu cuenta automáticamente y habilitar reservas.";
    const timelineBadge =
        isEditMode || profile?.status === "draft"
            ? "Edición de perfil"
            : "Verificación de contratista";

    return (
        <div className="w-full flex flex-col gap-8">
            {profile?.status === "published" && isEditingVerified ? (
                <div className="flex justify-end">
                    <Button
                        size="sm"
                        variant="light"
                        radius="lg"
                        onPress={() => {
                            setIsEditingVerified(false);
                            setActiveStep(0);
                        }}
                    >
                        Volver a vista previa
                    </Button>
                </div>
            ) : null}

            <ContractorProfileWizardStepper
                activeStep={activeStep}
                validation={displayValidation}
                onStepSelect={setActiveStep}
                rejectionReason={profile?.rejection_reason}
                heading={timelineHeading}
                subtitle={timelineSubtitle}
                badgeLabel={timelineBadge}
            />

            <div className="flex flex-col gap-6">
                    <Card className="border border-default-200/70 shadow-soft">
                        <CardHeader className="flex flex-col items-start gap-2 px-6 pt-6 pb-0">
                            <div className="flex items-center gap-3">
                                <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary-text">
                                    <Icon icon={currentStepDef.icon} width={24} height={24} />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-default-500">
                                        Paso {activeStep + 1} de {CONTRACTOR_WIZARD_STEPS.length}
                                    </p>
                                    <h2 className="text-xl font-bold">{currentStepDef.title}</h2>
                                </div>
                            </div>
                            <p className="text-sm text-default-500 mt-2">{currentStepDef.description}</p>
                            {currentValidationStep ? (
                                currentValidationStep.completed ? (
                                    <div className="mt-3 w-full rounded-2xl border border-success/30 bg-success/10 px-3 py-2.5 flex items-center gap-2">
                                        <Icon
                                            icon="material-symbols:check-circle"
                                            width={18}
                                            className="text-success-text shrink-0"
                                        />
                                        <p className="text-sm text-success-text font-medium">
                                            Este paso está completo
                                        </p>
                                    </div>
                                ) : (
                                    <div className="mt-3 w-full rounded-2xl border border-warning/40 bg-warning/10 px-3 py-2.5">
                                        <div className="flex items-start gap-2">
                                            <Icon
                                                icon="material-symbols:error-outline"
                                                width={18}
                                                className="text-warning-text shrink-0 mt-0.5"
                                            />
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-foreground">
                                                    {isEditMode
                                                        ? "Falta información obligatoria"
                                                        : "Completa este paso para continuar"}
                                                </p>
                                                {currentValidationStep.missing.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                                        {currentValidationStep.missing.map(
                                                            (field) => (
                                                                <Chip
                                                                    key={field}
                                                                    size="sm"
                                                                    color="warning"
                                                                    variant="flat"
                                                                >
                                                                    {labelProfileField(field)}
                                                                </Chip>
                                                            ),
                                                        )}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    </div>
                                )
                            ) : null}
                        </CardHeader>
                        <CardBody className="p-6">{renderStepContent()}</CardBody>
                    </Card>

                    <div className="sticky bottom-[calc(var(--bottom-nav-h,0px)+1rem)] lg:bottom-4 z-20 rounded-3xl border border-default-200/70 bg-content1/90 backdrop-blur-xl p-4 shadow-elevated flex flex-wrap items-center justify-between gap-3">
                        <Button
                            variant="light"
                            radius="full"
                            className="font-medium text-default-600"
                            isDisabled={activeStep === 0 && !canReturnToPreview}
                            onPress={() => {
                                if (canReturnToPreview) {
                                    setIsEditingVerified(false);
                                    setActiveStep(0);
                                    return;
                                }
                                setActiveStep((current) => Math.max(0, current - 1));
                            }}
                            startContent={
                                <Icon icon="material-symbols:arrow-back" width={20} height={20} />
                            }
                        >
                            {canReturnToPreview ? "Volver" : "Anterior"}
                        </Button>

                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="bordered"
                                radius="full"
                                className="font-semibold border-default-300"
                                isLoading={isSaving}
                                isDisabled={isSubmitting}
                                onPress={() => handleSave()}
                            >
                                Guardar cambios
                            </Button>

                            {!isLastStep && !isEditMode ? (
                                <Button
                                    color="primary"
                                    radius="full"
                                    className="font-bold shadow-soft px-5"
                                    isLoading={isSaving}
                                    isDisabled={!isCurrentStepComplete}
                                    onPress={handleNext}
                                    endContent={
                                        <Icon
                                            icon="material-symbols:arrow-forward"
                                            width={20}
                                            height={20}
                                        />
                                    }
                                >
                                    Guardar y continuar
                                </Button>
                            ) : null}

                            {!isLastStep && isEditMode ? (
                                <Button
                                    variant="flat"
                                    isLoading={isSaving}
                                    isDisabled={isSubmitting}
                                    onPress={handleNext}
                                    endContent={
                                        <Icon
                                            icon="material-symbols:arrow-forward"
                                            width={20}
                                            height={20}
                                        />
                                    }
                                >
                                    Siguiente
                                </Button>
                            ) : null}

                            {canShowSubmit ? (
                                <Button
                                    color={canSubmitNow ? "primary" : "secondary"}
                                    isLoading={isSubmitting}
                                    isDisabled={submitDisabled}
                                    onPress={handleSubmitProfile}
                                    startContent={
                                        canSubmitNow ? (
                                            <Icon
                                                icon="material-symbols:send"
                                                width={18}
                                            />
                                        ) : undefined
                                    }
                                >
                                    Enviar a revisión
                                </Button>
                            ) : null}
                        </div>
                    </div>
            </div>
            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
            />
        </div>
    );
}
