import type { BookingStatus } from "./enums";

export type BookingCreate = {
    musician_id: string;
    event_date: string;
    start_time: string;
    end_time?: string | null;
    location_address?: string;
    location_city?: string | null;
    location_reference?: string | null;
    event_type: string;
    event_description?: string | null;
    guests_count?: number | null;
    duration_hours?: number | null;
    estimated_budget?: number | string | null;
};

export type BookingBatchCreate = {
    musician_ids: string[];
    event_date: string;
    start_time: string;
    end_time?: string | null;
    location_address?: string;
    location_city?: string | null;
    location_reference?: string | null;
    event_type: string;
    event_description?: string | null;
    guests_count?: number | null;
    duration_hours?: number | null;
    estimated_budget?: number | string | null;
};

export type MusicianBookingCreate = {
    contractor_fullname?: string | null;
    contractor_email?: string | null;
    contractor_phone?: string | null;
    document_type?: string | null;
    document_number?: string | null;
    contractor_address?: string | null;
    contractor_city?: string | null;
    event_date: string;
    start_time: string;
    end_time?: string | null;
    location_address: string;
    location_city?: string | null;
    location_reference?: string | null;
    event_type: string;
    event_description?: string | null;
    requested_repertoire?: string[] | null;
    price_agreed: number;
    musician_quote_notes?: string | null;
    already_paid?: boolean;
    ensemble_member_ids?: string[] | null;
};

export type BookingUpdate = {
    event_date?: string;
    start_time?: string;
    end_time?: string | null;
    location_address?: string;
    location_city?: string | null;
    location_reference?: string | null;
    event_type?: string;
    event_description?: string | null;
};

export type BookingRequestedRepertoireUpdate = {
    requested_repertoire: string[];
};

export type BookingReopenQuote = {
    event_date?: string;
    start_time?: string;
    end_time?: string | null;
    location_address?: string;
    location_city?: string | null;
    location_reference?: string | null;
    event_type?: string;
    event_description?: string | null;
    requested_repertoire?: string[] | null;
};

export type BookingQuote = {
    price_agreed: number;
    musician_quote_notes?: string | null;
    location_address?: string | null;
    location_city?: string | null;
    location_reference?: string | null;
    payment_mode?: "platform" | "direct";
};

export type BookingReject = {
    rejection_reason?: string | null;
};

/** Vista previa del reembolso si se cancela la reserva ahora. */
export type CancellationQuoteOut = {
    can_cancel: boolean;
    cancelled_by: "contractor" | "musician" | string;
    days_before_event: number;
    paid_total: number | string;
    refundable_base: number | string;
    refund_percent: number;
    refund_amount: number | string;
    rule: string;
};

export type CancellationRefundStatus =
    | "pending_approval"
    | "processing"
    | "completed"
    | "failed"
    | "rejected"
    | "none";

export type BookingEventChangeRequest = {
    location_address?: string | null;
    location_city?: string | null;
    location_reference?: string | null;
    event_description?: string | null;
    change_notes?: string | null;
};

export type BookingChangeDecision = {
    accept: boolean;
};

export type BookingMessageCreate = {
    body: string;
};

export type BookingMessageOut = {
    id: string;
    booking_id: string;
    sender_user_id: string;
    sender_name: string | null;
    body: string;
    created_at: string;
};

export type BookingReviewCreate = {
    rating: number;
    emoji?: string | null;
    comment?: string | null;
    photo_urls?: string[];
    video_urls?: string[];
    is_final?: boolean;
};

export type BookingGuestReviewCreate = {
    rating: number;
    emoji?: string | null;
    comment?: string | null;
    photo_urls?: string[];
    video_urls?: string[];
    guest_name: string;
};

export type BookingReviewOut = {
    id: string;
    booking_id: string;
    author_user_id: string | null;
    guest_name: string | null;
    author_label: string | null;
    rating: number;
    emoji: string | null;
    comment: string | null;
    photo_urls: string[] | null;
    video_urls: string[] | null;
    is_final?: boolean;
    created_at: string;
    updated_at: string;
};

export type ContractorRecommendationCreate = {
    rating: number;
    comment: string;
};

export type ContractorRecommendationOut = {
    id: string;
    booking_id: string;
    musician_id: string;
    contractor_id: string;
    rating: number;
    comment: string;
    musician_name: string | null;
    created_at: string;
};

export type BookingShareOut = {
    booking_id: string;
    enabled: boolean;
    can_enable: boolean;
    token: string | null;
    path: string | null;
    reason: string | null;
    share_enabled_at: string | null;
};

export type BookingSharePublicOut = {
    token: string;
    event_type: string;
    event_date: string;
    start_time: string;
    end_time: string | null;
    location_city: string | null;
    musician_name: string | null;
    status: BookingStatus;
    calendar_event_id?: string | null;
    reactions_open: boolean;
    message: string;
};

export type BookingOut = {
    id: string;
    contractor_id: string;
    musician_id: string;
    event_date: string;
    start_time: string;
    end_time: string | null;
    location_address: string;
    location_city: string | null;
    location_reference: string | null;
    event_type: string;
    event_description: string | null;
    requested_repertoire?: string[] | null;
    price_agreed: number | string | null;
    platform_fee_percent?: number | string | null;
    platform_fee_amount?: number | string | null;
    first_booking_promo_applied?: boolean;
    payment_mode?: "platform" | "direct" | string;
    musician_quote_notes: string | null;
    quoted_at: string | null;
    rejection_reason: string | null;
    cancelled_by: string | null;
    cancelled_at?: string | null;
    cancellation_refund_percent?: number | string | null;
    cancellation_refund_amount?: number | string | null;
    cancellation_refund_status?: CancellationRefundStatus | string | null;
    pending_location_address: string | null;
    pending_location_city: string | null;
    pending_location_reference: string | null;
    pending_event_description: string | null;
    pending_change_notes: string | null;
    pending_price_agreed: number | string | null;
    change_requested_by: "contractor" | "musician" | string | null;
    change_requested_at: string | null;
    status: BookingStatus;
    calendar_event_id?: string | null;
    created_at: string;
    updated_at: string;
    musician_name?: string | null;
    musician_image_url?: string | null;
    musician_phone?: string | null;
    contractor_name?: string | null;
    contractor_image_url?: string | null;
    contractor_phone?: string | null;
    contractor_is_guest?: boolean;
    /** owner = líder/contratista; member = integrante asociado */
    viewer_role?: "owner" | "member" | null;
    /** pending | accepted | declined — solo relevante si viewer_role=member */
    member_invite_status?: "pending" | "accepted" | "declined" | string | null;
    complaint_status?: string | null;
    complaint_reason?: string | null;
    visible_stage?: string;
    allowed_actions?: string[];
};

