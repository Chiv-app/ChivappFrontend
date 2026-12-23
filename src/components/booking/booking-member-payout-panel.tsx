"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
    Button,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import MemberPayoutEditor, { type PayoutLine } from "@/components/booking/member-payout-editor";
import { formatCurrency } from "@/lib/booking-labels";
import {
    listBookingMemberInvites,
    listBookingMemberPayouts,
} from "@/lib/ensemble-members";
import type {
    BookingMemberInviteOut,
    BookingMemberPayoutOut,
    BookingOut,
} from "@/types/api";

type Props = {
    booking: BookingOut;
};

const EVENT_STATUSES = new Set([
    "payment_retained",
    "change_pending",
    "in_progress",
    "payment_released",
    "completed",
]);

export default function BookingMemberPayoutPanel({ booking }: Props) {
    const [invites, setInvites] = useState<BookingMemberInviteOut[]>([]);
    const [payouts, setPayouts] = useState<BookingMemberPayoutOut[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const eventReady = EVENT_STATUSES.has(booking.status);
    const accepted = invites.filter((i) => i.status === "accepted");

    const refresh = useCallback(async () => {
        setLoadError(null);
        const [inviteRows, payoutRows] = await Promise.all([
            listBookingMemberInvites(booking.id),
            listBookingMemberPayouts(booking.id),
        ]);
        setInvites(inviteRows);
        setPayouts(payoutRows);
    }, [booking.id]);

    const runRefresh = useCallback(() => {
        setIsLoading(true);
        refresh()
            .catch((error) => {
                const msg =
                    error instanceof Error ? error.message : "No se pudo cargar el reparto.";
                setLoadError(msg);
                addToast({
                    title: "No se pudo cargar el reparto",
                    description: msg,
                    color: "danger",
                });
            })
            .finally(() => {
                setIsLoading(false);
            });
    }, [refresh]);

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) setIsLoading(true);
            return refresh()
                .catch((error) => {
                    if (cancelled) return;
                    const msg =
                        error instanceof Error ? error.message : "No se pudo cargar el reparto.";
                    setLoadError(msg);
                    addToast({
                        title: "No se pudo cargar el reparto",
                        description: msg,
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

    if (isLoading) {
        return <div className="h-32 rounded-4xl bg-default-100 animate-pulse" />;
    }

    if (loadError) {
        return (
            <div
                role="alert"
                className="border border-danger/30 shadow-soft rounded-2xl bg-danger/5 p-5 flex flex-col items-start gap-3"
            >
                <p className="text-sm text-danger-text">{loadError}</p>
                <Button size="sm" color="danger" variant="flat" onPress={runRefresh}>
                    Reintentar
                </Button>
            </div>
        );
    }

    if (accepted.length === 0) {
        return null;
    }

    if (!eventReady) {
        return (
            <div className="border border-default-200/70 shadow-soft rounded-2xl bg-content1 p-6 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                    <Icon icon="material-symbols:payments" width={22} />
                    <h3 className="text-lg font-bold">Pago a integrantes</h3>
                </div>
                <p className="text-sm text-default-500">
                    Se habilita al confirmarse la reserva. Si cierras sin pagar, la reserva seguirá en{" "}
                    <Link href="/musician/payouts" className="text-primary-text underline">
                        Pagos
                    </Link>
                    .
                </p>
            </div>
        );
    }

    const lines: PayoutLine[] = accepted.map((invite) => {
        const payout = payouts.find((p) => p.ensemble_member_id === invite.ensemble_member_id);
        return {
            memberId: invite.ensemble_member_id,
            name: invite.member_fullname,
            payoutId: payout?.id ?? null,
            amount: Number(payout?.amount ?? 0),
            status: payout?.status ?? null,
        };
    });

    return (
        <section className="border border-default-200/70 shadow-soft rounded-2xl bg-content1 p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
                <Icon icon="material-symbols:payments" width={22} aria-hidden="true" />
                <h3 className="text-lg font-bold">
                    Repartir {formatCurrency(Number(booking.price_agreed || 0))}
                </h3>
            </div>
            <MemberPayoutEditor
                bookingId={booking.id}
                price={Number(booking.price_agreed || 0)}
                lines={lines}
                onSaved={refresh}
            />
        </section>
    );
}
