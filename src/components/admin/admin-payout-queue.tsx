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
import { Icon } from "@iconify/react";
import MusicianPayoutAccount from "@/components/admin/musician-payout-account";
import FileUploadField from "@/components/ui/file-upload-field";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    getAdminPayables,
    getAdminSettlementsExportUrl,
    registerMusicianPayout,
    requestMusicianPayoutAccount,
} from "@/lib/admin";
import { formatCurrency } from "@/lib/booking-labels";
import { formatDateTime, formatPeruDate } from "@/lib/date-utils";
import { formatRelativeTime } from "@/lib/format-time";
import type { AdminPayableMusician, AdminPayableShow } from "@/types/api";

const shortDate = (value: string) =>
    formatPeruDate(value, {
        timeZone: "America/Lima",
        day: "numeric",
        month: "short",
        year: "numeric",
    });

const countShows = (count: number) => (count === 1 ? "1 show" : `${count} shows`);

const HELD_LABEL: Record<string, string> = {
    complaint: "Reclamo abierto",
    mediation: "Mercado Pago revisa el cobro",
    refund_review: "Reembolso en revisión",
    claim_window: "En plazo de reclamo",
};

function heldExplanation(show: AdminPayableShow): string {
    if (show.held_reason === "claim_window") {
        return show.available_at
            ? `El cliente puede reclamar hasta el ${formatDateTime(show.available_at)}`
            : "El cliente todavía puede reclamar";
    }
    if (show.held_reason === "mediation") {
        return "Se podrá pagar cuando Mercado Pago cierre la revisión";
    }
    return show.held_detail || "Se podrá pagar cuando se resuelva";
}

function ShowLine({ show }: { show: AdminPayableShow }) {
    return (
        <li className="flex items-start justify-between gap-3 py-2 text-sm">
            <span className="min-w-0">
                <Link
                    href={`/admin/bookings/${show.booking_id}`}
                    className="font-medium text-foreground hover:underline"
                >
                    {show.event_type}
                </Link>
                <span className="block text-xs text-default-500">
                    {shortDate(show.event_date)}
                    {show.contractor_name ? ` · ${show.contractor_name}` : ""}
                </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
                {formatCurrency(show.amount)}
            </span>
        </li>
    );
}

/** Registra una transferencia hecha fuera de Chivapp. Sirve en «Por pagar» y en «Por hacer». */
export function MusicianPayoutModal({
    row,
    onClose,
    onPaid,
}: {
    row: AdminPayableMusician | null;
    onClose: () => void;
    onPaid: () => void | Promise<void>;
}) {
    const [reference, setReference] = useState("");
    const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [shownFor, setShownFor] = useState<AdminPayableMusician | null>(null);

    if (row !== shownFor) {
        setShownFor(row);
        if (row) {
            setReference("");
            setEvidenceUrl(null);
            setNotes("");
            setError(null);
        }
    }

    const transfers = (row?.net_amount ?? 0) > 0;
    const canSave = !transfers || reference.trim().length >= 3;

    async function save() {
        if (!row || saving || !canSave) return;
        setSaving(true);
        setError(null);
        try {
            const result = await registerMusicianPayout(row.musician_id, {
                booking_ids: row.shows.map((show) => show.booking_id),
                expected_amount: row.net_amount,
                reference: reference.trim() || null,
                evidence_url: evidenceUrl,
                notes: notes.trim() || null,
            });
            addToast({
                title: result.already_registered
                    ? "Este pago ya estaba registrado"
                    : transfers
                      ? "Pago registrado"
                      : "Descuento registrado",
                description: result.already_registered
                    ? "No se registró dos veces."
                    : `${countShows(result.booking_ids.length)} de ${row.musician_name} salieron de la lista. Le avisamos.`,
                color: "success",
            });
            onClose();
            await onPaid();
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo registrar. Intenta de nuevo.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={row != null}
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
                    Pagar a {row?.musician_name}
                    <span className="text-sm font-normal text-default-500">
                        Primero transfiere por tu cuenta y luego registra aquí la operación.
                    </span>
                </ModalHeader>
                <ModalBody className="gap-4">
                    <div>
                        <ul className="divide-y divide-default-200">
                            {row?.shows.map((show) => (
                                <ShowLine key={show.booking_id} show={show} />
                            ))}
                        </ul>
                        {(row?.chargeback_debt ?? 0) > 0 ? (
                            <p className="flex items-start justify-between gap-3 border-t border-default-200 py-2 text-sm text-warning-text">
                                <span>Descuento por un cobro que Mercado Pago revirtió</span>
                                <span className="shrink-0 font-semibold tabular-nums">
                                    −{" "}
                                    {formatCurrency(
                                        Math.min(row?.chargeback_debt ?? 0, row?.gross_amount ?? 0),
                                    )}
                                </span>
                            </p>
                        ) : null}
                        <p className="flex items-center justify-between gap-3 border-t border-default-200 pt-3">
                            <span className="font-semibold">Transfiere</span>
                            <span className="text-2xl font-bold tabular-nums">
                                {formatCurrency(row?.net_amount ?? 0)}
                            </span>
                        </p>
                    </div>
                    {transfers ? (
                        <>
                            <MusicianPayoutAccount payout={row?.payout_info} />
                            <Input
                                label="Número de operación"
                                placeholder="Ej. 00451239"
                                value={reference}
                                onValueChange={setReference}
                                variant="bordered"
                                maxLength={100}
                                isRequired
                                isDisabled={saving}
                                description="El músico lo verá en su historial."
                            />
                            <FileUploadField
                                label="Comprobante (opcional)"
                                value={evidenceUrl}
                                onChange={setEvidenceUrl}
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                privateUpload
                            />
                        </>
                    ) : (
                        <p className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-default-700">
                            No hay nada que transferir: el descuento cubre todo el monto. Al
                            confirmar, los shows quedan cerrados y la deuda baja.
                        </p>
                    )}
                    <Textarea
                        label="Notas internas (opcional)"
                        value={notes}
                        onValueChange={setNotes}
                        variant="bordered"
                        minRows={2}
                        maxLength={1000}
                        isDisabled={saving}
                    />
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
                        {transfers ? "Marcar como pagado" : "Registrar descuento"}
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

export function AskAccountButton({
    musicianId,
    requestedAt,
    onAsked,
    className = "",
}: {
    musicianId: string;
    requestedAt: string | null;
    onAsked?: () => void | Promise<void>;
    className?: string;
}) {
    const [busy, setBusy] = useState(false);
    const [asked, setAsked] = useState<string | null>(null);
    const last = asked ?? requestedAt;

    async function ask() {
        setBusy(true);
        try {
            const result = await requestMusicianPayoutAccount(musicianId);
            setAsked(result.requested_at);
            addToast({
                title: result.sent_now ? "Cuenta pedida" : "Ya se la pediste hoy",
                description: result.sent_now
                    ? "Le llegó un aviso en la aplicación."
                    : "Puedes volver a avisarle mañana.",
                color: result.sent_now ? "success" : "warning",
            });
        } catch (err) {
            addToast({
                title: "No se pudo pedir la cuenta",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
            await onAsked?.();
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className={`flex flex-col gap-1 ${className}`}>
            <Button
                color="warning"
                variant="flat"
                radius="lg"
                className="min-h-11 font-semibold"
                isLoading={busy}
                onPress={ask}
            >
                {last ? "Volver a pedir cuenta" : "Pedir cuenta"}
            </Button>
            {last ? (
                <span className="text-center text-xs text-default-500">
                    Pedida {formatRelativeTime(last)}
                </span>
            ) : null}
        </div>
    );
}

/** Una sola cola: cada músico con sus shows, un monto y una cuenta de destino. */
export default function AdminPayoutQueue({
    focusMusicianId,
    onChanged,
    onOpenComplaint,
}: {
    focusMusicianId?: string | null;
    onChanged?: () => void | Promise<void>;
    onOpenComplaint: (bookingId: string) => void;
}) {
    const [rows, setRows] = useState<AdminPayableMusician[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [paying, setPaying] = useState<AdminPayableMusician | null>(null);

    const load = useCallback(async () => {
        try {
            setRows(await getAdminPayables());
            setLoadError(null);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : "Intenta de nuevo.");
        }
    }, []);

    useEffect(() => {
        const t = window.setTimeout(() => void load(), 0);
        return () => window.clearTimeout(t);
    }, [load]);

    useEffect(() => {
        if (!rows || !focusMusicianId) return;
        document
            .getElementById(`payable-${focusMusicianId}`)
            ?.scrollIntoView({ block: "center" });
    }, [rows, focusMusicianId]);

    if (loadError) {
        return (
            <Card className="border border-danger/30 bg-danger/5">
                <CardBody className="flex flex-row flex-wrap items-center justify-between gap-3 p-4">
                    <p className="text-sm text-danger-text">
                        No se pudo cargar la lista por pagar. {loadError}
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
    if (!rows) {
        return (
            <div
                className="h-48 animate-pulse rounded-3xl border border-default-200 bg-content1"
                aria-label="Cargando músicos por pagar"
            />
        );
    }

    const ready = rows.filter((row) => row.shows.length > 0);
    const readyTotal = ready.reduce((sum, row) => sum + row.net_amount, 0);

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold">Por pagar</h2>
                    <p className="text-sm text-default-500">
                        {ready.length === 0
                            ? "No hay pagos listos."
                            : `${ready.length === 1 ? "1 músico" : `${ready.length} músicos`} · ${formatCurrency(readyTotal)} listos`}
                    </p>
                </div>
                <Button
                    as="a"
                    href={getAdminSettlementsExportUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="flat"
                    className="min-h-11"
                    isDisabled={ready.length === 0}
                    startContent={<Icon icon="material-symbols:download" className="text-base" />}
                >
                    Exportar por pagar (CSV)
                </Button>
            </div>

            {rows.length === 0 ? (
                <Card className="border border-default-200">
                    <CardBody className="p-8 text-center text-sm text-default-500">
                        Todo al día. Aquí aparecen los músicos cuando sus shows terminan y vence el
                        plazo de reclamo del cliente.
                    </CardBody>
                </Card>
            ) : null}

            {rows.map((row) => (
                <Card
                    key={row.musician_id}
                    id={`payable-${row.musician_id}`}
                    className={`border shadow-soft ${
                        focusMusicianId === row.musician_id
                            ? "border-primary"
                            : "border-default-200"
                    }`}
                >
                    <CardBody className="gap-3 p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-semibold">{row.musician_name}</p>
                                <p className="break-all text-xs text-default-500">
                                    {[row.musician_email, row.musician_phone]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </p>
                                {row.pending_request ? (
                                    <Chip size="sm" variant="flat" color="warning" className="mt-2">
                                        Pidió su retiro {formatRelativeTime(row.pending_request.created_at)}
                                    </Chip>
                                ) : null}
                            </div>
                            {row.shows.length > 0 ? (
                                <div className="sm:text-right">
                                    <p className="text-xl font-bold tabular-nums">
                                        {formatCurrency(row.net_amount)}
                                    </p>
                                    <p className="text-xs text-default-500">
                                        {countShows(row.shows.length)}
                                    </p>
                                </div>
                            ) : (
                                <Chip size="sm" variant="flat">
                                    Nada por pagar todavía
                                </Chip>
                            )}
                        </div>

                        {row.shows.length > 0 ? (
                            <>
                                <ul className="divide-y divide-default-200 border-t border-default-200">
                                    {row.shows.map((show) => (
                                        <ShowLine key={show.booking_id} show={show} />
                                    ))}
                                </ul>
                                {row.chargeback_debt > 0 ? (
                                    <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
                                        Se descuentan{" "}
                                        <strong>
                                            {formatCurrency(
                                                Math.min(row.chargeback_debt, row.gross_amount),
                                            )}
                                        </strong>{" "}
                                        por un cobro que Mercado Pago revirtió después de pagarle.
                                    </p>
                                ) : null}
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-sm">
                                        <span className="text-default-500">Destino: </span>
                                        {row.destination ? (
                                            <strong className="break-all">{row.destination}</strong>
                                        ) : (
                                            <strong className="text-warning-text">
                                                Sin cuenta de cobro
                                            </strong>
                                        )}
                                    </p>
                                    {row.destination || row.net_amount <= 0 ? (
                                        <Button
                                            color="primary"
                                            radius="lg"
                                            className="min-h-11 shrink-0 font-semibold"
                                            onPress={() => setPaying(row)}
                                        >
                                            Registrar pago
                                        </Button>
                                    ) : (
                                        <AskAccountButton
                                            className="shrink-0"
                                            musicianId={row.musician_id}
                                            requestedAt={row.account_requested_at}
                                            onAsked={load}
                                        />
                                    )}
                                </div>
                            </>
                        ) : null}

                        {row.held.length > 0 ? (
                            <div className="rounded-xl border border-default-200 bg-content2/40 px-3 py-2">
                                <p className="text-xs font-semibold text-default-500">
                                    Retenido, aún no se paga
                                </p>
                                <ul className="divide-y divide-default-200">
                                    {row.held.map((show) => (
                                        <li
                                            key={show.booking_id}
                                            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
                                        >
                                            <div className="min-w-0 flex-1 basis-48">
                                                <p className="font-medium">
                                                    {show.event_type} · {shortDate(show.event_date)}
                                                </p>
                                                <p className="text-xs text-default-500">
                                                    <strong>
                                                        {HELD_LABEL[show.held_reason ?? ""] ??
                                                            "Retenido"}
                                                    </strong>
                                                    . {heldExplanation(show)}
                                                </p>
                                            </div>
                                            <span className="font-semibold tabular-nums">
                                                {formatCurrency(show.amount)}
                                            </span>
                                            {show.held_reason === "complaint" ? (
                                                <Button
                                                    variant="flat"
                                                    className="min-h-11"
                                                    onPress={() => onOpenComplaint(show.booking_id)}
                                                >
                                                    Ver reclamo
                                                </Button>
                                            ) : (
                                                <Button
                                                    as={Link}
                                                    href={`/admin/bookings/${show.booking_id}`}
                                                    variant="flat"
                                                    className="min-h-11"
                                                >
                                                    Ver reserva
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : null}
                    </CardBody>
                </Card>
            ))}

            <MusicianPayoutModal
                row={paying}
                onClose={() => {
                    setPaying(null);
                    // Si el servidor rechazó el monto, la lista vuelve con lo vigente.
                    void load();
                }}
                onPaid={() => onChanged?.()}
            />
        </div>
    );
}
