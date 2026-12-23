import { ApiError, apiFetch } from "@/lib/api";
import type {
    AdminActivityItem,
    AdminApproveRefund,
    AdminAuditLogOut,
    AdminBookingCancel,
    AdminBookingDetailOut,
    AdminBookingOut,
    AdminListParams,
    AdminPaymentOut,
    AdminProfileStatusUpdate,
    AdminStatsOut,
    AdminSupportTicketOut,
    AdminUserOut,
    AdminUserUpdate,
    AdminVerifyPaymentOut,
    ContractorProfileAdminOut,
    MusicianProfileAdminOut,
    ProfileReviewAction,
    SupportTicketRespond,
} from "@/types/api";

function getApiUrl(): string {
    if (typeof window !== "undefined") {
        return process.env.NEXT_PUBLIC_API_URL || "/api/v1";
    }
    return (
        process.env.API_URL_INTERNAL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:8000/api/v1"
    );
}

function toQuery(params: AdminListParams = {}) {
    const search = new URLSearchParams();
    if (params.skip != null) search.set("skip", String(params.skip));
    if (params.limit != null) search.set("limit", String(params.limit));
    if (params.q) search.set("q", params.q);
    if (params.status) search.set("status", String(params.status));
    if (params.state) search.set("state", String(params.state));
    if (params.refund_status) search.set("refund_status", params.refund_status);
    if (params.stale) search.set("stale", params.stale);
    if (params.role) search.set("role", params.role);
    if (params.is_verified != null) search.set("is_verified", String(params.is_verified));
    if (params.is_active != null) search.set("is_active", String(params.is_active));
    const qs = search.toString();
    return qs ? `?${qs}` : "";
}

export function getAdminStats() {
    return apiFetch<AdminStatsOut>("/admin/stats");
}

export function getAdminUsers(params: AdminListParams = {}) {
    return apiFetch<AdminUserOut[]>(`/admin/users${toQuery({ limit: 50, ...params })}`);
}

export function updateAdminUser(userId: string, payload: AdminUserUpdate) {
    return apiFetch<AdminUserOut>(`/admin/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
    });
}

export function getAdminMusicians(params: AdminListParams = {}) {
    return apiFetch<MusicianProfileAdminOut[]>(
        `/admin/musicians${toQuery({ limit: 50, ...params })}`,
    );
}

export function getAdminContractors(params: AdminListParams = {}) {
    return apiFetch<ContractorProfileAdminOut[]>(
        `/admin/contractors${toQuery({ limit: 50, ...params })}`,
    );
}

export function getPendingMusicians() {
    return apiFetch<MusicianProfileAdminOut[]>("/admin/musicians/pending");
}

export function getPendingContractors() {
    return apiFetch<ContractorProfileAdminOut[]>("/admin/contractors/pending");
}

export function getAdminActivity(limit = 30, skip = 0) {
    return apiFetch<AdminActivityItem[]>(`/admin/activity?limit=${limit}&skip=${skip}`);
}

export function listAdminAuditLogs(params: {
    action?: string;
    target_type?: string;
    target_id?: string;
    skip?: number;
    limit?: number;
} = {}) {
    const search = new URLSearchParams();
    if (params.action) search.set("action", params.action);
    if (params.target_type) search.set("target_type", params.target_type);
    if (params.target_id) search.set("target_id", params.target_id);
    if (params.skip != null) search.set("skip", String(params.skip));
    search.set("limit", String(params.limit ?? 50));
    return apiFetch<AdminAuditLogOut[]>(`/admin/audit-logs?${search.toString()}`);
}

export function forceCompleteAdminBooking(bookingId: string) {
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}/force-complete`, {
        method: "POST",
    });
}

export function approveMusicianProfile(musicianId: string) {
    return apiFetch<MusicianProfileAdminOut>(`/admin/musicians/${musicianId}/approve`, {
        method: "POST",
    });
}

export function rejectMusicianProfile(musicianId: string, payload: ProfileReviewAction) {
    return apiFetch<MusicianProfileAdminOut>(`/admin/musicians/${musicianId}/reject`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function moderateMusicianProfile(
    musicianId: string,
    payload: AdminProfileStatusUpdate,
) {
    return apiFetch<MusicianProfileAdminOut>(`/admin/musicians/${musicianId}/moderate`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function approveContractorProfile(contractorId: string) {
    return apiFetch<ContractorProfileAdminOut>(`/admin/contractors/${contractorId}/approve`, {
        method: "POST",
    });
}

export function rejectContractorProfile(
    contractorId: string,
    payload: ProfileReviewAction,
) {
    return apiFetch<ContractorProfileAdminOut>(
        `/admin/contractors/${contractorId}/reject`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function moderateContractorProfile(
    contractorId: string,
    payload: AdminProfileStatusUpdate,
) {
    return apiFetch<ContractorProfileAdminOut>(
        `/admin/contractors/${contractorId}/moderate`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function getMusicianAdminDetail(musicianId: string) {
    return apiFetch<MusicianProfileAdminOut>(`/admin/musicians/${musicianId}`);
}

export function getContractorAdminDetail(contractorId: string) {
    return apiFetch<ContractorProfileAdminOut>(`/admin/contractors/${contractorId}`);
}

export function getAdminBookings(params: AdminListParams = {}) {
    return apiFetch<AdminBookingOut[]>(
        `/admin/bookings${toQuery({ limit: 50, ...params })}`,
    );
}

export function getAdminBooking(bookingId: string) {
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}`);
}

export function getAdminBookingDetail(bookingId: string) {
    return apiFetch<AdminBookingDetailOut>(`/admin/bookings/${bookingId}/detail`);
}

/** PDF generado on-demand desde el snapshot (o legacy). Requiere sesión de admin. */
export async function getAdminBookingContractPdfBlob(bookingId: string): Promise<Blob> {
    const endpoint = `/admin/bookings/${bookingId}/contract-pdf`;
    let res: Response;
    try {
        res = await fetch(`${getApiUrl()}${endpoint}`, {
            method: "GET",
            credentials: "include",
        });
    } catch {
        throw new ApiError(
            endpoint,
            0,
            "No se pudo conectar con el servidor. Verifica que la aplicación esté en ejecución.",
        );
    }

    if (!res.ok) {
        let message = `Error ${res.status}`;
        try {
            const body = await res.json();
            if (typeof body.detail === "string") message = body.detail;
        } catch {
            // ignore
        }
        throw new ApiError(endpoint, res.status, message);
    }

    return res.blob();
}

export function cancelAdminBooking(bookingId: string, payload: AdminBookingCancel = {}) {
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}/cancel`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

/**
 * Aprueba el reembolso de una cancelación pendiente de aprobación.
 * Sin `amount` (o null) se reembolsa el monto calculado por la política;
 * `0` rechaza el reembolso. El backend responde 400 si supera lo retenido.
 */
export function approveAdminCancellationRefund(
    bookingId: string,
    amount?: string | number | null,
) {
    const payload: AdminApproveRefund = { amount: amount ?? null };
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}/approve-refund`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

/**
 * Consulta a Mercado Pago el pago de una reserva y lo registra si está aprobado.
 * Es la herramienta manual cuando un aviso (webhook) no llegó.
 */
export function verifyAdminBookingPayment(bookingId: string) {
    return apiFetch<AdminVerifyPaymentOut>(`/admin/bookings/${bookingId}/verify-payment`, {
        method: "POST",
    });
}

/**
 * Registra que el admin ya transfirió el reembolso aprobado de una cancelación.
 * Mercado Pago solo cobra: aquí se deja la referencia de la operación y se avisa al contratante.
 */
export function markAdminCancellationRefundSent(
    bookingId: string,
    payload: { reference: string; notes?: string | null },
) {
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}/refund-sent`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}

export function disableAdminBookingShare(bookingId: string) {
    return apiFetch<AdminBookingOut>(`/admin/bookings/${bookingId}/disable-share`, {
        method: "POST",
    });
}

export function getAdminPayments(params: AdminListParams = {}) {
    return apiFetch<AdminPaymentOut[]>(
        `/admin/payments${toQuery({ limit: 50, ...params })}`,
    );
}

/**
 * Registra el reembolso manual de un pago marcado con needs_refund (SEC4-06).
 * `reference` es la referencia de la transferencia con la que se devolvió el dinero.
 */
export function refundAdminPayment(paymentId: string, reference: string) {
    return apiFetch<AdminPaymentOut>(`/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ manual_reason: reference }),
    });
}

export function getAdminPaymentInstructions() {
    return apiFetch<import("@/types/api").PlatformPaymentInstructions>(
        "/admin/payment-instructions",
    );
}

export function updateAdminPaymentInstructions(payload: {
    phone_number: string;
    phone_label?: string;
    account_name?: string | null;
    qr_image_url?: string | null;
    instructions?: string | null;
    platform_fee_percent?: number;
}) {
    return apiFetch<import("@/types/api").PlatformPaymentInstructions>(
        "/admin/payment-instructions",
        {
            method: "PUT",
            body: JSON.stringify(payload),
        },
    );
}

export type AdminAssistantLimits = {
    monthly_ai_calls_per_musician: number;
    monthly_audio_per_musician: number;
    monthly_sim_calls_per_musician: number;
    max_messages_per_contact_per_hour: number;
    daily_ai_calls_global: number;
    global_calls_today: number;
};

export type AdminMusicianAssistantRow = {
    user_id: string;
    fullname: string;
    email: string;
    stage_name: string | null;
    whatsapp_connected: boolean;
    ai_calls_used: number;
    ai_calls_limit: number;
    audio_used: number;
    audio_limit: number;
    sim_calls_used: number;
    sim_calls_limit: number;
    ai_calls_limit_override: number | null;
    audio_limit_override: number | null;
    sim_calls_limit_override: number | null;
    admin_paused: boolean;
    admin_pause_reason: string | null;
};

export type AdminMusicianAssistantOverridePayload = {
    ai_calls_limit_override?: number | null;
    audio_limit_override?: number | null;
    sim_calls_limit_override?: number | null;
    admin_paused?: boolean;
    admin_pause_reason?: string | null;
};

export function getAdminAssistantLimits() {
    return apiFetch<AdminAssistantLimits>("/admin/assistant-limits");
}

export function updateAdminAssistantLimits(
    payload: Omit<AdminAssistantLimits, "global_calls_today">,
) {
    return apiFetch<AdminAssistantLimits>("/admin/assistant-limits", {
        method: "PUT",
        body: JSON.stringify(payload),
    });
}

export function listAdminAssistantMusicians(q?: string) {
    return apiFetch<AdminMusicianAssistantRow[]>(
        `/admin/assistant-musicians${toQuery({ q: q?.trim() || undefined, limit: 100 })}`,
    );
}

export function updateAdminAssistantMusician(
    userId: string,
    payload: AdminMusicianAssistantOverridePayload,
) {
    return apiFetch<AdminMusicianAssistantRow>(`/admin/assistant-musicians/${userId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
    });
}

export function getAdminSettlements(
    params: { state?: string; skip?: number; limit?: number } = {},
) {
    return apiFetch<import("@/types/api").AdminSettlementOut[]>(
        `/admin/settlements${toQuery({ limit: 50, ...params })}`,
    );
}

export function getAdminPayoutRequests(
    params: { status?: string; skip?: number; limit?: number } = {},
) {
    return apiFetch<import("@/types/api").AdminPayoutRequestOut[]>(
        `/admin/payout-requests${toQuery({ limit: 50, ...params })}`,
    );
}

export function processAdminPayoutRequest(
    requestId: string,
    payload: { notes?: string | null } = {},
) {
    return apiFetch<import("@/types/api").AdminPayoutRequestOut>(
        `/admin/payout-requests/${requestId}/process`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function rejectAdminPayoutRequest(
    requestId: string,
    payload: { notes?: string | null } = {},
) {
    return apiFetch<import("@/types/api").AdminPayoutRequestOut>(
        `/admin/payout-requests/${requestId}/reject`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function settleAdminBooking(
    bookingId: string,
    payload: {
        musician_amount: number;
        contractor_refund: number;
        notes?: string | null;
        payout_reference?: string | null;
        payout_evidence_url?: string | null;
    },
) {
    return apiFetch<import("@/types/api").AdminSettlementOut>(
        `/admin/settlements/${bookingId}/settle`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function releaseAdminSettlement(
    bookingId: string,
    payload: {
        payout_reference?: string | null;
        payout_evidence_url?: string | null;
        payout_notes?: string | null;
    } = {},
) {
    return apiFetch<import("@/types/api").AdminSettlementOut>(
        `/admin/settlements/${bookingId}/release`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

/** Solo trae lo que está listo para pagar. */
export function getAdminSettlementsExportUrl(): string {
    return `${getApiUrl()}/admin/settlements/export`;
}

export function getAdminTodo() {
    return apiFetch<import("@/types/api").AdminTodo>("/admin/todo");
}

export function getAdminPayables() {
    return apiFetch<import("@/types/api").AdminPayableMusician[]>("/admin/payables");
}

export function getAdminRefunds() {
    return apiFetch<import("@/types/api").AdminRefundTask[]>("/admin/refunds");
}

export function requestMusicianPayoutAccount(musicianId: string) {
    return apiFetch<{ requested_at: string; sent_now: boolean }>(
        `/admin/payables/${musicianId}/request-account`,
        { method: "POST" },
    );
}

/** Registra una transferencia ya hecha: todos los shows quedan pagados a la vez. */
export function registerMusicianPayout(
    musicianId: string,
    payload: {
        booking_ids: string[];
        expected_amount: number;
        reference: string | null;
        evidence_url?: string | null;
        notes?: string | null;
    },
) {
    return apiFetch<import("@/types/api").AdminRegisterPayoutOut>(
        `/admin/payables/${musicianId}/pay`,
        { method: "POST", body: JSON.stringify(payload) },
    );
}

export function sendAdminRefundTransfer(
    bookingId: string,
    payload: {
        evidence_url: string;
        notes?: string | null;
    },
) {
    return apiFetch<import("@/types/api").AdminSettlementOut>(
        `/admin/settlements/${bookingId}/refund-transfer`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function getAdminEmailTemplates() {
    return apiFetch<import("@/types/api").EmailTemplateOut[]>("/admin/email/templates");
}

export function updateAdminEmailTemplate(
    slug: string,
    payload: import("@/types/api").EmailTemplateUpdate,
) {
    return apiFetch<import("@/types/api").EmailTemplateOut>(`/admin/email/templates/${slug}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
    });
}

export function previewAdminEmailTemplate(
    slug: string,
    payload: import("@/types/api").EmailTemplatePreviewRequest = {},
) {
    return apiFetch<import("@/types/api").EmailLogOut>(
        `/admin/email/templates/${slug}/preview`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function renderAdminEmailTemplate(
    slug: string,
    payload: import("@/types/api").EmailTemplateRenderRequest = {},
) {
    return apiFetch<import("@/types/api").EmailTemplateRenderOut>(
        `/admin/email/templates/${slug}/render`,
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
    );
}

export function getAdminEmailLogs(params: {
    skip?: number;
    limit?: number;
    status?: string;
    template_slug?: string;
    q?: string;
} = {}) {
    const search = new URLSearchParams();
    if (params.skip != null) search.set("skip", String(params.skip));
    if (params.limit != null) search.set("limit", String(params.limit));
    if (params.status) search.set("status", params.status);
    if (params.template_slug) search.set("template_slug", params.template_slug);
    if (params.q) search.set("q", params.q);
    const qs = search.toString();
    return apiFetch<import("@/types/api").EmailLogOut[]>(
        `/admin/email/logs${qs ? `?${qs}` : ""}`,
    );
}

export function getAdminSupportTickets(params: AdminListParams = {}) {
    return apiFetch<AdminSupportTicketOut[]>(
        `/admin/support/tickets${toQuery({ limit: 50, ...params })}`,
    );
}

export function getAdminSupportTicket(ticketId: string) {
    return apiFetch<AdminSupportTicketOut>(`/admin/support/tickets/${ticketId}`);
}

export function respondAdminSupportTicket(ticketId: string, payload: SupportTicketRespond) {
    return apiFetch<AdminSupportTicketOut>(`/admin/support/tickets/${ticketId}/respond`, {
        method: "POST",
        body: JSON.stringify(payload),
    });
}
