"use client";

import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { useCallback, useEffect, useState } from "react";
import {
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
    Select,
    SelectItem,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AdminPageHeader from "@/components/admin/admin-page-header";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import {
    approveMusicianProfile,
    getAdminMusicians,
    getMusicianAdminDetail,
    moderateMusicianProfile,
    rejectMusicianProfile,
} from "@/lib/admin";
import { formatRelativeTime } from "@/lib/format-time";
import { resolveUploadUrl } from "@/lib/uploads";
import type { MusicianProfileAdminOut, ProfileStatus } from "@/types/api";

const STATUS_OPTIONS = [
    { key: "all", label: "Todos" },
    { key: "pending_review", label: "Documentos por revisar" },
    { key: "published", label: "Publicados" },
    { key: "rejected", label: "Documentos rechazados" },
    { key: "draft", label: "Borradores" },
];

const STATUS_LABELS: Record<string, string> = { draft: "Borrador", pending_review: "Sin publicar", published: "Publicado", rejected: "Sin publicar" };

const IDENTITY_LABELS: Record<string, string> = {
    none: "Sin documento",
    pending: "Documento por revisar",
    approved: "Verificado",
    rejected: "Documento rechazado",
};

const IDENTITY_COLOR: Record<string, "default" | "warning" | "success" | "danger"> = {
    none: "default",
    pending: "warning",
    approved: "success",
    rejected: "danger",
};

const STATUS_COLOR: Record<
    string,
    "default" | "warning" | "success" | "danger" | "primary"
> = {
    draft: "default",
    pending_review: "warning",
    published: "success",
    rejected: "danger",
};

const PAGE_SIZE = 100;

export default function AdminMusiciansPage() {
    const [profiles, setProfiles] = useState<MusicianProfileAdminOut[]>([]);
    const [selected, setSelected] = useState<MusicianProfileAdminOut | null>(null);
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
    const [status, setStatus] = useState(() => {
        if (typeof window === "undefined") return "pending_review";
        const param = new URLSearchParams(window.location.search).get("status");
        return STATUS_OPTIONS.some((opt) => opt.key === param) ? (param as string) : "pending_review";
    });
    const [q, setQ] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [confirmAction, setConfirmAction] = useState<{
        id: string;
        name: string;
        type: "approve" | "unpublish";
    } | null>(null);
    const [moderateTarget, setModerateTarget] = useState<{
        id: string;
        name: string;
        action: "unpublish" | "request_resubmit";
    } | null>(null);
    const [moderateReason, setModerateReason] = useState("");
    const [confirmBusy, setConfirmBusy] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const data = await getAdminMusicians({
                status: status === "all" ? undefined : (status as ProfileStatus),
                q: q.trim() || undefined,
                skip: 0,
                limit: PAGE_SIZE,
            });
            setProfiles(data);
            setHasMore(data.length === PAGE_SIZE);
        } catch (err) {
            setProfiles([]);
            setHasMore(false);
            setLoadError(
                err instanceof Error
                    ? err.message
                    : "No se pudieron cargar los perfiles de músicos.",
            );
        } finally {
            setLoading(false);
        }
    }, [q, status]);

    async function loadMore() {
        setLoadingMore(true);
        try {
            const data = await getAdminMusicians({
                status: status === "all" ? undefined : (status as ProfileStatus),
                q: q.trim() || undefined,
                skip: profiles.length,
                limit: PAGE_SIZE,
            });
            setProfiles((current) => [...current, ...data]);
            setHasMore(data.length === PAGE_SIZE);
        } catch (err) {
            addToast({
                title: "No se pudieron cargar más perfiles",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setLoadingMore(false);
        }
    }

    useEffect(() => {
        const t = window.setTimeout(() => {
            void load();
        }, 250);
        return () => window.clearTimeout(t);
    }, [load]);

    async function handleApprove(id: string) {
        try {
            await approveMusicianProfile(id);
            addToast({ title: "Identidad verificada", color: "success" });
            setSelected(null);
            await load();
        } catch (err: unknown) {
            addToast({
                title: "No se pudo verificar",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
            throw err;
        }
    }

    async function handleReject() {
        if (!rejectTarget) return;
        setConfirmBusy(true);
        try {
            await rejectMusicianProfile(rejectTarget.id, {
                rejection_reason: rejectionReason,
            });
            addToast({ title: "Documento rechazado", description: "El perfil sigue publicado.", color: "warning" });
            setRejectTarget(null);
            setRejectionReason("");
            setSelected(null);
            await load();
        } catch (err: unknown) {
            addToast({
                title: "No se pudo rechazar",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setConfirmBusy(false);
        }
    }

    async function handleModerate(
        id: string,
        action: "unpublish" | "request_resubmit",
        reasonText: string,
    ) {
        try {
            await moderateMusicianProfile(id, {
                action,
                reason: reasonText.trim(),
            });
            addToast({
                title: action === "unpublish" ? "Perfil despublicado" : "Documento solicitado otra vez",
                description: "Se notificó al músico por correo y en la app.",
                color: "warning",
            });
            setSelected(null);
            setModerateTarget(null);
            setModerateReason("");
            await load();
        } catch (err: unknown) {
            addToast({
                title: "No se pudo actualizar el perfil",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
            throw err;
        }
    }
    async function openDetail(id: string) {
        try {
            setSelected(await getMusicianAdminDetail(id));
            window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Intenta de nuevo.";
            addToast({ title: "Error al cargar detalle", description: message, color: "danger" });
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <AdminPageHeader
                title="Moderación de músicos"
                description="Revisa los documentos de identidad. Aprobar da la etiqueta «Verificado»; rechazar no oculta el perfil."
                actions={
                    <Chip color="primary" variant="flat">
                        {profiles.length} resultados
                    </Chip>
                }
            />

            {loadError ? (
                <div className="rounded-2xl border border-danger/30 bg-danger/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-sm font-semibold text-danger">
                            Error al cargar los perfiles
                        </p>
                        <p className="text-xs text-default-600">{loadError}</p>
                    </div>
                    <Button size="sm" color="danger" variant="flat" onPress={load}>
                        Reintentar
                    </Button>
                </div>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-3">
                <Input
                    label="Buscar"
                    placeholder="Nombre artístico, email…"
                    value={q}
                    onValueChange={setQ}
                    variant="bordered"
                    className="flex-1"
                />
                <Select
                    label="Estado"
                    selectedKeys={new Set([status])}
                    onSelectionChange={(keys) => {
                        if (keys === "all") return;
                        setStatus(Array.from(keys)[0]?.toString() ?? "all");
                    }}
                    variant="bordered"
                    className="sm:w-56"
                >
                    {STATUS_OPTIONS.map((item) => (
                        <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                </Select>
                <Button color="primary" radius="lg" className="sm:self-end" onPress={load}>
                    Actualizar
                </Button>
            </div>

            {loading ? (
                <div className="h-40 rounded-3xl border border-default-200 animate-pulse" />
            ) : profiles.length === 0 ? (
                <Card className="border border-default-200/70 shadow-soft">
                    <CardBody className="p-8 text-center text-default-500">
                        {loadError
                            ? "No se pudieron cargar los perfiles."
                            : "No hay perfiles con este filtro."}
                    </CardBody>
                </Card>
            ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {profiles.map((profile) => (
                        <Card
                            key={profile.id}
                            className="border border-default-200/70 shadow-soft"
                        >
                            <CardBody className="p-6 gap-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="text-xl font-semibold text-foreground truncate">
                                            {profile.stage_name}
                                        </h3>
                                        <p className="text-sm text-default-500 truncate">
                                            {profile.user_fullname} · {profile.user_email}
                                        </p>
                                    </div>
                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                        <Chip
                                            size="sm"
                                            variant="flat"
                                            color={STATUS_COLOR[profile.status] ?? "default"}
                                        >
                                            {STATUS_LABELS[profile.status] ?? profile.status}
                                        </Chip>
                                        <Chip
                                            size="sm"
                                            variant="flat"
                                            color={IDENTITY_COLOR[profile.identity_status ?? "none"]}
                                        >
                                            {IDENTITY_LABELS[profile.identity_status ?? "none"]}
                                        </Chip>
                                        {profile.identity_submitted_at ? (
                                            <span className="text-xs text-default-500">
                                                Documento enviado {formatRelativeTime(profile.identity_submitted_at)}
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                                <p className="text-sm text-default-600 line-clamp-3">
                                    {profile.bio}
                                </p>
                                {profile.identity_status === "rejected" && profile.identity_rejection_reason ? (
                                    <p className="text-sm text-danger">
                                        Motivo del rechazo: {profile.identity_rejection_reason}
                                    </p>
                                ) : null}
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        size="sm"
                                        variant="flat"
                                        onPress={() => openDetail(profile.id)}
                                    >
                                        Ver detalle
                                    </Button>
                                    {profile.identity_status === "pending" ||
                                    profile.identity_status === "rejected" ? (
                                        <Button
                                            size="sm"
                                            color="success"
                                            onPress={() =>
                                                setConfirmAction({
                                                    id: profile.id,
                                                    name: profile.stage_name || profile.user_fullname || "este perfil",
                                                    type: "approve",
                                                })
                                            }
                                        >
                                            Verificar identidad
                                        </Button>
                                    ) : null}
                                    {profile.identity_status === "pending" ? (
                                        <Button
                                            size="sm"
                                            color="danger"
                                            variant="flat"
                                            onPress={() => {
                                                setRejectionReason("");
                                                setRejectTarget({
                                                    id: profile.id,
                                                    name: profile.stage_name || profile.user_fullname || "este músico",
                                                });
                                            }}
                                        >
                                            Rechazar documento
                                        </Button>
                                    ) : null}
                                    {profile.status === "published" ? (
                                        <Button
                                            size="sm"
                                            color="warning"
                                            variant="flat"
                                            onPress={() => {
                                                setModerateReason("");
                                                setModerateTarget({
                                                    id: profile.id,
                                                    name: profile.stage_name || profile.user_fullname || "este perfil",
                                                    action: "unpublish",
                                                });
                                            }}
                                        >
                                            Despublicar
                                        </Button>
                                    ) : null}
                                </div>
                            </CardBody>
                        </Card>
                    ))}
                </div>
            )}

            {hasMore && !loading ? (
                <div className="flex justify-center">
                    <Button
                        variant="flat"
                        color="primary"
                        radius="lg"
                        isLoading={loadingMore}
                        onPress={loadMore}
                    >
                        Cargar más ({profiles.length} mostrados)
                    </Button>
                </div>
            ) : null}

            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />} isOpen={!!selected && !rejectTarget && !moderateTarget} onOpenChange={(open) => { if (!open) setSelected(null); }} size="2xl">
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-1">
                                {selected?.stage_name}
                            </ModalHeader>
                            <ModalBody>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-default-600">
                                    <p>
                                        <strong className="text-foreground">Ciudad:</strong>{" "}
                                        {selected?.location_city}
                                    </p>
                                    <p>
                                        <strong className="text-foreground">Zona:</strong>{" "}
                                        {selected?.location_zone}
                                    </p>
                                    <p>
                                        <strong className="text-foreground">Géneros:</strong>{" "}
                                        {selected?.genres?.join(", ") || "Ninguno"}
                                    </p>
                                    <p>
                                        <strong className="text-foreground">Instrumentos:</strong>{" "}
                                        {selected?.instruments?.join(", ") || "Ninguno"}
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-3 pt-2">
                                    {selected?.id_document_url ? (
                                        <a
                                            href={resolveUploadUrl(selected.id_document_url) ?? "#"}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 rounded-xl border border-default-200 bg-default-50 px-3 py-2 text-sm font-medium text-primary hover:bg-default-100 transition-colors"
                                        >
                                            <Icon icon="material-symbols:badge-outline" width={18} />
                                            <span>Ver documento de identidad</span>
                                            <Icon icon="material-symbols:open-in-new" width={14} className="text-default-400" />
                                        </a>
                                    ) : null}
                                    {selected?.contract_pdf_url ? (
                                        <a
                                            href={resolveUploadUrl(selected.contract_pdf_url) ?? "#"}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 rounded-xl border border-default-200 bg-default-50 px-3 py-2 text-sm font-medium text-primary hover:bg-default-100 transition-colors"
                                        >
                                            <Icon icon="material-symbols:picture-as-pdf" width={18} className="text-danger" />
                                            <span>Ver contrato PDF</span>
                                            <Icon icon="material-symbols:open-in-new" width={14} className="text-default-400" />
                                        </a>
                                    ) : null}
                                    {selected?.profile_image_url ? (
                                        <a
                                            href={resolveUploadUrl(selected.profile_image_url) ?? "#"}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 rounded-xl border border-default-200 bg-default-50 px-3 py-2 text-sm font-medium text-primary hover:bg-default-100 transition-colors"
                                        >
                                            <Icon icon="material-symbols:image-outline" width={18} />
                                            <span>Ver foto de perfil</span>
                                            <Icon icon="material-symbols:open-in-new" width={14} className="text-default-400" />
                                        </a>
                                    ) : null}
                                </div>
                                {selected?.gallery_images && selected.gallery_images.length > 0 ? (
                                    <div className="flex flex-col gap-1.5 pt-2">
                                        <p className="text-xs font-semibold text-default-500 uppercase tracking-wide">
                                            Galería ({selected.gallery_images.length})
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {selected.gallery_images.map((gUrl, idx) => {
                                                const resolvedGUrl = resolveUploadUrl(gUrl);
                                                if (!resolvedGUrl) return null;
                                                    return (
                                                        <a
                                                            key={`${gUrl}-${idx}`}
                                                            href={resolvedGUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="group relative h-14 w-14 overflow-hidden rounded-lg border border-default-200"
                                                        title="Ver foto en tamaño completo"
                                                    >
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={resolvedGUrl}
                                                            alt={`Galería ${idx + 1}`}
                                                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                                        />
                                                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                                                            <Icon icon="material-symbols:open-in-new" width={14} className="text-white" />
                                                        </div>
                                                    </a>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : null}
                            </ModalBody>
                            <ModalFooter className="flex-wrap justify-between">
                                <div className="flex gap-2">
                                    {selected?.identity_status === "pending" ? (
                                        <>
                                            <Button
                                                size="sm"
                                                color="success"
                                                variant="solid"
                                                onPress={async () => {
                                                    try {
                                                        await handleApprove(selected.id);
                                                        onClose();
                                                    } catch {
                                                        // Toast already shown by handleApprove
                                                    }
                                                }}
                                            >
                                                Verificar identidad
                                            </Button>
                                            <Button
                                                size="sm"
                                                color="danger"
                                                variant="flat"
                                                onPress={() => {
                                                    setRejectionReason("");
                                                    setRejectTarget({
                                                        id: selected.id,
                                                        name: selected.stage_name || selected.fullname || "este músico",
                                                    });
                                                }}
                                            >
                                                Rechazar documento
                                            </Button>
                                        </>
                                    ) : null}
                                    {selected?.status === "published" ? (
                                        <>
                                            <Button
                                                size="sm"
                                                color="warning"
                                                variant="flat"
                                                onPress={() => {
                                                    setModerateReason("");
                                                    setModerateTarget({
                                                        id: selected.id,
                                                        name: selected.stage_name || selected.fullname || "este músico",
                                                        action: "unpublish",
                                                    });
                                                }}
                                            >
                                                Despublicar
                                            </Button>
                                            <Button
                                                size="sm"
                                                color="secondary"
                                                variant="flat"
                                                onPress={() => {
                                                    setModerateReason("");
                                                    setModerateTarget({
                                                        id: selected.id,
                                                        name: selected.stage_name || selected.fullname || "este músico",
                                                        action: "request_resubmit",
                                                    });
                                                }}
                                            >
                                                Pedir documento otra vez
                                            </Button>
                                        </>
                                    ) : null}
                                </div>
                                <Button color="primary" variant="light" onPress={onClose}>
                                    Cerrar
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>

            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />} isOpen={rejectTarget != null} onOpenChange={(open) => { if (!open) setRejectTarget(null); }}>
                <ModalContent>
                    <ModalHeader>Rechazar el documento de {rejectTarget?.name}</ModalHeader>
                    <ModalBody>
                        <Textarea
                            label="Motivo del rechazo (obligatorio)"
                            placeholder="Explica claramente qué debe corregir el músico..."
                            value={rejectionReason}
                            onValueChange={setRejectionReason}
                            variant="bordered"
                            description="Mínimo 5 caracteres. El músico verá este motivo en su panel y su correo. Su perfil sigue publicado."
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setRejectTarget(null)}>
                            Cancelar
                        </Button>
                        <Button color="danger" isDisabled={rejectionReason.trim().length < 5} isLoading={confirmBusy} onPress={handleReject}>
                            Rechazar documento
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={moderateTarget != null}
                onOpenChange={(open) => {
                    if (!open) {
                        setModerateTarget(null);
                        setModerateReason("");
                    }
                }}
            >
                <ModalContent>
                    <ModalHeader>
                        {moderateTarget?.action === "unpublish"
                            ? "Despublicar perfil de músico"
                            : "Pedir el documento otra vez"}
                    </ModalHeader>
                    <ModalBody className="gap-3">
                        <p className="text-sm text-default-600">
                            Se notificará por correo y en la app a{" "}
                            <strong>{moderateTarget?.name}</strong> con el motivo indicado.
                        </p>
                        <Textarea
                            label="Motivo (obligatorio)"
                            placeholder="Ej. Foto de documento borrosa o información incompleta..."
                            value={moderateReason}
                            onValueChange={setModerateReason}
                            variant="bordered"
                            minRows={3}
                            description="Mínimo 5 caracteres."
                        />
                    </ModalBody>
                    <ModalFooter>
                        <Button
                            variant="light"
                            onPress={() => {
                                setModerateTarget(null);
                                setModerateReason("");
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            color={moderateTarget?.action === "unpublish" ? "warning" : "secondary"}
                            isDisabled={moderateReason.trim().length < 5}
                            isLoading={confirmBusy}
                            onPress={async () => {
                                if (!moderateTarget) return;
                                setConfirmBusy(true);
                                try {
                                    await handleModerate(moderateTarget.id, moderateTarget.action, moderateReason);
                                } catch {
                                    // toast ya mostrado
                                } finally {
                                    setConfirmBusy(false);
                                }
                            }}
                        >
                            {moderateTarget?.action === "unpublish" ? "Despublicar" : "Pedir documento"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <ConfirmDialog
                isOpen={confirmAction != null && confirmAction.type === "approve"}
                onOpenChange={(open) => {
                    if (!open) setConfirmAction(null);
                }}
                title="¿Verificar la identidad?"
                description={`Los perfiles de ${confirmAction?.name ?? "este músico"} mostrarán la etiqueta «Verificado».`}
                confirmLabel="Verificar"
                color="success"
                isLoading={confirmBusy}
                onConfirm={async () => {
                    if (!confirmAction) return;
                    setConfirmBusy(true);
                    try {
                        await handleApprove(confirmAction.id);
                        setConfirmAction(null);
                    } catch {
                        // El toast ya fue emitido por handleApprove
                    } finally {
                        setConfirmBusy(false);
                    }
                }}
            />
        </div>
    );
}
