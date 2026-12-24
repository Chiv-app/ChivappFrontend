"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
    Textarea,
    addToast,
} from "@heroui/react";
import FileUploadField from "@/components/ui/file-upload-field";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    getAdminRefunds,
    markAdminCancellationRefundSent,
    refundAdminPayment,
    sendAdminRefundTransfer,
} from "@/lib/admin";
import { formatCurrency } from "@/lib/booking-labels";
import { formatPeruDate } from "@/lib/date-utils";
import { formatRelativeTime } from "@/lib/format-time";
import type { AdminRefundKind, AdminRefundTask } from "@/types/api";

const KIND_LABEL: Record<AdminRefundKind, string> = {
    cancellation_approval: "Cancelación",
    cancellation_transfer: "Cancelación",
    complaint_transfer: "Reclamo resuelto",
    payment_return: "Cobro por devolver",
};

export type RefundTransferTarget = Pick<
    AdminRefundTask,
    "kind" | "booking_id" | "payment_id" | "amount"
> &
    Partial<Pick<AdminRefundTask, "contractor_name" | "contractor_email" | "contractor_phone">>;

/** Registra un reembolso ya transferido. Sirve en «Reembolsos» y en «Por hacer». */
export function RefundTransferModal({
    target,
    onClose,
    onSent,
}: {
    target: RefundTransferTarget | null;
    onClose: () => void;
    onSent: () => void | Promise<void>;
}) {
    const [reference, setReference] = useState("");
    const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [shownFor, setShownFor] = useState<RefundTransferTarget | null>(null);

    if (target !== shownFor) {
        setShownFor(target);
        if (target) {
            setReference("");
            setEvidenceUrl(null);
            setNotes("");
            setError(null);
        }
    }

    // En una queja el cliente confirma con el comprobante a la vista, por eso es obligatorio.
    const needsEvidence = target?.kind === "complaint_transfer";
    const canSave = needsEvidence ? Boolean(evidenceUrl) : reference.trim().length >= 3;
    const contact = [target?.contractor_phone, target?.contractor_email].filter(Boolean).join(" · ");

    async function save() {
        if (!target || saving || !canSave) return;
        setSaving(true);
        setError(null);
        try {
            if (target.kind === "complaint_transfer") {
                await sendAdminRefundTransfer(target.booking_id, {
                    evidence_url: evidenceUrl!,
                    notes: notes.trim() || null,
                });
            } else if (target.kind === "payment_return") {
                await refundAdminPayment(target.payment_id!, reference.trim());
            } else {
                await markAdminCancellationRefundSent(target.booking_id, {
                    reference: reference.trim(),
                    notes: notes.trim() || null,
                });
            }
            addToast({
                title: "Envío registrado",
                description: needsEvidence
                    ? "El cliente recibió el aviso para confirmar que le llegó."
                    : "Salió de la lista por transferir.",
                color: "success",
            });
            onClose();
            await onSent();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo registrar. Intenta de nuevo.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={target != null}
            onOpenChange={(open) => {
                if (!open && !saving) onClose();
            }}
            isDismissable={!saving}
            size="lg"
            placement="center"
            scrollBehavior="inside"
        >
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">
                    Registrar reembolso
                    <span className="text-sm font-normal text-default-500">
                        Transfiere {formatCurrency(target?.amount ?? 0)} a{" "}
                        {target?.contractor_name || "tu cliente"} y registra aquí la operación.
                        Mercado Pago no lo devuelve solo.
                    </span>
                </ModalHeader>
                <ModalBody className="gap-4">
                    {contact ? (
                        <p className="break-all rounded-xl border border-default-200 bg-content2/40 p-3 text-sm">
                            <span className="text-default-500">Contacto del cliente: </span>
                            <strong>{contact}</strong>
                        </p>
                    ) : null}
                    {needsEvidence ? (
                        <FileUploadField
                            label="Comprobante de la transferencia"
                            value={evidenceUrl}
                            onChange={setEvidenceUrl}
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            privateUpload
                        />
                    ) : (
                        <Input
                            label="Número de operación"
                            placeholder="Ej. 00451239"
                            value={reference}
                            onValueChange={setReference}
                            variant="bordered"
                            maxLength={200}
                            isRequired
                            isDisabled={saving}
                        />
                    )}
                    {target?.kind !== "payment_return" ? (
                        <Textarea
                            label="Notas (opcional)"
                            value={notes}
                            onValueChange={setNotes}
                            variant="bordered"
                            minRows={2}
                            maxLength={1000}
                            isDisabled={saving}
                        />
                    ) : null}
                    {error ? (
                        <p
                            role="alert"
                            className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger-text"
                        >
                            {error}
                        </p>
                    ) : null}
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" className="min-h-11" onPress={onClose} isDisabled={saving}>
                        Volver
                    </Button>
                    <Button
                        color="primary"
                        className="min-h-11 font-semibold"
                        isLoading={saving}
                        isDisabled={!canSave}
                        onPress={save}
                    >
                        Registrar envío
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

function RefundCard({
    task,
    onRegister,
}: {
    task: AdminRefundTask;
    onRegister: (task: AdminRefundTask) => void;
}) {
    const approval = task.kind === "cancellation_approval";
    return (
        <Card className="border border-default-200 shadow-soft">
            <CardBody className="gap-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{task.contractor_name || "Cliente"}</p>
                            <Chip size="sm" variant="flat">
                                {KIND_LABEL[task.kind]}
                            </Chip>
                        </div>
                        <p className="break-all text-xs text-default-500">
                            {[task.contractor_phone, task.contractor_email]
                                .filter(Boolean)
                                .join(" · ")}
                        </p>
                        <p className="mt-1 text-sm text-default-600">
                            {task.event_type} ·{" "}
                            {formatPeruDate(task.event_date, {
                                timeZone: "America/Lima",
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                            })}
                            {task.musician_name ? ` · ${task.musician_name}` : ""}
                        </p>
                    </div>
                    <div className="text-right">
                        <p className="text-xl font-bold tabular-nums">
                            {formatCurrency(task.amount)}
                        </p>
                        <p className="text-xs text-default-500">{formatRelativeTime(task.since)}</p>
                    </div>
                </div>
                {task.detail ? (
                    <p className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm">
                        {task.detail}
                    </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                    {approval ? null : (
                        <Button
                            color="primary"
                            radius="lg"
                            className="min-h-11 font-semibold"
                            onPress={() => onRegister(task)}
                        >
                            Registrar envío
                        </Button>
                    )}
                    <Button
                        as={Link}
                        href={`/admin/bookings/${task.booking_id}`}
                        color={approval ? "primary" : "default"}
                        variant={approval ? "solid" : "flat"}
                        radius="lg"
                        className="min-h-11 font-semibold"
                    >
                        {approval ? "Revisar y aprobar" : "Ver reserva"}
                    </Button>
                </div>
            </CardBody>
        </Card>
    );
}

/** Reembolsos sin cerrar: siguen aquí hasta registrar el envío. */
export default function AdminRefundQueue({
    onChanged,
}: {
    onChanged?: () => void | Promise<void>;
}) {
    const [tasks, setTasks] = useState<AdminRefundTask[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [target, setTarget] = useState<AdminRefundTask | null>(null);

    const load = useCallback(async () => {
        try {
            setTasks(await getAdminRefunds());
            setLoadError(null);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : "Intenta de nuevo.");
        }
    }, []);

    useEffect(() => {
        const t = window.setTimeout(() => void load(), 0);
        return () => window.clearTimeout(t);
    }, [load]);

    if (loadError) {
        return (
            <Card className="border border-danger/30 bg-danger/5">
                <CardBody className="flex flex-row flex-wrap items-center justify-between gap-3 p-4">
                    <p className="text-sm text-danger-text">
                        No se pudieron cargar los reembolsos. {loadError}
                    </p>
                    <Button
                        color="danger"
                        variant="flat"
                        className="min-h-11"
                        onPress={() => void load()}
                    >
                        Reintentar
                    </Button>
                </CardBody>
            </Card>
        );
    }
    if (!tasks) {
        return (
            <div
                className="h-48 animate-pulse rounded-3xl border border-default-200 bg-content1"
                aria-label="Cargando reembolsos"
            />
        );
    }

    const toTransfer = tasks.filter((task) => task.kind !== "cancellation_approval");
    const toApprove = tasks.filter((task) => task.kind === "cancellation_approval");
    const sections = [
        {
            title: "Por transferir",
            empty: "No hay reembolsos por transferir.",
            help: "Transfiérelos por tu cuenta y registra la operación. Siguen aquí hasta entonces.",
            items: toTransfer,
        },
        {
            title: "Por aprobar",
            empty: "No hay reembolsos por aprobar.",
            help: "Cancelaciones que esperan tu decisión sobre el monto.",
            items: toApprove,
        },
    ];

    return (
        <div className="flex flex-col gap-6">
            {sections.map((section) => (
                <section key={section.title} className="flex flex-col gap-3">
                    <div>
                        <h2 className="text-lg font-bold">
                            {section.title}{" "}
                            <span className="text-default-500">({section.items.length})</span>
                        </h2>
                        <p className="text-sm text-default-500">{section.help}</p>
                    </div>
                    {section.items.length === 0 ? (
                        <Card className="border border-default-200">
                            <CardBody className="p-6 text-center text-sm text-default-500">
                                {section.empty}
                            </CardBody>
                        </Card>
                    ) : (
                        section.items.map((task) => (
                            <RefundCard key={task.id} task={task} onRegister={setTarget} />
                        ))
                    )}
                </section>
            ))}
            <RefundTransferModal
                target={target}
                onClose={() => {
                    setTarget(null);
                    void load();
                }}
                onSent={() => onChanged?.()}
            />
        </div>
    );
}
