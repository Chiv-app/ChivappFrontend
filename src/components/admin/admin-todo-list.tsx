"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { AskAccountButton, MusicianPayoutModal } from "@/components/admin/admin-payout-queue";
import { RefundTransferModal } from "@/components/admin/admin-refund-queue";
import {
    getAdminPayables,
    getAdminRefunds,
    getAdminTodo,
    verifyAdminBookingPayment,
} from "@/lib/admin";
import { formatCurrency } from "@/lib/booking-labels";
import { formatRelativeTime } from "@/lib/format-time";
import { UI } from "@/lib/ui-classes";
import type {
    AdminPayableMusician,
    AdminRefundTask,
    AdminTodo,
    AdminTodoItem,
    AdminTodoKind,
} from "@/types/api";

const ICON: Record<AdminTodoKind, string> = {
    payment_verify: "material-symbols:credit-card",
    refund_transfer: "material-symbols:currency-exchange",
    refund_approval: "material-symbols:currency-exchange",
    musician_payout: "material-symbols:payments",
    payout_request: "material-symbols:payments",
    complaint: "material-symbols:report",
    document_review: "material-symbols:id-card",
    support_ticket: "material-symbols:support-agent",
};

const LINK_LABEL: Partial<Record<AdminTodoKind, string>> = {
    refund_approval: "Revisar",
    payout_request: "Revisar",
    complaint: "Resolver",
    document_review: "Revisar",
    support_ticket: "Responder",
};

/** Filas visibles antes de «Ver todo»: el dinero va primero, así que nunca queda oculto lo urgente. */
const VISIBLE_ROWS = 8;

export default function AdminTodoList({ onChanged }: { onChanged?: () => void }) {
    const [todo, setTodo] = useState<AdminTodo | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);
    const [paying, setPaying] = useState<AdminPayableMusician | null>(null);
    const [refunding, setRefunding] = useState<AdminRefundTask | null>(null);

    const load = useCallback(async () => {
        try {
            setTodo(await getAdminTodo());
            setLoadError(null);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : "Intenta de nuevo.");
        }
    }, []);

    useEffect(() => {
        const t = window.setTimeout(() => void load(), 0);
        return () => window.clearTimeout(t);
    }, [load]);

    async function refresh() {
        await load();
        onChanged?.();
    }

    async function verify(item: AdminTodoItem) {
        const result = await verifyAdminBookingPayment(item.booking_id!);
        const confirmed = result.result === "confirmed" || result.result === "already_confirmed";
        addToast({
            title: confirmed ? "Pago confirmado" : "Todavía sin confirmar",
            description: result.message,
            color: confirmed ? "success" : "warning",
        });
        await refresh();
    }

    /** Lee los datos al momento: lo que se paga nunca sale de una pantalla vieja. */
    async function openPayout(item: AdminTodoItem) {
        const row = (await getAdminPayables()).find((r) => r.musician_id === item.musician_id);
        if (row && row.shows.length > 0) setPaying(row);
        else await gone();
    }

    async function openRefund(item: AdminTodoItem) {
        const task = (await getAdminRefunds()).find((r) => r.id === item.id);
        if (task) setRefunding(task);
        else await gone();
    }

    async function gone() {
        addToast({ title: "Esto ya se resolvió", color: "default" });
        await refresh();
    }

    async function run(item: AdminTodoItem, action: (item: AdminTodoItem) => Promise<void>) {
        setBusyId(item.id);
        try {
            await action(item);
        } catch (err) {
            addToast({
                title: "No se pudo completar",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setBusyId(null);
        }
    }

    function renderAction(item: AdminTodoItem) {
        const buttonClass = "min-h-11 w-full font-semibold sm:w-44";
        const actions: Partial<
            Record<AdminTodoKind, [string, (item: AdminTodoItem) => Promise<void>]>
        > = {
            payment_verify: ["Verificar pago", verify],
            refund_transfer: ["Registrar envío", openRefund],
            musician_payout: ["Registrar pago", openPayout],
        };
        if (item.kind === "musician_payout" && item.has_destination === false && item.amount) {
            return (
                <AskAccountButton
                    className="w-full sm:w-44"
                    musicianId={item.musician_id!}
                    requestedAt={item.account_requested_at}
                    onAsked={load}
                />
            );
        }
        const action = actions[item.kind];
        if (action) {
            return (
                <Button
                    color="primary"
                    radius="lg"
                    className={buttonClass}
                    isLoading={busyId === item.id}
                    isDisabled={busyId != null && busyId !== item.id}
                    onPress={() => void run(item, action[1])}
                >
                    {action[0]}
                </Button>
            );
        }
        return (
            <Button as={Link} href={item.href} variant="flat" radius="lg" className={buttonClass}>
                {LINK_LABEL[item.kind] ?? "Revisar"}
            </Button>
        );
    }

    const items = todo?.items ?? [];
    const visible = showAll ? items : items.slice(0, VISIBLE_ROWS);

    return (
        <section aria-labelledby="admin-todo-title" className={`${UI.surfaceCard} p-4 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-3">
                <h3 id="admin-todo-title" className={UI.sectionTitle}>
                    Por hacer
                </h3>
                {todo ? (
                    <p className="text-sm text-default-500">
                        {todo.total === 1 ? "1 pendiente" : `${todo.total} pendientes`}
                    </p>
                ) : null}
            </div>

            {loadError ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4">
                    <p className="text-sm text-danger-text">
                        No se pudieron cargar los pendientes. {loadError}
                    </p>
                    <Button
                        color="danger"
                        variant="flat"
                        className="min-h-11"
                        onPress={() => void load()}
                    >
                        Reintentar
                    </Button>
                </div>
            ) : !todo ? (
                <div
                    className="mt-3 h-40 animate-pulse rounded-2xl bg-default-100"
                    aria-label="Cargando pendientes"
                />
            ) : items.length === 0 ? (
                <p className="mt-3 rounded-2xl bg-success/10 p-4 text-sm text-foreground">
                    Todo al día. No hay pagos, reembolsos, reclamos, documentos ni mensajes por
                    atender.
                </p>
            ) : (
                <ul className="mt-2 divide-y divide-default-200">
                    {visible.map((item) => (
                        <li
                            key={item.id}
                            className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center"
                        >
                            <Link
                                href={
                                    item.kind === "refund_transfer"
                                        ? `/admin/bookings/${item.booking_id}`
                                        : item.href
                                }
                                className="flex min-w-0 flex-1 items-start gap-3 rounded-xl"
                            >
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
                                    <Icon icon={ICON[item.kind]} width={20} />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                                        <strong className="text-foreground">{item.title}</strong>
                                        {item.amount != null ? (
                                            <strong className="tabular-nums text-foreground">
                                                {formatCurrency(item.amount)}
                                            </strong>
                                        ) : null}
                                    </span>
                                    <span className="block break-words text-sm text-default-600">
                                        {item.subtitle}
                                    </span>
                                    <span className="block text-xs text-default-500">
                                        {formatRelativeTime(item.since)}
                                    </span>
                                </span>
                            </Link>
                            <div className="shrink-0">{renderAction(item)}</div>
                        </li>
                    ))}
                </ul>
            )}
            {items.length > VISIBLE_ROWS ? (
                <Button
                    variant="light"
                    color="primary"
                    className="mt-1 min-h-11 w-full font-semibold"
                    aria-expanded={showAll}
                    onPress={() => setShowAll((value) => !value)}
                >
                    {showAll ? "Ver menos" : `Ver los ${items.length} pendientes`}
                </Button>
            ) : null}

            <MusicianPayoutModal row={paying} onClose={() => setPaying(null)} onPaid={refresh} />
            <RefundTransferModal
                target={refunding}
                onClose={() => setRefunding(null)}
                onSent={refresh}
            />
        </section>
    );
}
