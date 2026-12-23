import type { UserOut } from "./auth";
import type { BookingMessageOut, BookingReviewOut } from "./booking";
import type { BookingComplaint, PaymentOut } from "./payment";
import type { ContractOut } from "./contract";
import type { BookingStatus, PaymentStatus, ProfileStatus } from "./enums";

export type AdminStatsOut = {
    total_users: number;
    total_musicians: number;
    total_contractors: number;
    pending_musician_profiles: number;
    pending_contractor_profiles: number;
    published_musicians: number;
    published_contractors: number;
    total_bookings: number;
    active_bookings: number;
    change_pending_bookings: number;
    payment_review_bookings: number;
    completed_bookings: number;
    cancelled_bookings: number;
    total_payments: number;
    retained_payments_amount: number;
    released_payments_amount: number;
    share_enabled_bookings: number;
};

export type AdminUserOut = Omit<
    UserOut,
    "is_email_verified" | "has_password" | "is_ensemble_member"
> & {
    is_active: boolean;
    registration_type: string | null;
    created_at?: string | null;
    is_email_verified?: boolean;
    has_password?: boolean;
    is_ensemble_member?: boolean;
};

export type AdminUserUpdate = {
    is_verified?: boolean | null;
    is_active?: boolean | null;
    reason?: string | null;
};

export type AdminActivityItem = {
    id: string;
    type: string;
    title: string;
    subtitle: string | null;
    href?: string | null;
    created_at: string;
};

export type ProfileReviewAction = {
    rejection_reason?: string | null;
};

export type AdminProfileStatusUpdate = {
    action: "unpublish" | "request_resubmit";
    reason?: string | null;
};

export type AdminBookingOut = {
    id: string;
    status: BookingStatus | string;
    event_type: string;
    event_date: string;
    original_event_date?: string | null;
    start_time: string;
    location_address: string;
    location_city: string | null;
    price_agreed: number | string | null;
    share_enabled: boolean;
    change_requested_by: string | null;
    musician_id: string;
    contractor_id: string;
    musician_name: string | null;
    contractor_name: string | null;
    musician_email: string | null;
    contractor_email: string | null;
    cancelled_by: string | null;
    rejection_reason: string | null;
    cancellation_refund_percent?: number | string | null;
    cancellation_refund_amount?: number | string | null;
    cancellation_refund_status?:
        | "pending_approval"
        | "processing"
        | "completed"
        | "failed"
        | "rejected"
        | "none"
        | string
        | null;
    cancellation_refund_error?: string | null;
    created_at: string;
    updated_at: string;
};

/** Resultado de consultar a Mercado Pago el pago de una reserva (acción manual del admin). */
export type AdminVerifyPaymentOut = {
    result: "confirmed" | "already_confirmed" | "no_payment_found" | "pending";
    message: string;
    payments_found: number;
    booking: AdminBookingOut;
};

export type AdminApproveRefund = {
    /** Monto a reembolsar. Omitido/null = monto de la política; 0 = rechazar. */
    amount?: string | number | null;
};

export type AdminBookingCancel = {
    reason?: string | null;
    /** % de reembolso al contratista si hay pago retenido (0-100, por defecto 100). */
    refund_percent?: number;
};

export type AdminBookingDetailOut = AdminBookingOut & {
    musician_phone: string | null;
    contractor_phone: string | null;
    amount_paid: number | string;
    contract: ContractOut | null;
    payments: PaymentOut[];
    messages: BookingMessageOut[];
    complaint: BookingComplaint | null;
    reviews: BookingReviewOut[];
};

export type AdminPaymentOut = {
    id: string;
    booking_id: string;
    amount: number | string;
    currency: string;
    payment_type: string | null;
    evidence_url: string | null;
    evidence_urls?: string[] | null;
    status: PaymentStatus | string;
    retained_at: string | null;
    released_at: string | null;
    reviewed_by_user_id?: string | null;
    reviewed_at?: string | null;
    rejection_reason?: string | null;
    needs_refund?: boolean;
    needs_refund_reason?: string | null;
    created_at: string;
    event_type: string | null;
    event_date: string | null;
    musician_name: string | null;
    contractor_name: string | null;
};

export type AdminListParams = {
    skip?: number;
    limit?: number;
    q?: string;
    status?: ProfileStatus | BookingStatus | PaymentStatus | string;
    state?: string;
    /** Solo reservas: filtra por estado del reembolso (p. ej. "pending_approval"). */
    refund_status?: string;
    /** Solo reservas: requested_no_response | unpaid_expired | unconfirmed_payment. */
    stale?: string;
    role?: string;
    is_verified?: boolean;
    is_active?: boolean;
};

export type AdminAuditLogOut = {
    id: string;
    admin_user_id: string | null;
    admin_email: string | null;
    action: string;
    target_type: string | null;
    target_id: string | null;
    before_state: Record<string, unknown> | null;
    after_state: Record<string, unknown> | null;
    ip_address: string | null;
    created_at: string;
};
