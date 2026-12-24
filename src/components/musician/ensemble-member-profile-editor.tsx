"use client";

import { Suspense, useMemo, useState } from "react";
import { Button, Input, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import ConnectedAccountsCard from "@/components/auth/connected-accounts-card";
import CalendarConnectionCard from "@/components/musician/calendar-connection-card";
import MyEnsemblesCard from "@/components/musician/my-ensembles-card";
import ChangePasswordModal from "@/components/profile/change-password-modal";
import ProfileSettingsShell, {
    readInitialSection,
    syncSectionUrl,
    type ProfileSettingsGroup,
} from "@/components/profile/profile-settings-shell";
import ChipListInput from "@/components/ui/chip-list-input";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useAuth } from "@/contexts/auth-context";
import { COMMON_INSTRUMENTS, getInstrumentIcon } from "@/lib/instrument-icons";
import { updateMusicianProfile } from "@/lib/profiles";
import type { MusicianProfileOut } from "@/types/api";

type MemberSectionId = "basic" | "ensembles" | "upgrade" | "integrations" | "security";

const VALID_SECTIONS: MemberSectionId[] = [
    "basic",
    "ensembles",
    "upgrade",
    "integrations",
    "security",
];

const SECTION_META: Record<MemberSectionId, { title: string; description: string }> = {
    basic: {
        title: "Datos básicos e instrumentos",
        description:
            "Tu nombre e instrumentos visibles para el líder de tu agrupación al convocarte a eventos.",
    },
    ensembles: {
        title: "Mis agrupaciones",
        description:
            "Agrupaciones a las que perteneces actualmente. Puedes salir de cualquiera cuando lo necesites.",
    },
    upgrade: {
        title: "Convertir a Perfil Pro",
        description:
            "Pasa a líder o solista si deseas aparecer en el directorio público y recibir contrataciones directas.",
    },
    integrations: {
        title: "Integraciones",
        description:
            "Conecta Google Calendar para sincronizar tus presentaciones y vincula cuentas de acceso rápido.",
    },
    security: {
        title: "Correo y contraseña",
        description: "Gestiona las credenciales de acceso de tu cuenta en Chivapp.",
    },
};

export default function EnsembleMemberProfileEditor({
    profile: initialProfile,
    onUpgradeToPro,
}: {
    profile: MusicianProfileOut;
    onUpgradeToPro: () => void;
}) {
    const { user, refresh } = useAuth();
    const [profile, setProfile] = useState<MusicianProfileOut>(initialProfile);

    const [activeSection, setActiveSection] = useState<MemberSectionId>(
        () => readInitialSection(VALID_SECTIONS, "basic", "integrations") as MemberSectionId,
    );
    const [pendingSection, setPendingSection] = useState<MemberSectionId | null>(null);

    const [fullname, setFullname] = useState(user?.fullname || profile.stage_name || "");
    const phone = user?.phone || "";
    const [instruments, setInstruments] = useState<string[]>(profile.instruments || []);

    const [isSaving, setIsSaving] = useState(false);
    const [isUpgrading, setIsUpgrading] = useState(false);
    const [isUpgradeConfirmOpen, setIsUpgradeConfirmOpen] = useState(false);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

    const initialFullname = (user?.fullname || profile.stage_name || "").trim();
    const initialInstruments = useMemo(
        () => [...(profile.instruments || [])].sort().join("|"),
        [profile.instruments],
    );
    const isDirty = useMemo(() => {
        if (activeSection !== "basic") return false;
        const currentInstruments = [...instruments].sort().join("|");
        return fullname.trim() !== initialFullname || currentInstruments !== initialInstruments;
    }, [activeSection, fullname, initialFullname, instruments, initialInstruments]);

    const memberSteps = [
        { key: "fullname", label: "Nombre completo", completed: fullname.trim().length > 0 },
        { key: "phone", label: "Teléfono de contacto", completed: phone.trim().length > 0 },
        { key: "instruments", label: "Instrumentos", completed: instruments.length > 0 },
    ];
    const completedSteps = memberSteps.filter((s) => s.completed).length;
    const allStepsCompleted = completedSteps === memberSteps.length;

    const handleSelectSection = (nextId: string) => {
        const next = nextId as MemberSectionId;
        if (next === activeSection) return;
        if (isDirty) {
            setPendingSection(next);
            return;
        }
        setActiveSection(next);
        syncSectionUrl(next);
    };

    const handleSave = async () => {
        if (fullname.trim().length < 2) {
            addToast({
                title: "Nombre requerido",
                description: "Escribe tu nombre completo (mínimo 2 letras).",
                color: "warning",
            });
            return;
        }
        setIsSaving(true);
        try {
            const updated = await updateMusicianProfile({
                fullname: fullname.trim(),
                instruments,
                stage_name: fullname.trim() || profile.stage_name || "",
            });
            setProfile(updated);
            addToast({
                title: "Perfil guardado",
                description: "Tus datos básicos han sido actualizados.",
                color: "success",
            });
            await refresh();
        } catch (error: unknown) {
            addToast({
                title: "No se guardaron los cambios",
                description: (error as Error).message || "No se pudo guardar el perfil.",
                color: "danger",
            });
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpgrade = async () => {
        setIsUpgrading(true);
        try {
            await updateMusicianProfile({
                is_ensemble_only: false,
                stage_name: profile.stage_name || fullname || "Mi agrupación",
            });
            addToast({
                title: "¡Perfil Pro habilitado!",
                description: "Ahora puedes completar tus datos para aparecer en el directorio.",
                color: "success",
            });
            setIsUpgradeConfirmOpen(false);
            onUpgradeToPro();
        } catch (error: unknown) {
            addToast({
                title: "No se pudo cambiar el perfil",
                description: (error as Error).message || "No se pudo cambiar a Perfil Pro.",
                color: "danger",
            });
        } finally {
            setIsUpgrading(false);
        }
    };

    const groups: ProfileSettingsGroup[] = [
        {
            id: "member",
            label: "Mi perfil",
            items: [
                {
                    id: "basic",
                    label: "Datos e instrumentos",
                    badge: allStepsCompleted ? null : "pending",
                },
                { id: "ensembles", label: "Mis agrupaciones" },
                { id: "upgrade", label: "Perfil Pro" },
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

    const meta = SECTION_META[activeSection];

    return (
        <>
            <ConfirmDialog
                isOpen={isUpgradeConfirmOpen}
                onOpenChange={setIsUpgradeConfirmOpen}
                title="Convertir a perfil Pro"
                description="Al convertir tu perfil a Pro, deberás completar información adicional como precios, DNI y fotos para aparecer en el directorio y recibir reservaciones."
                confirmLabel="Convertir a perfil Pro"
                color="primary"
                isLoading={isUpgrading}
                onConfirm={handleUpgrade}
            />

            <ConfirmDialog
                isOpen={pendingSection !== null}
                onClose={() => setPendingSection(null)}
                onConfirm={() => {
                    if (!pendingSection) return;
                    setFullname(initialFullname);
                    setInstruments(profile.instruments || []);
                    setActiveSection(pendingSection);
                    syncSectionUrl(pendingSection);
                    setPendingSection(null);
                }}
                title="Tienes cambios sin guardar"
                description="Si cambias de sección ahora, se descartarán los cambios que aún no has guardado."
                confirmLabel="Descartar cambios"
                cancelLabel="Seguir editando"
                color="warning"
            />

            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
            />

            <ProfileSettingsShell
                title="Mi perfil"
                subtitle="Como integrante de una agrupación solo necesitas tus datos básicos."
                statusBadge={{
                    label: allStepsCompleted
                        ? `Integrante · ${completedSteps}/${memberSteps.length} listos`
                        : `Integrante · ${completedSteps}/${memberSteps.length} datos`,
                    color: allStepsCompleted ? "success" : "warning",
                }}
                groups={groups}
                activeSection={activeSection}
                onSelectSection={handleSelectSection}
                sectionTitle={meta.title}
                sectionDescription={meta.description}
                footer={
                    activeSection === "basic" ? (
                        <>
                            <span className="text-xs text-default-500">
                                {isDirty
                                    ? "Tienes cambios sin guardar."
                                    : "Todos tus datos están al día."}
                            </span>
                            <Button
                                color="primary"
                                radius="full"
                                className="font-bold px-6 shadow-soft"
                                isLoading={isSaving}
                                isDisabled={!isDirty}
                                onPress={() => void handleSave()}
                                startContent={
                                    !isSaving ? (
                                        <Icon icon="material-symbols:save" width={18} />
                                    ) : undefined
                                }
                            >
                                Guardar cambios
                            </Button>
                        </>
                    ) : undefined
                }
            >
                {activeSection === "basic" && (
                    <>
                        <ol
                            aria-label="Pasos básicos del perfil de integrante"
                            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-default-200/80 bg-default-50/60 p-3"
                        >
                            {memberSteps.map((step, idx) => (
                                <li
                                    key={step.key}
                                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border ${
                                        step.completed
                                            ? "border-success/30 bg-success/10 text-success-text"
                                            : "border-default-200/80 bg-content1 text-default-600"
                                    }`}
                                >
                                    <Icon
                                        icon={step.completed ? "lucide:check-circle-2" : "lucide:circle"}
                                        width={15}
                                        className="shrink-0"
                                        aria-hidden="true"
                                    />
                                    <span className="truncate">
                                        {idx + 1}. {step.label}
                                    </span>
                                </li>
                            ))}
                        </ol>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <Input
                                label="Nombre completo"
                                labelPlacement="outside"
                                placeholder="Ej. Juan Pérez"
                                value={fullname}
                                onValueChange={setFullname}
                                variant="bordered"
                                radius="lg"
                                isRequired
                            />
                            <Input
                                label="Teléfono"
                                labelPlacement="outside"
                                placeholder="Sin teléfono registrado"
                                value={phone}
                                variant="bordered"
                                radius="lg"
                                isReadOnly
                                description="Teléfono vinculado a tu cuenta"
                            />
                        </div>

                        <div className="w-full">
                            <h3 className="text-sm font-semibold text-foreground mb-2">
                                Instrumentos que tocas
                            </h3>
                            <ChipListInput
                                label="Instrumentos"
                                values={instruments}
                                onChange={setInstruments}
                                placeholder="Ej. Violín, Trompeta..."
                                suggestions={COMMON_INSTRUMENTS.map((label) => ({
                                    label,
                                    icon: getInstrumentIcon(label),
                                }))}
                            />
                        </div>
                    </>
                )}

                {activeSection === "ensembles" && (
                    <div className="flex flex-col gap-4">
                        <MyEnsemblesCard />
                        <p className="text-xs text-default-500">
                            Cuando un líder te invite a una agrupación y aceptes la invitación, aparecerá aquí junto con la opción de salirte en cualquier momento.
                        </p>
                    </div>
                )}

                {activeSection === "upgrade" && (
                    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h3 className="text-base font-bold text-primary-text">
                                ¿Quieres ser líder de tu propia agrupación?
                            </h3>
                            <p className="text-sm text-default-600">
                                Al convertirte en Perfil Pro, podrás aparecer en el directorio de músicos, recibir reservaciones directas y gestionar a tus propios integrantes.
                            </p>
                        </div>
                        <Button
                            color="primary"
                            radius="full"
                            className="shrink-0 font-bold shadow-soft px-6"
                            isLoading={isUpgrading}
                            onPress={() => setIsUpgradeConfirmOpen(true)}
                            startContent={
                                !isUpgrading ? (
                                    <Icon icon="material-symbols:rocket-launch" width={18} />
                                ) : undefined
                            }
                        >
                            Convertir a perfil Pro
                        </Button>
                    </div>
                )}

                {activeSection === "integrations" && (
                    <div className="flex flex-col gap-5">
                        <CalendarConnectionCard />
                        <Suspense fallback={null}>
                            <ConnectedAccountsCard />
                        </Suspense>
                    </div>
                )}

                {activeSection === "security" && (
                    <div className="flex flex-col gap-5">
                        <Input
                            label="Correo electrónico"
                            labelPlacement="outside"
                            value={user?.email || ""}
                            variant="bordered"
                            radius="lg"
                            isReadOnly
                            description="El correo registrado en tu cuenta no se puede cambiar."
                        />
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl border border-default-200/80 bg-default-50/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-primary/10 text-primary-text shrink-0">
                                    <Icon icon="material-symbols:lock" className="text-2xl" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-foreground">
                                        Contraseña de acceso
                                    </p>
                                    <p className="text-xs text-default-500">
                                        {user?.has_password
                                            ? "Actualiza tu contraseña de acceso cuando lo necesites."
                                            : "Crea una contraseña para iniciar sesión también con tu correo."}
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
                )}
            </ProfileSettingsShell>
        </>
    );
}
