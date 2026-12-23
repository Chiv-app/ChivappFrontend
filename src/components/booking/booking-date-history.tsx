import {
    formatShortDate,
    formatTimeRange,
    outcomeLabel,
    proposerLabel,
    refundReferenceDate,
} from "@/lib/booking-reschedule";
import type { BookingOut } from "@/types/api";

/** Fecha original (la que vale para el reembolso) y propuestas de fecha ya cerradas. */
export default function BookingDateHistory({
    booking,
    role,
}: {
    booking: BookingOut;
    role: "musician" | "contractor";
}) {
    const changes = booking.date_changes ?? [];
    if (changes.length === 0) return null;
    const rescheduled = Boolean(booking.original_event_date);

    return (
        <section
            aria-label="Cambios de fecha"
            className="flex flex-col gap-1 rounded-2xl border border-default-200 bg-content1 px-4 py-3"
        >
            {rescheduled ? (
                <p className="text-sm text-default-700">
                    <span className="font-semibold text-foreground">
                        Fecha original: {formatShortDate(refundReferenceDate(booking))}.
                    </span>{" "}
                    Con ella se cuentan los días de anticipación si {role === "contractor" ? "cancelas" : "el cliente cancela"}.
                </p>
            ) : null}
            <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                    Ver cambios de fecha ({changes.length})
                </summary>
                <ol className="flex flex-col divide-y divide-default-200">
                    {[...changes].reverse().map((change) => (
                        <li key={change.requested_at} className="py-2 text-sm text-default-700">
                            <p className="font-semibold text-foreground">
                                {outcomeLabel(change.outcome)} · {formatShortDate(change.decided_at)}
                            </p>
                            <p>
                                Del {formatShortDate(change.from_date)}, {formatTimeRange(change.from_start, change.from_end)}
                            </p>
                            <p>
                                al {formatShortDate(change.to_date)}, {formatTimeRange(change.to_start, change.to_end)}
                            </p>
                            <p>
                                Lo propuso: {proposerLabel(change.requested_by, role).toLowerCase()}
                                {change.notes ? ` · «${change.notes}»` : ""}
                            </p>
                        </li>
                    ))}
                </ol>
            </details>
        </section>
    );
}
