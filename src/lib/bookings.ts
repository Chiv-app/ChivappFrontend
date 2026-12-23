import { apiFetch } from "@/lib/api";
import type {
    BookingBatchCreate,
    BookingChangeDecision,
    BookingRescheduleCheckOut,
    BookingRescheduleRequest,
    BookingCreate,
    BookingEventChangeRequest,
    BookingMessageCreate,
    BookingMessageOut,
    BookingOut,
    BookingQuote,
    BookingReject,
    BookingReopenQuote,
    BookingRequestedRepertoireUpdate,
    BookingReviewCreate,
    BookingReviewOut,
    BookingUpdate,
    CancellationQuoteOut,
    ContractorRecommendationOut,
    MusicianBookingCreate,
    OtherProfilePending,
    ShowProblemKind,
} from "@/types/api";

export function listBookings() {
    return apiFetch<BookingOut[]>("/bookings");
}

export function getBooking(id: string) {
    return apiFetch<BookingOut>(`/bookings/${id}`);
}

export function createBooking(payload: BookingCreate) {
    return apiFetch<BookingOut>("/bookings", {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function createBookingsBatch(payload: BookingBatchCreate) {
    return apiFetch<BookingOut[]>("/bookings/batch", {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function createMusicianBooking(payload: MusicianBookingCreate) {
    return apiFetch<BookingOut>("/bookings/musician-created", {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function updateBooking(id: string, payload: BookingUpdate) {
    return apiFetch<BookingOut>(`/bookings/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
    });
}

export function rejectBooking(id: string, payload: BookingReject = {}) {
    return apiFetch<BookingOut>(`/bookings/${id}/reject`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function quoteBooking(id: string, payload: BookingQuote) {
    return apiFetch<BookingOut>(`/bookings/${id}/quote`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function rejectQuote(id: string, payload: BookingReject = {}) {
    return apiFetch<BookingOut>(`/bookings/${id}/reject-quote`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function acceptQuote(
    id: string,
    payload?: { contract_body_sha256?: string | null },
) {
    return apiFetch<BookingOut>(`/bookings/${id}/accept-quote`, {
        method: "POST",
        ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
}

export function updateRequestedRepertoire(
    id: string,
    payload: BookingRequestedRepertoireUpdate,
) {
    return apiFetch<BookingOut>(`/bookings/${id}/requested-repertoire`, {
        method: "PUT",
        body: JSON.stringify(payload),
    });
}

export function reopenBookingQuote(id: string, payload: BookingReopenQuote = {}) {
    return apiFetch<BookingOut>(`/bookings/${id}/reopen-quote`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

/** Vista previa del reembolso que aplicaría si el usuario actual cancela ahora. */
export function getCancellationQuote(id: string) {
    return apiFetch<CancellationQuoteOut>(`/bookings/${id}/cancellation-quote`);
}

export function cancelBooking(id: string, payload: BookingReject = {}) {
    return apiFetch<BookingOut>(`/bookings/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function listBookingMessages(id: string) {
    return apiFetch<BookingMessageOut[]>(`/bookings/${id}/messages`);
}

export function postBookingMessage(id: string, payload: BookingMessageCreate) {
    return apiFetch<BookingMessageOut>(`/bookings/${id}/messages`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function requestBookingChange(id: string, payload: BookingEventChangeRequest) {
    return apiFetch<BookingOut>(`/bookings/${id}/request-change`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function decideBookingChange(id: string, payload: BookingChangeDecision) {
    return apiFetch<BookingOut>(`/bookings/${id}/decide-change`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function cancelBookingChange(id: string) {
    return apiFetch<BookingOut>(`/bookings/${id}/cancel-change`, {
        method: "POST",
    });
}

/** Si esa fecha está libre, antes de proponerla o aceptarla. */
export function checkBookingReschedule(id: string, slot: Omit<BookingRescheduleRequest, "notes">) {
    const params = new URLSearchParams({ event_date: slot.event_date, start_time: slot.start_time });
    if (slot.end_time) params.set("end_time", slot.end_time);
    return apiFetch<BookingRescheduleCheckOut>(`/bookings/${id}/reschedule-check?${params}`);
}

export function proposeBookingReschedule(id: string, payload: BookingRescheduleRequest) {
    return apiFetch<BookingOut>(`/bookings/${id}/reschedule`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function startBookingEvent(id: string) {
    return apiFetch<BookingOut>(`/bookings/${id}/start-event`, { method: "POST" });
}

export function switchBookingPaymentMode(
    id: string,
    paymentMode: "platform" | "direct",
) {
    return apiFetch<BookingOut>(`/bookings/${id}/switch-payment-mode`, {
        method: "POST",
        body: JSON.stringify({ payment_mode: paymentMode }),
    });
}

export function confirmDirectBooking(
    id: string,
    payload: {
        accept_terms: boolean;
        signature_image_url?: string | null;
        contract_body_sha256?: string | null;
        location_address?: string | null;
        location_city?: string | null;
        location_reference?: string | null;
        event_description?: string | null;
    },
) {
    return apiFetch<BookingOut>(`/bookings/${id}/confirm-direct`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function reportBookingNoShow(id: string, reason?: string) {
    return apiFetch<{ ok?: boolean; message?: string; booking?: BookingOut }>(
        `/bookings/${id}/report-no-show`,
        {
            method: "POST",
            body: JSON.stringify({
                reason: reason?.trim() || "El músico no se presentó al evento.",
            }),
        },
    );
}

export function listBookingReviews(id: string) {
    return apiFetch<BookingReviewOut[]>(`/bookings/${id}/reviews`);
}

export function getBookingReview(id: string) {
    return apiFetch<BookingReviewOut | null>(`/bookings/${id}/review`);
}

export function createBookingReview(id: string, payload: BookingReviewCreate) {
    return apiFetch<BookingReviewOut>(`/bookings/${id}/review`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function createFinalBookingReview(
    id: string,
    payload: {
        rating?: number;
        comment?: string;
        complaint_reason?: string | null;
        complaint_evidence_url?: string | null;
    },
) {
    return apiFetch<{
        mode: "review" | "complaint";
        completed?: boolean;
    }>(`/bookings/${id}/final-review`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function getBookingComplaint(id: string) {
    return apiFetch<import("@/types/api").BookingComplaint | null>(
        `/bookings/${id}/complaint`,
    );
}

export function acceptBookingComplaint(id: string) {
    return apiFetch<import("@/types/api").BookingComplaint>(
        `/bookings/${id}/complaint/accept`,
        { method: "POST" },
    );
}

export function respondBookingComplaint(
    id: string,
    payload: { response: string; evidence_url?: string | null },
) {
    return apiFetch<import("@/types/api").BookingComplaint>(
        `/bookings/${id}/complaint/respond`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function validateBookingRefund(id: string) {
    return apiFetch<import("@/types/api").BookingComplaint>(
        `/bookings/${id}/complaint/validate-refund`,
        { method: "POST" },
    );
}

export function rejectBookingRefund(id: string, reason: string) {
    return apiFetch<import("@/types/api").BookingComplaint>(
        `/bookings/${id}/complaint/reject-refund`,
        {
            method: "POST",
            body: JSON.stringify({ reason }),
        },
    );
}

/** @deprecated Prefer createBookingReview — kept for compatibility */
export function upsertBookingReview(id: string, payload: BookingReviewCreate) {
    return createBookingReview(id, payload);
}

export function getContractorRecommendation(id: string) {
    return apiFetch<ContractorRecommendationOut | null>(
        `/bookings/${id}/recommend-contractor`,
    );
}

export function recommendContractor(
    id: string,
    payload: { rating: number; comment: string },
) {
    return apiFetch<ContractorRecommendationOut>(
        `/bookings/${id}/recommend-contractor`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

/** «Cerrar y calificar» del músico: inicia, finaliza y recomienda en una sola operación. */
export function closeShow(id: string, payload: { rating: number; comment?: string }) {
    return apiFetch<BookingOut>(`/bookings/${id}/close-show`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

/** «Tuve un problema» del músico: cierra el show y deja el dinero en revisión. */
export function reportShowProblem(id: string, payload: { kind: ShowProblemKind; details: string }) {
    return apiFetch<BookingOut>(`/bookings/${id}/report-problem`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

/** Reabre una cotización que venció para que el músico vuelva a cotizar. */
export function requoteBooking(id: string) {
    return apiFetch<BookingOut>(`/bookings/${id}/requote`, { method: "POST" });
}

/** Reservas por atender en los otros perfiles de la misma persona. */
export function listOtherProfilesPending() {
    return apiFetch<OtherProfilePending[]>("/bookings/other-profiles-pending");
}

export function completeBooking(id: string) {
    return apiFetch<BookingOut>(`/bookings/${id}/complete`, { method: "POST" });
}

export type ContractorBookingAccessLinkOut = {
    token: string;
    path: string;
    contractor_name: string | null;
    contractor_phone: string | null;
};

export type ContractorBookingAccessPreviewOut = {
    booking_id: string;
    event_type: string;
    event_date: string | null;
    start_time: string | null;
    musician_name: string;
    status: string;
    has_account: boolean;
    prefill_email: string | null;
    prefill_name: string | null;
};

export type ContractorBookingAccessClaimOut = {
    booking_id: string;
    claimed: boolean;
    needs_onboarding: boolean;
};

export function createContractorBookingAccessLink(bookingId: string) {
    return apiFetch<ContractorBookingAccessLinkOut>(
        `/bookings/${bookingId}/contractor-access-link`,
        { method: "POST" },
    );
}

export function previewContractorBookingAccess(token: string) {
    return apiFetch<ContractorBookingAccessPreviewOut>(
        `/bookings/contractor-access/${encodeURIComponent(token)}/preview`,
    );
}

export function claimContractorBookingAccess(token: string) {
    return apiFetch<ContractorBookingAccessClaimOut>(
        `/bookings/contractor-access/${encodeURIComponent(token)}/claim`,
        { method: "POST" },
    );
}
