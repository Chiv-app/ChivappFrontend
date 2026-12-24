"use client";

import LoadFailed from "@/components/ui/load-failed";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
    Avatar,
    Button,
    Card,
    CardBody,
    Chip,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import {
    DashboardModuleHeader,
    EQUIPO_SUB_NAV,
} from "@/components/dashboard/dashboard-module-header";
import ChipListInput from "@/components/ui/chip-list-input";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import MemberPayoutHistoryModal from "@/components/dashboard/member-payout-history-modal";
import { ApiError } from "@/lib/api";
import {
    createEnsembleMember,
    deactivateEnsembleMember,
    listEnsembleMembers,
    resendEnsembleInvite,
    updateEnsembleMember,
} from "@/lib/ensemble-members";
import { formatPeruDate } from "@/lib/date-utils";
import { COMMON_INSTRUMENTS, getInstrumentIcon } from "@/lib/instrument-icons";
import { UI } from "@/lib/ui-classes";
import type { EnsembleMemberOut, EnsembleMemberStatus } from "@/types/api";

type StatusFilter = "all" | EnsembleMemberStatus | "expired";

type DisplayState = {
    key: "pending" | "expired" | "accepted" | "inactive";
    label: string;
    color: "warning" | "danger" | "success" | "default";
    detail: string | null;
};

const INSTRUMENT_SUGGESTIONS = COMMON_INSTRUMENTS.map((label) => ({
    label,
    icon: getInstrumentIcon(label),
}));

const emptyForm = {
    fullname: "",
    email: "",
    phone: "",
    specialties: [] as string[],
    notes: "",
};

function formatJoinedDate(value: string | null | undefined) {
    return formatPeruDate(value, {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function hasAcceptedInvite(member: EnsembleMemberOut) {
    return member.status === "active";
}

function isInvitePending(member: EnsembleMemberOut) {
    return member.status === "invited";
}

function getDisplayState(member: EnsembleMemberOut): DisplayState {
    if (member.status === "inactive") {
        const endedByMember = member.ended_by === "member";
        const ended = formatJoinedDate(member.ended_at);
        return {
            key: "inactive",
            label: endedByMember ? "Rechazó o salió" : "Inactivo",
            color: "default",
            detail: endedByMember
                ? ended
                    ? `Decidió no seguir · ${ended}`
                    : "Decidió no seguir"
                : null,
        };
    }
    if (hasAcceptedInvite(member)) {
        const joined = formatJoinedDate(member.joined_at);
        return {
            key: "accepted",
            label: "Aceptó",
            color: "success",
            detail: joined ? `Se unió el ${joined}` : "Aceptó la invitación",
        };
    }
    if (member.invite_expired) {
        const expired = formatJoinedDate(member.invite_expires_at);
        return {
            key: "expired",
            label: "Enlace expirado",
            color: "danger",
            detail: expired ? `Venció el ${expired}` : "Regenera el enlace",
        };
    }
    const invited = formatJoinedDate(member.invited_at);
    return {
        key: "pending",
        label: "Pendiente",
        color: "warning",
        detail: invited
            ? `Invitado el ${invited} · esperando que acepte`
            : "Esperando que acepte",
    };
}

function sanitizePhoneDigits(phone: string | null | undefined): string {
    return (phone ?? "").replace(/\D/g, "");
}

function MemberDetailContent({
    member,
    workingId,
    onEdit,
    onHistory,
    onResend,
    onCopyInvite,
    onDeactivate,
    onReactivate,
}: {
    member: EnsembleMemberOut;
    workingId: string | null;
    onEdit: (m: EnsembleMemberOut) => void;
    onHistory: (m: EnsembleMemberOut) => void;
    onResend: (m: EnsembleMemberOut) => void;
    onCopyInvite: (url: string | null | undefined) => void;
    onDeactivate: (m: EnsembleMemberOut) => void;
    onReactivate: (m: EnsembleMemberOut) => void;
}) {
    const meta = getDisplayState(member);
    const pending = isInvitePending(member);
    const digits = sanitizePhoneDigits(member.phone);
    const waDigits = digits.length === 9 ? `51${digits}` : digits;

    return (
        <div className="flex flex-col gap-5">
            {/* Cabecera del integrante */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-default-200/70">
                <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar
                        name={member.fullname}
                        size="lg"
                        className="shrink-0 bg-default-200 text-sm font-bold text-default-800"
                    />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <Chip size="sm" color={meta.color} variant="flat">
                                {meta.label}
                            </Chip>
                            {member.profile_slug ? (
                                <a
                                    href={`/${member.profile_slug}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary-text hover:underline"
                                >
                                    <Icon icon="lucide:external-link" width={12} />
                                    Perfil solista
                                </a>
                            ) : null}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight mt-1.5 break-words">
                            {member.fullname}
                        </h2>
                        {meta.detail ? (
                            <p className="text-xs sm:text-sm text-default-500 mt-0.5">
                                {meta.detail}
                            </p>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* Tarjetas de Contacto y Especialidades */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-2xl border border-default-200/80 bg-default-50/40 p-4 flex flex-col gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-default-500 flex items-center gap-1.5">
                        <Icon icon="material-symbols:contact-mail-outline" width={16} />
                        Contacto
                    </p>
                    <div className="flex flex-col gap-1.5 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                            <Icon
                                icon="material-symbols:mail-outline"
                                width={16}
                                className="text-default-400 shrink-0"
                            />
                            <span className="truncate text-foreground font-medium">
                                {member.email}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                            <Icon
                                icon="material-symbols:call-outline"
                                width={16}
                                className="text-default-400 shrink-0"
                            />
                            <span className="truncate text-default-700">
                                {member.phone || "Sin teléfono registrado"}
                            </span>
                        </div>
                    </div>
                    {digits ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Button
                                as="a"
                                href={`https://wa.me/${waDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="sm"
                                color="success"
                                variant="flat"
                                radius="full"
                                className="font-semibold"
                                startContent={
                                    <Icon icon="mdi:whatsapp" width={16} />
                                }
                            >
                                WhatsApp
                            </Button>
                            <Button
                                as="a"
                                href={`tel:${member.phone}`}
                                size="sm"
                                variant="bordered"
                                radius="full"
                                className="font-semibold border-default-300"
                                startContent={
                                    <Icon icon="material-symbols:call" width={15} />
                                }
                            >
                                Llamar
                            </Button>
                        </div>
                    ) : null}
                </div>

                <div className="rounded-2xl border border-default-200/80 bg-default-50/40 p-4 flex flex-col gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-default-500 flex items-center gap-1.5">
                        <Icon icon="material-symbols:music-note-rounded" width={16} />
                        Especialidades ({member.specialties.length})
                    </p>
                    {member.specialties.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                            {member.specialties.map((spec) => (
                                <Chip
                                    key={spec}
                                    size="sm"
                                    variant="flat"
                                    startContent={
                                        <Icon
                                            icon={getInstrumentIcon(spec)}
                                            width={14}
                                        />
                                    }
                                >
                                    {spec}
                                </Chip>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-default-500">
                            Sin especialidades registradas.
                        </p>
                    )}
                </div>
            </div>

            {/* Notas internas */}
            {member.notes ? (
                <div className="rounded-2xl border border-default-200/80 bg-default-50/40 p-4 flex flex-col gap-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-default-500 flex items-center gap-1.5">
                        <Icon icon="material-symbols:notes-rounded" width={16} />
                        Notas internas
                    </p>
                    <p className="text-sm text-default-700 whitespace-pre-line">
                        {member.notes}
                    </p>
                </div>
            ) : null}

            {/* Bloque de invitación pendiente o expirada */}
            {pending ? (
                <div
                    className={`rounded-2xl border p-4 flex flex-col gap-3 ${
                        meta.key === "expired"
                            ? "border-danger/30 bg-danger/5"
                            : "border-warning/30 bg-warning/5"
                    }`}
                >
                    <div>
                        <p className="text-sm font-semibold text-foreground">
                            {meta.key === "expired"
                                ? "El enlace de invitación venció"
                                : "Invitación pendiente de aceptación"}
                        </p>
                        <p className="text-xs text-default-600 mt-0.5">
                            Solo se considera activo cuando crea su contraseña. Puedes copiar el enlace o reenviarle el correo.
                        </p>
                    </div>
                    {member.invite_url ? (
                        <p className="text-xs text-default-700 break-all rounded-xl bg-content1/90 px-3 py-2 border border-default-200">
                            {member.invite_url}
                        </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                        {member.invite_url ? (
                            <Button
                                size="sm"
                                variant="bordered"
                                radius="full"
                                className="font-semibold border-default-300"
                                startContent={
                                    <Icon
                                        icon="material-symbols:content-copy-outline"
                                        width={16}
                                    />
                                }
                                onPress={() => onCopyInvite(member.invite_url)}
                            >
                                Copiar enlace
                            </Button>
                        ) : null}
                        <Button
                            size="sm"
                            color={meta.key === "expired" ? "warning" : "primary"}
                            variant="flat"
                            radius="full"
                            className="font-semibold"
                            isLoading={workingId === member.id}
                            startContent={
                                <Icon
                                    icon={
                                        meta.key === "expired"
                                            ? "material-symbols:refresh"
                                            : "material-symbols:forward-to-inbox-outline"
                                    }
                                    width={16}
                                />
                            }
                            onPress={() => onResend(member)}
                        >
                            Reenviar correo
                        </Button>
                    </div>
                </div>
            ) : null}

            {/* Acciones inferiores */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-default-200/70">
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        size="sm"
                        variant="bordered"
                        radius="full"
                        className="font-semibold border-default-300"
                        startContent={
                            <Icon icon="material-symbols:receipt-long" width={16} />
                        }
                        onPress={() => onHistory(member)}
                    >
                        Historial de pagos
                    </Button>
                    <Button
                        size="sm"
                        variant="bordered"
                        radius="full"
                        className="font-semibold border-default-300"
                        startContent={
                            <Icon icon="material-symbols:edit-outline" width={16} />
                        }
                        onPress={() => onEdit(member)}
                    >
                        Editar
                    </Button>
                </div>

                {member.status === "inactive" ? (
                    <Button
                        size="sm"
                        color="success"
                        variant="flat"
                        radius="full"
                        className="font-semibold"
                        isLoading={workingId === member.id}
                        startContent={
                            <Icon
                                icon="material-symbols:person-check-outline"
                                width={16}
                            />
                        }
                        onPress={() => onReactivate(member)}
                    >
                        Reactivar
                    </Button>
                ) : (
                    <Button
                        size="sm"
                        color="danger"
                        variant="light"
                        radius="full"
                        className="font-semibold"
                        isLoading={workingId === member.id}
                        startContent={
                            <Icon
                                icon="material-symbols:person-off-outline"
                                width={16}
                            />
                        }
                        onPress={() => onDeactivate(member)}
                    >
                        Desactivar
                    </Button>
                )}
            </div>
        </div>
    );
}

export default function MusicianMembersView() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialUrlMemberId = searchParams.get("id");

    const [members, setMembers] = useState<EnsembleMemberOut[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(
        initialUrlMemberId,
    );
    const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState<EnsembleMemberOut | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [isSaving, setIsSaving] = useState(false);
    const [inviteLink, setInviteLink] = useState<string | null>(null);
    const [createdMember, setCreatedMember] = useState<EnsembleMemberOut | null>(
        null,
    );
    const [workingId, setWorkingId] = useState<string | null>(null);
    const [historyMember, setHistoryMember] = useState<EnsembleMemberOut | null>(
        null,
    );
    const [memberToDeactivate, setMemberToDeactivate] =
        useState<EnsembleMemberOut | null>(null);

    const refresh = useCallback(async () => {
        const data = await listEnsembleMembers();
        setMembers(data);
        setLoadError(null);
    }, []);

    const retryLoad = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            await refresh();
        } catch (error) {
            const msg =
                error instanceof Error ? error.message : "Intenta de nuevo.";
            setLoadError(msg);
            addToast({
                title: "No se pudieron cargar los integrantes",
                description: msg,
                color: "danger",
            });
        } finally {
            setIsLoading(false);
        }
    }, [refresh]);

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) {
                setIsLoading(true);
                setLoadError(null);
            }
            return refresh()
                .catch((error) => {
                    if (cancelled) return;
                    setLoadError(
                        error instanceof Error
                            ? error.message
                            : "Intenta de nuevo.",
                    );
                    addToast({
                        title: "No se pudieron cargar los integrantes",
                        description:
                            error instanceof Error
                                ? error.message
                                : "Intenta de nuevo.",
                        color: "danger",
                    });
                })
                .finally(() => {
                    if (!cancelled) setIsLoading(false);
                });
        });
        return () => {
            cancelled = true;
        };
    }, [refresh]);

    const counts = useMemo(() => {
        return {
            all: members.length,
            active: members.filter(
                (m) => hasAcceptedInvite(m) && m.status !== "inactive",
            ).length,
            invited: members.filter(
                (m) => isInvitePending(m) && !m.invite_expired,
            ).length,
            expired: members.filter(
                (m) => isInvitePending(m) && Boolean(m.invite_expired),
            ).length,
            inactive: members.filter((m) => m.status === "inactive").length,
        };
    }, [members]);

    const filteredMembers = useMemo(() => {
        const q = query.trim().toLowerCase();
        return members.filter((member) => {
            if (statusFilter === "active") {
                if (!(hasAcceptedInvite(member) && member.status !== "inactive"))
                    return false;
            } else if (statusFilter === "invited") {
                if (!(isInvitePending(member) && !member.invite_expired))
                    return false;
            } else if (statusFilter === "expired") {
                if (!(isInvitePending(member) && Boolean(member.invite_expired)))
                    return false;
            } else if (statusFilter === "inactive") {
                if (member.status !== "inactive") return false;
            }

            if (!q) return true;
            const haystack = [
                member.fullname,
                member.email,
                member.phone,
                ...member.specialties,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(q);
        });
    }, [members, statusFilter, query]);

    function handleSelectMember(id: string | null) {
        setSelectedMemberId(id);
        if (typeof window !== "undefined") {
            const nextUrl = id
                ? `${pathname}?id=${encodeURIComponent(id)}`
                : pathname;
            window.history.replaceState(null, "", nextUrl);
        }
    }

    const activeSelectedMember = useMemo(() => {
        const targetId = selectedMemberId ?? initialUrlMemberId;
        if (!targetId) return null;
        return (
            filteredMembers.find((m) => m.id === targetId) ??
            members.find((m) => m.id === targetId) ??
            null
        );
    }, [filteredMembers, members, selectedMemberId, initialUrlMemberId]);

    function openCreate() {
        setEditing(null);
        setCreatedMember(null);
        setForm(emptyForm);
        setInviteLink(null);
        setIsFormOpen(true);
    }

    function openEdit(member: EnsembleMemberOut) {
        setEditing(member);
        setCreatedMember(null);
        setForm({
            fullname: member.fullname,
            email: member.email,
            phone: member.phone ?? "",
            specialties: [...member.specialties],
            notes: member.notes ?? "",
        });
        setInviteLink(member.invite_url);
        setIsFormOpen(true);
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!form.fullname.trim() || !form.email.trim()) {
            addToast({
                title: "Completa nombre y correo",
                color: "warning",
            });
            return;
        }
        if (form.specialties.length === 0) {
            addToast({
                title: "Agrega al menos una especialidad",
                color: "warning",
            });
            return;
        }

        setIsSaving(true);
        try {
            if (editing) {
                const updated = await updateEnsembleMember(editing.id, {
                    fullname: form.fullname.trim(),
                    phone: form.phone.trim() || null,
                    specialties: form.specialties,
                    notes: form.notes.trim() || null,
                });
                setMembers((prev) =>
                    prev.map((m) => (m.id === updated.id ? updated : m)),
                );
                setEditing(updated);
                setInviteLink(updated.invite_url);
                addToast({ title: "Integrante actualizado", color: "success" });
                setIsFormOpen(false);
            } else {
                const created = await createEnsembleMember({
                    fullname: form.fullname.trim(),
                    email: form.email.trim(),
                    phone: form.phone.trim() || null,
                    specialties: form.specialties,
                    notes: form.notes.trim() || null,
                });
                setMembers((prev) => [created, ...prev]);
                setInviteLink(created.invite_url);
                setCreatedMember(created);
                handleSelectMember(created.id);
                addToast({
                    title: "Invitación enviada",
                    description:
                        "No pasa nada hasta que la persona acepte. Te avisamos cuando responda.",
                    color: "success",
                });
                if (!created.invite_url) {
                    setIsFormOpen(false);
                    setCreatedMember(null);
                }
            }
            await refresh();
        } catch (error) {
            addToast({
                title: "No se pudo guardar",
                description:
                    error instanceof ApiError
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSaving(false);
        }
    }

    async function handleResend(member: EnsembleMemberOut) {
        setWorkingId(member.id);
        try {
            const updated = await resendEnsembleInvite(member.id);
            setMembers((prev) =>
                prev.map((m) => (m.id === updated.id ? updated : m)),
            );
            if (editing?.id === updated.id) {
                setEditing(updated);
                setInviteLink(updated.invite_url);
            }
            addToast({
                title: "Correo de invitación reenviado",
                description: `Se envió nuevamente la invitación a ${updated.email}.`,
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo reenviar",
                description:
                    error instanceof ApiError
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setWorkingId(null);
        }
    }

    async function handleDeactivate(member: EnsembleMemberOut) {
        setWorkingId(member.id);
        try {
            const updated = await deactivateEnsembleMember(member.id);
            setMembers((prev) =>
                prev.map((m) => (m.id === updated.id ? updated : m)),
            );
            if (editing?.id === member.id) {
                setEditing(updated);
                setInviteLink(updated.invite_url);
            }
            addToast({ title: "Integrante desactivado", color: "warning" });
        } catch (error) {
            addToast({
                title: "No se pudo desactivar",
                description:
                    error instanceof ApiError
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setWorkingId(null);
        }
    }

    async function handleReactivate(member: EnsembleMemberOut) {
        setWorkingId(member.id);
        try {
            const updated = await updateEnsembleMember(member.id, {
                status: hasAcceptedInvite(member) ? "active" : "invited",
            });
            setMembers((prev) =>
                prev.map((m) => (m.id === updated.id ? updated : m)),
            );
            if (editing?.id === member.id) {
                setEditing(updated);
                setInviteLink(updated.invite_url);
            }
            addToast({ title: "Integrante reactivado", color: "success" });
        } catch (error) {
            addToast({
                title: "No se pudo reactivar",
                description:
                    error instanceof ApiError
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setWorkingId(null);
        }
    }

    async function copyInvite(url: string | null | undefined) {
        if (!url) return;
        try {
            await navigator.clipboard.writeText(url);
            addToast({ title: "Enlace copiado", color: "success" });
        } catch {
            addToast({
                title: "No se pudo copiar",
                description: "Copia el enlace manualmente.",
                color: "warning",
            });
        }
    }

    const kpiFilters: Array<{
        key: StatusFilter;
        label: string;
        count: number;
        dotClass?: string;
        activeClass: string;
    }> = [
        {
            key: "all",
            label: "Todos",
            count: counts.all,
            activeClass:
                "bg-primary text-primary-foreground border-primary shadow-xs",
        },
        {
            key: "active",
            label: "Aceptaron",
            count: counts.active,
            dotClass: "bg-success",
            activeClass:
                "bg-success/15 border-success/40 text-foreground shadow-xs",
        },
        {
            key: "invited",
            label: "Pendientes",
            count: counts.invited,
            dotClass: "bg-warning",
            activeClass:
                "bg-warning/15 border-warning/40 text-foreground shadow-xs",
        },
        {
            key: "expired",
            label: "Expirados",
            count: counts.expired,
            dotClass: "bg-danger",
            activeClass:
                "bg-danger/15 border-danger/40 text-foreground shadow-xs",
        },
        {
            key: "inactive",
            label: "Inactivos",
            count: counts.inactive,
            dotClass: "bg-default-400",
            activeClass:
                "bg-default-200/70 border-default-300 text-foreground shadow-xs",
        },
    ];

    const editingState = editing ? getDisplayState(editing) : null;
    const showCreateSuccess = Boolean(createdMember);
    const modalInviteLink =
        inviteLink ||
        createdMember?.invite_url ||
        (editing && isInvitePending(editing) ? editing.invite_url : null) ||
        null;

    if (isLoading) {
        return (
            <div className="w-full flex flex-col gap-4">
                <div className="h-14 rounded-2xl bg-content1/60 border border-default-200/70 animate-pulse" />
                <div className="h-96 rounded-3xl bg-content1/60 border border-default-200/70 animate-pulse" />
            </div>
        );
    }

    if (loadError && members.length === 0) {
        return (
            <div className="flex w-full flex-col gap-4">
                <DashboardModuleHeader title="Integrantes" subNav={EQUIPO_SUB_NAV} subNavAriaLabel="Secciones de Equipo" />
                <LoadFailed title="No se pudieron cargar los integrantes" message={loadError} onRetry={() => void retryLoad()} />
            </div>
        );
    }

    return (
        <div className="w-full flex flex-col gap-4">
            {/* 1. Cabecera compacta integrada */}
            <DashboardModuleHeader
                title="Integrantes"
                subNav={EQUIPO_SUB_NAV}
                subNavAriaLabel="Secciones de Equipo"
                actions={
                    <Button
                        color="primary"
                        radius="full"
                        className="font-bold shadow-soft px-4 sm:px-5 shrink-0"
                        startContent={
                            <Icon icon="material-symbols:person-add" width={18} />
                        }
                        onPress={openCreate}
                    >
                        <span className="hidden sm:inline">Agregar integrante</span>
                        <span className="sm:hidden">Agregar</span>
                    </Button>
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            No se pudieron cargar los integrantes
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        radius="full"
                        onPress={() => void retryLoad()}
                    >
                        Reintentar
                    </Button>
                </div>
            ) : null}

            {/* 2. Barra única de filtros de estado y resumen */}
            <div className="rounded-2xl border border-default-200/80 bg-content1 p-2.5 sm:px-4 sm:py-2.5 shadow-soft">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-4">
                    <div
                        role="group"
                        aria-label="Filtrar integrantes por estado"
                        className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                    >
                        {kpiFilters.map((item) => {
                            const isSelected = statusFilter === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() =>
                                        setStatusFilter((prev) =>
                                            prev === item.key && item.key !== "all"
                                                ? "all"
                                                : item.key,
                                        )
                                    }
                                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                                        isSelected
                                            ? item.activeClass
                                            : "border-default-200/70 sm:border-transparent bg-default-100/60 sm:bg-transparent hover:bg-default-100 text-default-700"
                                    }`}
                                >
                                    {item.dotClass ? (
                                        <span
                                            aria-hidden="true"
                                            className={`size-2 rounded-full shrink-0 ${item.dotClass}`}
                                        />
                                    ) : null}
                                    <span className="font-medium whitespace-nowrap">
                                        {item.label}
                                    </span>
                                    <span
                                        className={`font-extrabold tabular-nums ${
                                            isSelected && item.key === "all"
                                                ? "text-primary-foreground"
                                                : "text-foreground"
                                        }`}
                                    >
                                        {item.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 border-t sm:border-t-0 border-default-200/60 pt-2 sm:pt-0 px-1 sm:px-0 text-xs sm:text-sm">
                        <span className="text-default-600 font-medium">
                            Total integrantes:
                        </span>
                        <span className="font-extrabold text-primary-text text-sm sm:text-base tabular-nums">
                            {counts.all}
                        </span>
                    </div>
                </div>
            </div>

            {/* 3. Layout Maestro-Detalle */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(21rem,26rem)_minmax(0,1fr)] xl:grid-cols-[28rem_minmax(0,1fr)] gap-4 items-start">
                {/* Columna Izquierda: Buscador + Lista compacta */}
                <div className="flex flex-col gap-3 min-w-0">
                    <search aria-label="Buscar integrantes">
                        <Input
                            aria-label="Buscar por nombre, correo o especialidad"
                            value={query}
                            onValueChange={setQuery}
                            placeholder="Buscar por nombre, correo o especialidad..."
                            variant="bordered"
                            radius="full"
                            size="sm"
                            classNames={{
                                inputWrapper:
                                    "bg-content1 border-default-200/80 shadow-xs",
                            }}
                            startContent={
                                <Icon
                                    icon="material-symbols:search"
                                    width={18}
                                    className="text-default-400"
                                />
                            }
                        />
                    </search>

                    {filteredMembers.length === 0 ? (
                        <Card className="border border-default-200/70 shadow-soft rounded-2xl">
                            <CardBody className="gap-3 p-8 text-center">
                                <Icon
                                    icon="material-symbols:groups"
                                    width={34}
                                    className="mx-auto text-default-400"
                                />
                                <p className="font-semibold text-foreground text-sm">
                                    {query || statusFilter !== "all"
                                        ? "Nadie coincide con tu búsqueda"
                                        : "Aún no tienes integrantes"}
                                </p>
                                <p className="text-xs text-default-500">
                                    {query || statusFilter !== "all"
                                        ? "Prueba otro filtro o limpia el texto de búsqueda."
                                        : "Agrega a tu equipo con nombre, correo y especialidad."}
                                </p>
                                {query || statusFilter !== "all" ? (
                                    <Button
                                        size="sm"
                                        variant="flat"
                                        radius="full"
                                        className="mx-auto font-semibold"
                                        onPress={() => {
                                            setQuery("");
                                            setStatusFilter("all");
                                        }}
                                    >
                                        Limpiar filtros
                                    </Button>
                                ) : (
                                    <Button
                                        size="sm"
                                        color="primary"
                                        variant="flat"
                                        radius="full"
                                        className="mx-auto font-semibold"
                                        startContent={
                                            <Icon
                                                icon="material-symbols:person-add"
                                                width={16}
                                            />
                                        }
                                        onPress={openCreate}
                                    >
                                        Agregar primer integrante
                                    </Button>
                                )}
                            </CardBody>
                        </Card>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {filteredMembers.map((member) => {
                                const meta = getDisplayState(member);
                                const isSelected =
                                    activeSelectedMember?.id === member.id;
                                return (
                                    <button
                                        key={member.id}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            handleSelectMember(member.id);
                                            if (
                                                typeof window !== "undefined" &&
                                                window.innerWidth < 1024
                                            ) {
                                                setIsMobileSheetOpen(true);
                                            }
                                        }}
                                        className={`w-full text-left rounded-2xl border p-3.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                                            isSelected
                                                ? "border-primary bg-primary/5 shadow-soft ring-1 ring-primary/30"
                                                : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
                                        }`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <Avatar
                                                name={member.fullname}
                                                size="sm"
                                                className="shrink-0 mt-0.5 bg-default-200 text-default-800"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <p className="font-bold text-sm text-foreground truncate">
                                                        {member.fullname}
                                                    </p>
                                                    <Chip
                                                        size="sm"
                                                        color={meta.color}
                                                        variant="flat"
                                                        className="shrink-0 h-5 text-[11px]"
                                                    >
                                                        {meta.label}
                                                    </Chip>
                                                </div>
                                                <p className="text-xs text-default-500 truncate mt-0.5">
                                                    {member.email}
                                                </p>
                                                {member.specialties.length > 0 ? (
                                                    <div className="flex flex-wrap items-center gap-1 mt-2">
                                                        {member.specialties
                                                            .slice(0, 2)
                                                            .map((spec) => (
                                                                <span
                                                                    key={spec}
                                                                    className="inline-flex items-center gap-1 rounded-full bg-default-100 px-2 py-0.5 text-[11px] font-medium text-default-700"
                                                                >
                                                                    <Icon
                                                                        icon={getInstrumentIcon(
                                                                            spec,
                                                                        )}
                                                                        width={12}
                                                                    />
                                                                    {spec}
                                                                </span>
                                                            ))}
                                                        {member.specialties
                                                            .length > 2 ? (
                                                            <span className="text-[11px] text-default-500 font-medium px-1">
                                                                +
                                                                {member
                                                                    .specialties
                                                                    .length - 2}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Columna Derecha (Desktop): Panel de Detalle */}
                <div className="hidden lg:block sticky top-[calc(var(--app-navbar-height)+1rem)] max-h-[calc(100dvh-var(--app-navbar-height)-2rem)] overflow-y-auto overscroll-contain rounded-3xl">
                    {activeSelectedMember ? (
                        <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                            <CardBody className="p-6">
                                <MemberDetailContent
                                    member={activeSelectedMember}
                                    workingId={workingId}
                                    onEdit={openEdit}
                                    onHistory={setHistoryMember}
                                    onResend={handleResend}
                                    onCopyInvite={copyInvite}
                                    onDeactivate={setMemberToDeactivate}
                                    onReactivate={handleReactivate}
                                />
                            </CardBody>
                        </Card>
                    ) : (
                        <Card className="border border-dashed border-default-300/80 bg-content1/80 shadow-soft rounded-3xl">
                            <CardBody className="flex flex-col items-center justify-center gap-4 px-8 py-16 text-center">
                                <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                    <Icon
                                        icon="material-symbols:groups-outline-rounded"
                                        width={28}
                                        aria-hidden="true"
                                    />
                                </div>
                                <div className="space-y-1.5 max-w-sm">
                                    <h2 className="text-base font-bold text-foreground">
                                        Selecciona un integrante de tu equipo
                                    </h2>
                                    <p className="text-xs sm:text-sm text-default-500 leading-relaxed">
                                        Haz clic en cualquier músico de la lista para ver sus especialidades, contacto, estado de invitación e historial de pagos.
                                    </p>
                                </div>
                                <Button
                                    color="primary"
                                    radius="full"
                                    className="font-bold shadow-soft px-5"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:person-add"
                                            width={18}
                                        />
                                    }
                                    onPress={openCreate}
                                >
                                    Agregar integrante
                                </Button>
                            </CardBody>
                        </Card>
                    )}
                </div>
            </div>

            {/* Bottom Sheet (Mobile) al tocar un integrante */}
            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar detalle" />}
                isOpen={isMobileSheetOpen && Boolean(activeSelectedMember)}
                onOpenChange={setIsMobileSheetOpen}
                size="2xl"
                scrollBehavior="inside"
                placement="bottom"
                backdrop="blur"
            >
                <ModalContent>
                    <ModalBody className="p-5">
                        {activeSelectedMember ? (
                            <MemberDetailContent
                                member={activeSelectedMember}
                                workingId={workingId}
                                onEdit={(m) => {
                                    setIsMobileSheetOpen(false);
                                    openEdit(m);
                                }}
                                onHistory={(m) => {
                                    setIsMobileSheetOpen(false);
                                    setHistoryMember(m);
                                }}
                                onResend={handleResend}
                                onCopyInvite={copyInvite}
                                onDeactivate={(m) => {
                                    setIsMobileSheetOpen(false);
                                    setMemberToDeactivate(m);
                                }}
                                onReactivate={handleReactivate}
                            />
                        ) : null}
                    </ModalBody>
                </ModalContent>
            </Modal>

            {/* Modal Crear / Editar Integrante */}
            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isFormOpen}
                onOpenChange={(open) => {
                    setIsFormOpen(open);
                    if (!open) {
                        setCreatedMember(null);
                        setInviteLink(null);
                    }
                }}
                size="2xl"
                scrollBehavior="inside"
                placement="bottom-center"
                backdrop="blur"
            >
                <ModalContent>
                    {(onClose) => (
                        <form onSubmit={handleSubmit} className="contents">
                            <ModalHeader className="flex flex-col gap-1">
                                <span>
                                    {showCreateSuccess
                                        ? "Invitación lista"
                                        : editing
                                          ? "Editar integrante"
                                          : "Agregar integrante"}
                                </span>
                                <span className="text-sm font-normal text-default-500">
                                    {showCreateSuccess
                                        ? "Comparte el enlace. Aceptará la invitación al crear su contraseña."
                                        : editing
                                          ? hasAcceptedInvite(editing)
                                              ? "Ya aceptó creando su contraseña. Puedes actualizar sus datos."
                                              : "Aún no creó su contraseña. Puedes copiar o regenerar el enlace."
                                          : "Completa sus datos. La persona recibe la invitación y decide si se une."}
                                </span>
                            </ModalHeader>
                            <ModalBody className="gap-5">
                                {showCreateSuccess && createdMember ? (
                                    <div className="flex flex-col gap-4">
                                        <div className="rounded-2xl border border-success/30 bg-success/10 px-4 py-4">
                                            <div className="flex items-start gap-3">
                                                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-success/20 text-success-text">
                                                    <Icon
                                                        icon="material-symbols:check-circle"
                                                        width={22}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-foreground">
                                                        {createdMember.fullname}
                                                    </p>
                                                    <p className="text-sm text-default-600">
                                                        {createdMember.email}
                                                    </p>
                                                    <Chip
                                                        size="sm"
                                                        color="warning"
                                                        variant="flat"
                                                        className="mt-2"
                                                    >
                                                        Pendiente de aceptar
                                                    </Chip>
                                                </div>
                                            </div>
                                        </div>

                                        {modalInviteLink ? (
                                            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-4 flex flex-col gap-3">
                                                <div>
                                                    <p className="text-sm font-semibold text-foreground">
                                                        Enlace de invitación
                                                    </p>
                                                    <p className="text-xs text-default-500 mt-1">
                                                        Válido por 14 días. Podrás
                                                        copiarlo de nuevo mientras no
                                                        cree su contraseña.
                                                    </p>
                                                </div>
                                                <p className="text-xs text-default-700 break-all rounded-xl bg-content1/80 px-3 py-2 border border-default-200">
                                                    {modalInviteLink}
                                                </p>
                                                <Button
                                                    color="primary"
                                                    radius="full"
                                                    className="self-start font-semibold"
                                                    startContent={
                                                        <Icon
                                                            icon="material-symbols:content-copy"
                                                            width={18}
                                                        />
                                                    }
                                                    onPress={() =>
                                                        copyInvite(modalInviteLink)
                                                    }
                                                >
                                                    Copiar enlace
                                                </Button>
                                            </div>
                                        ) : null}
                                    </div>
                                ) : (
                                    <>
                                        {editing && editingState ? (
                                            <div
                                                className={
                                                    editingState.key === "accepted"
                                                        ? "rounded-2xl border border-success/30 bg-success/10 px-4 py-3"
                                                        : editingState.key === "expired"
                                                          ? "rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3"
                                                          : editingState.key ===
                                                              "inactive"
                                                            ? "rounded-2xl border border-default-300 bg-default-100 px-4 py-3"
                                                            : "rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3"
                                                }
                                            >
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Chip
                                                        size="sm"
                                                        color={editingState.color}
                                                        variant="flat"
                                                    >
                                                        {editingState.label}
                                                    </Chip>
                                                    {editingState.detail ? (
                                                        <span className="text-sm text-default-600">
                                                            {editingState.detail}
                                                        </span>
                                                    ) : null}
                                                </div>
                                            </div>
                                        ) : null}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Input
                                                label="Nombre completo"
                                                labelPlacement="outside"
                                                placeholder="Ej. Carlos Mendoza"
                                                variant="bordered"
                                                radius="lg"
                                                value={form.fullname}
                                                onValueChange={(value) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        fullname: value,
                                                    }))
                                                }
                                                isRequired
                                                className="sm:col-span-2"
                                            />
                                            <Input
                                                label="Correo electrónico"
                                                labelPlacement="outside"
                                                type="email"
                                                placeholder="Ej. integrante@correo.com"
                                                description={
                                                    editing
                                                        ? "El correo no se puede cambiar"
                                                        : "Ahí recibirá la invitación"
                                                }
                                                variant="bordered"
                                                radius="lg"
                                                value={form.email}
                                                onValueChange={(value) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        email: value,
                                                    }))
                                                }
                                                isRequired
                                                isDisabled={Boolean(editing)}
                                            />
                                            <Input
                                                label="Teléfono (opcional)"
                                                labelPlacement="outside"
                                                placeholder="Ej. +51 999 888 777"
                                                variant="bordered"
                                                radius="lg"
                                                value={form.phone}
                                                onValueChange={(value) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        phone: value,
                                                    }))
                                                }
                                            />
                                        </div>

                                        <ChipListInput
                                            label="Especialidad(es)"
                                            values={form.specialties}
                                            onChange={(specialties) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    specialties,
                                                }))
                                            }
                                            placeholder="Ej. Trompeta, Voz"
                                            suggestions={INSTRUMENT_SUGGESTIONS}
                                        />

                                        <Textarea
                                            label="Notas internas (opcional)"
                                            labelPlacement="outside"
                                            placeholder="Escribe una nota interna visible solo para ti..."
                                            variant="bordered"
                                            radius="lg"
                                            value={form.notes}
                                            onValueChange={(value) =>
                                                setForm((prev) => ({
                                                    ...prev,
                                                    notes: value,
                                                }))
                                            }
                                            minRows={2}
                                        />
                                    </>
                                )}
                            </ModalBody>
                            <ModalFooter className="flex flex-wrap gap-2">
                                <Button
                                    variant="light"
                                    radius="full"
                                    className="font-medium text-default-600"
                                    onPress={() => {
                                        onClose();
                                        setCreatedMember(null);
                                        setInviteLink(null);
                                    }}
                                >
                                    {showCreateSuccess ? "Listo" : "Cancelar"}
                                </Button>
                                {!showCreateSuccess ? (
                                    <Button
                                        color="primary"
                                        type="submit"
                                        radius="full"
                                        isLoading={isSaving}
                                        className={UI.primaryButton}
                                    >
                                        {editing
                                            ? "Guardar cambios"
                                            : "Enviar invitación"}
                                    </Button>
                                ) : (
                                    <Button
                                        color="primary"
                                        variant="flat"
                                        radius="full"
                                        className="font-semibold"
                                        startContent={
                                            <Icon
                                                icon="material-symbols:content-copy"
                                                width={16}
                                            />
                                        }
                                        onPress={() => copyInvite(modalInviteLink)}
                                        isDisabled={!modalInviteLink}
                                    >
                                        Copiar enlace
                                    </Button>
                                )}
                            </ModalFooter>
                        </form>
                    )}
                </ModalContent>
            </Modal>

            <MemberPayoutHistoryModal
                member={historyMember}
                isOpen={Boolean(historyMember)}
                onOpenChange={(open) => {
                    if (!open) setHistoryMember(null);
                }}
            />
            <ConfirmDialog
                isOpen={Boolean(memberToDeactivate)}
                onOpenChange={(open) => {
                    if (!open) setMemberToDeactivate(null);
                }}
                title="¿Desactivar a este integrante?"
                description={
                    memberToDeactivate
                        ? `${memberToDeactivate.fullname} dejará de aparecer al convocar a shows. Podrás reactivarlo cuando lo necesites.`
                        : "Dejará de aparecer al convocar a shows."
                }
                confirmLabel="Desactivar integrante"
                cancelLabel="Volver"
                color="danger"
                isLoading={Boolean(
                    memberToDeactivate && workingId === memberToDeactivate.id,
                )}
                onConfirm={async () => {
                    if (!memberToDeactivate) return;
                    const target = memberToDeactivate;
                    await handleDeactivate(target);
                    setMemberToDeactivate(null);
                }}
            />
        </div>
    );
}
