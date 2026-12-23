"use client";

import {
    BookingAgendaListItem,
    groupBookingsByEventDate,
} from "@/components/dashboard/booking-master-detail-panel";
import { type BookingRole, groupBookingsBySection, needsAttention } from "@/lib/booking-status";
import type { BookingOut } from "@/types/api";

/** Lista de Mis reservas: por atender, próximas, pasadas y canceladas, agrupadas por fecha. */
export default function BookingSectionList({
    bookings,
    role,
    selectedId,
    onSelect,
}: {
    bookings: BookingOut[];
    role: BookingRole;
    selectedId: string | null;
    onSelect: (id: string) => void;
}) {
    return (
        <div className="flex flex-col gap-5">
            {groupBookingsBySection(bookings, role).map((section) => (
                <section key={section.key} aria-label={section.label} className="flex flex-col gap-3">
                    <h2 className="px-1 text-sm font-bold text-foreground">{section.label}</h2>
                    {groupBookingsByEventDate(section.items).map((group) => (
                        <div key={group.eventDate} className="flex flex-col gap-2">
                            <div className="flex items-center justify-between px-1 text-xs">
                                <span
                                    className={`font-bold ${group.isToday ? "text-primary-text" : "text-default-600"}`}
                                >
                                    {group.headerLabel}
                                </span>
                                <span className="font-medium text-default-600">
                                    {group.items.length} {group.items.length === 1 ? "evento" : "eventos"}
                                </span>
                            </div>
                            <div className="flex flex-col gap-2">
                                {group.items.map((booking) => (
                                    <BookingAgendaListItem
                                        key={booking.id}
                                        booking={booking}
                                        role={role}
                                        urgent={needsAttention(booking, role)}
                                        isSelected={selectedId === booking.id}
                                        memberBadge={booking.viewer_role === "member"}
                                        onSelect={() => onSelect(booking.id)}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </section>
            ))}
        </div>
    );
}
