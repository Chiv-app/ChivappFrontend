"use client";

import { useState } from "react";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Link,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { formatCurrency } from "@/lib/booking-labels";
import { formatDateTime } from "@/lib/date-utils";
import type { PayoutRequestOut } from "@/types/api";

/** La cuenta de cobro se edita dentro de «Ubicación y tarifas». */
export const PAYOUT_ACCOUNT_HREF = "/musician/profile?section=location_pricing";

const STATUS: Record<
    string,
    { label: string; color: "warning" | "success" | "danger" | "default" }
> = {
    pending: { label: "En proceso", color: "warning" },
    processed: { label: "Pagado", color: "success" },
    rejected: { label: "Rechazado", color: "danger" },
    closed: { label: "Cerrado", color: "default" },
};

/** Muestra cuánto y a dónde antes de pedir el retiro. */
export function PayoutConfirmModal({
    isOpen,
    amount,
    destination,
    chargebackDebt = 0,
    isLoading,
    onClose,
    onConfirm,
}: {
    isOpen: boolean;
    amount: number;
    destination: string;
    chargebackDebt?: number;
    isLoading: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) {
    return (
        <Modal
            closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open && !isLoading) onClose();
            }}
            isDismissable={!isLoading}
            placement="center"
            size="md"
        >
            <ModalContent>
                <ModalHeader>¿Pedir este retiro?</ModalHeader>
                <ModalBody>
                    <dl className="divide-y divide-default-200 rounded-2xl border border-default-200 px-4">
                        <div className="flex items-center justify-between gap-3 py-3">
                            <dt className="text-sm text-default-500">Recibirás</dt>
                            <dd className="text-xl font-bold tabular-nums">
                                {formatCurrency(amount)}
                            </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3 py-3">
                            <dt className="shrink-0 text-sm text-default-500">En tu cuenta</dt>
                            <dd className="break-all text-right font-semibold">{destination}</dd>
                        </div>
                    </dl>
                    {chargebackDebt > 0 ? (
                        <p className="text-sm text-default-600">
                            Ya descontamos {formatCurrency(chargebackDebt)} por un cobro que Mercado
                            Pago revirtió.
                        </p>
                    ) : null}
                    <p className="text-sm text-default-600">
                        El equipo de Chivapp hace la transferencia y te avisa con el número de
                        operación. ¿No es tu cuenta?{" "}
                        <Link
                            href={PAYOUT_ACCOUNT_HREF}
                            className="text-sm font-semibold text-primary-text underline"
                        >
                            Cámbiala en tu perfil
                        </Link>
                        .
                    </p>
                </ModalBody>
                <ModalFooter>
                    <Button
                        variant="flat"
                        className="min-h-11"
                        onPress={onClose}
                        isDisabled={isLoading}
                    >
                        Volver
                    </Button>
                    <Button
                        color="primary"
                        className="min-h-11 font-semibold"
                        isLoading={isLoading}
                        onPress={onConfirm}
                    >
                        Pedir retiro
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

function PayoutRow({ item }: { item: PayoutRequestOut }) {
    const status = STATUS[item.status] ?? STATUS.closed;
    const shows = item.bookings_count ?? 0;
    const details = [
        formatDateTime(item.processed_at || item.created_at),
        shows > 0 ? (shows === 1 ? "1 show" : `${shows} shows`) : null,
        item.destination,
    ].filter(Boolean);
    return (
        <li className="py-3">
            <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <strong className="tabular-nums">{formatCurrency(item.amount)}</strong>
                    <Chip size="sm" variant="flat" color={status.color}>
                        {status.label}
                    </Chip>
                </div>
                {item.payout_reference ? (
                    <span className="break-all text-right text-xs text-default-500">
                        Operación {item.payout_reference}
                    </span>
                ) : null}
            </div>
            <p className="mt-1 break-words text-xs text-default-500">{details.join(" · ")}</p>
            {item.rejection_reason && item.status !== "processed" ? (
                <p
                    className={`mt-2 rounded-xl px-3 py-2 text-sm ${
                        item.status === "rejected"
                            ? "bg-danger/10 text-danger-text"
                            : "bg-default-100 text-default-700"
                    }`}
                >
                    Motivo: {item.rejection_reason}
                </p>
            ) : null}
        </li>
    );
}

/** Historial de retiros: el último siempre a la vista, el resto plegado. */
export function MusicianPayoutHistory({ items }: { items: PayoutRequestOut[] }) {
    const [open, setOpen] = useState(false);
    if (items.length === 0) return null;
    const visible = open ? items : items.slice(0, 1);
    return (
        <Card className="border border-default-200/80 shadow-soft">
            <CardBody className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-bold">Tus retiros</h2>
                    {items.length > 1 ? (
                        <Button
                            variant="light"
                            color="primary"
                            className="min-h-11 font-semibold"
                            aria-expanded={open}
                            onPress={() => setOpen((value) => !value)}
                            endContent={
                                <Icon
                                    icon={
                                        open
                                            ? "material-symbols:expand-less"
                                            : "material-symbols:expand-more"
                                    }
                                    width={18}
                                    aria-hidden="true"
                                />
                            }
                        >
                            {open ? "Ver menos" : `Ver los ${items.length}`}
                        </Button>
                    ) : null}
                </div>
                <ul className="divide-y divide-default-200">
                    {visible.map((item) => (
                        <PayoutRow key={item.id} item={item} />
                    ))}
                </ul>
            </CardBody>
        </Card>
    );
}
