"use client";

import { useState } from "react";
import { Button, Checkbox, Chip, Input, addToast } from "@heroui/react";
import { formatCurrency } from "@/lib/booking-labels";
import { undoBookingMemberPayoutPaid, upsertBookingMemberPayouts } from "@/lib/ensemble-members";
import { parseSoles } from "@/lib/money-input";
import type { BookingMemberPayoutStatus } from "@/types/api";

export type PayoutLine = {
    memberId: string;
    name: string;
    detail?: string | null;
    payoutId: string | null;
    amount: number;
    status: BookingMemberPayoutStatus | null;
};

type Props = {
    bookingId: string;
    price: number;
    lines: PayoutLine[];
    /** El reparto cambió en el servidor: vuelve a cargarlo. */
    onSaved: () => Promise<void> | void;
};

const toCents = (value: number) => Math.round(value * 100);

/** Reparto en un paso. Los montos empiezan vacíos: cada grupo decide cuánto le toca a cada quien. */
export default function MemberPayoutEditor(props: Props) {
    // Si el servidor devuelve otros datos, el formulario empieza de nuevo con ellos.
    const version = props.lines.map((l) => `${l.memberId}:${l.amount}:${l.status}`).join("|");
    return <Editor key={`${props.bookingId}|${version}`} {...props} />;
}

function Editor({ bookingId, price, lines, onSaved }: Props) {
    const unpaid = lines.filter((line) => line.status !== "paid");
    const [amounts, setAmounts] = useState<Record<string, string>>(() =>
        Object.fromEntries(unpaid.map((line) => [line.memberId, line.amount > 0 ? line.amount.toFixed(2) : ""])),
    );
    const [notPaidYet, setNotPaidYet] = useState<Set<string>>(new Set());
    const [showErrors, setShowErrors] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [undoingId, setUndoingId] = useState<string | null>(null);

    const amountOf = (line: PayoutLine) => parseSoles(amounts[line.memberId] ?? "") ?? 0;
    const paidCents = lines.reduce((sum, line) => (line.status === "paid" ? sum + toCents(line.amount) : sum), 0);
    const remaining = toCents(price) - paidCents - unpaid.reduce((sum, line) => sum + toCents(amountOf(line)), 0);
    const withAmount = unpaid.filter((line) => amountOf(line) > 0);
    const toPay = withAmount.filter((line) => !notPaidYet.has(line.memberId));

    function splitEqually() {
        const available = Math.max(0, toCents(price) - paidCents);
        const base = Math.floor(available / unpaid.length);
        const extra = available - base * unpaid.length;
        setAmounts(
            Object.fromEntries(unpaid.map((line, index) => [line.memberId, ((base + (index < extra ? 1 : 0)) / 100).toFixed(2)])),
        );
    }

    async function save() {
        setShowErrors(true);
        const isInvalid = unpaid.some((line) => (amounts[line.memberId] ?? "").trim() && parseSoles(amounts[line.memberId]) == null);
        if (isInvalid || remaining < 0) return;
        const items = unpaid
            .filter((line) => amountOf(line) > 0 || line.payoutId)
            .map((line) => ({ ensemble_member_id: line.memberId, amount: amountOf(line) }));
        if (items.length === 0) return;
        setIsSaving(true);
        try {
            await upsertBookingMemberPayouts(bookingId, items, true, toPay.map((line) => line.memberId));
            addToast({
                title: "Reparto registrado",
                description: "Cada integrante verá su monto en «Mis ingresos».",
                color: "success",
            });
            await onSaved();
        } catch (error) {
            addToast({
                title: "No se pudo guardar el reparto",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSaving(false);
        }
    }

    async function undo(line: PayoutLine) {
        if (!line.payoutId) return;
        setUndoingId(line.memberId);
        try {
            await undoBookingMemberPayoutPaid(bookingId, line.payoutId);
            await onSaved();
        } catch (error) {
            addToast({
                title: "No se pudo corregir",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setUndoingId(null);
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-default-600">
                    Chivapp solo lleva el registro: el pago lo haces tú, por Yape, efectivo o transferencia.
                </p>
                {unpaid.length > 1 && price > 0 ? (
                    <Button size="sm" variant="light" color="primary" radius="lg" className="min-h-10 font-semibold" onPress={splitEqually}>
                        Dividir en partes iguales
                    </Button>
                ) : null}
            </div>

            <ul className="flex flex-col divide-y divide-default-200 rounded-2xl border border-default-200">
                {lines.map((line) => {
                    const isPaid = line.status === "paid";
                    const raw = amounts[line.memberId] ?? "";
                    const isInvalid = showErrors && Boolean(raw.trim()) && parseSoles(raw) == null;
                    return (
                        <li key={line.memberId} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                            <div className="min-w-40 flex-1">
                                <p className="break-words font-semibold">{line.name}</p>
                                {line.detail ? <p className="break-all text-sm text-default-500">{line.detail}</p> : null}
                            </div>
                            {isPaid ? (
                                <div className="flex items-center gap-3">
                                    <span className="font-bold tabular-nums">{formatCurrency(line.amount)}</span>
                                    <Chip size="sm" color="success" variant="flat">
                                        Pagado
                                    </Chip>
                                    <Button
                                        size="sm"
                                        variant="light"
                                        radius="lg"
                                        className="min-h-10"
                                        aria-label={`Corregir el pago de ${line.name}`}
                                        isLoading={undoingId === line.memberId}
                                        onPress={() => void undo(line)}
                                    >
                                        Corregir
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-4">
                                    <Input
                                        aria-label={`Monto para ${line.name}`}
                                        inputMode="decimal"
                                        placeholder="0.00"
                                        variant="bordered"
                                        radius="lg"
                                        className="w-32"
                                        startContent={<span className="text-sm text-default-500">S/</span>}
                                        value={raw}
                                        onValueChange={(value) => setAmounts((current) => ({ ...current, [line.memberId]: value }))}
                                        isInvalid={isInvalid}
                                        errorMessage="Monto no válido"
                                    />
                                    <Checkbox
                                        isSelected={!notPaidYet.has(line.memberId)}
                                        onValueChange={(checked) =>
                                            setNotPaidYet((current) => {
                                                const next = new Set(current);
                                                if (checked) next.delete(line.memberId);
                                                else next.add(line.memberId);
                                                return next;
                                            })
                                        }
                                    >
                                        Pagado<span className="sr-only">: {line.name}</span>
                                    </Checkbox>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>

            <dl className="flex items-center justify-between gap-3">
                <dt className={remaining < 0 ? "text-danger-text" : "text-default-600"}>
                    {remaining < 0 ? "Te pasaste del precio del evento por" : "Por asignar"}
                </dt>
                <dd aria-live="polite" className={`text-lg font-bold tabular-nums ${remaining < 0 ? "text-danger-text" : ""}`}>
                    {formatCurrency(Math.abs(remaining) / 100)}
                </dd>
            </dl>

            {unpaid.length > 0 ? (
                <>
                    {showErrors && withAmount.length === 0 ? (
                        <p role="alert" className="text-sm text-danger-text">
                            Escribe al menos un monto.
                        </p>
                    ) : null}
                    <Button
                        color="primary"
                        radius="full"
                        size="lg"
                        fullWidth
                        className="font-bold"
                        isLoading={isSaving}
                        isDisabled={remaining < 0}
                        onPress={() => void save()}
                    >
                        {toPay.length > 0 ? `Confirmar y marcar ${toPay.length} ${toPay.length === 1 ? "pagado" : "pagados"}` : "Confirmar montos"}
                    </Button>
                </>
            ) : null}
        </div>
    );
}
