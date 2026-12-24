"use client";

import { createPortal } from "react-dom";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
    Avatar,
    Button,
    Chip,
    Dropdown,
    DropdownItem,
    DropdownMenu,
    DropdownTrigger,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Tooltip,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import CircularStepper, {
    type CircularStepItem,
} from "@/components/ui/circular-stepper";
import BookingAchievementShareModal from "@/components/booking/booking-achievement-share-modal";
import BookingCalendarSyncModal from "@/components/booking/booking-calendar-sync-modal";
import BookingCloseShowCard from "@/components/booking/booking-close-show-card";
import BookingComplaintPanel from "@/components/booking/booking-complaint-panel";
import BookingContractorActions from "@/components/booking/booking-contractor-actions";
import BookingDateHistory from "@/components/booking/booking-date-history";
import BookingDateProposalCard from "@/components/booking/booking-date-proposal-card";
import BookingDocumentsCard from "@/components/booking/booking-documents-card";
import BookingEditCommitmentModal from "@/components/booking/booking-edit-commitment-modal";
import BookingEnsemblePanel from "@/components/booking/booking-ensemble-panel";
import BookingFinalReviewModal from "@/components/booking/booking-final-review-modal";
import BookingLiveLocationCard from "@/components/booking/booking-live-location-card";
import BookingMemberInviteCard from "@/components/booking/booking-member-invite-card";
import BookingMemberPayoutPanel from "@/components/booking/booking-member-payout-panel";
import BookingPendingChangesModal from "@/components/booking/booking-pending-changes-modal";
import BookingQuoteForm, { saveQuoteDraft } from "@/components/booking/booking-quote-form";
import BookingRepertoirePicker from "@/components/booking/booking-repertoire-picker";
import BookingRescheduleModal from "@/components/booking/booking-reschedule-modal";
import BookingReviewStatusCountdown from "@/components/booking/booking-review-status-countdown";
import BookingReviewsTimeline from "@/components/booking/booking-reviews-timeline";
import BookingShareCard from "@/components/booking/booking-share-card";
import CancellationRefundNotice from "@/components/booking/cancellation-refund-notice";
import RecommendContractorCard from "@/components/booking/recommend-contractor-card";
import LocationMapPreview from "@/components/ui/location-map-preview";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { useAuth } from "@/contexts/auth-context";
import { useNotifications } from "@/contexts/notifications-context";
import { createBookingLink } from "@/lib/booking-links";
import {
    BOOKING_STATUS_COLORS,
    formatBookingDate,
    formatBookingTime,
    formatCurrency,
    getBookingStatusChipVariant,
    getBookingStatusHint,
    CONFIRMED_BOOKING_STATUSES,
    getBookingStatusLabel,
    isConfirmedBookingStatus,
    isEventUpcoming,
} from "@/lib/booking-labels";
import { hasOpenDateProposal } from "@/lib/booking-reschedule";
import { buildBookingTimeline, getBookingStage } from "@/lib/booking-timeline";
import {
    cancelBookingChange,
    createContractorBookingAccessLink,
    getBooking,
    getContractorRecommendation,
    listBookingMessages,
    listBookingReviews,
    postBookingMessage,
    reportBookingNoShow,
    requoteBooking,
    startBookingEvent,
    switchBookingPaymentMode,
} from "@/lib/bookings";
import {
    chatClosedReason,
    formatDeadline,
    isMissedRequest,
    isShowFinished,
    moneyStateSummary,
    quoteValidity,
    SUPPORT_EMAIL,
} from "@/lib/booking-status";
import { formatDateTime, todayPeruIso } from "@/lib/date-utils";
import {
    buildGoogleMapsUrl,
    parseLocationReference,
} from "@/lib/geocoding";
import {
    contractorPayableTotal,
    isDirectExternalBooking,
    parseDirectBookingAdvance,
    platformFeeAmount,
} from "@/lib/platform-fee";
import { resolveUploadUrl } from "@/lib/uploads";
import type {
    BookingMessageOut,
    BookingOut,
    UserRole,
} from "@/types/api";
import { useConfirm } from "@/hooks/use-confirm";

type Role = Extract<UserRole, "musician" | "contractor">;

type DetailModalKey =
    | null
    | "contract"
    | "team"
    | "chat"
    | "reviews"
    | "map"
    | "quote"
    | "contractor_act"
    | "repertoire"
    | "complaint"
    | "share_guests"
    | "member_invite";

const COMPLAINT_STATUS_LABEL: Record<string, string> = {
    open: "Reclamo abierto",
    musician_accepted: "Reclamo en revisión",
    musician_responded: "Reclamo en revisión",
    settled: "Reclamo resuelto",
};

function complaintHint(booking: BookingOut, role: Role): string | null {
    if (!booking.complaint_status) return null;
    if (booking.complaint_status === "settled") {
        return "Esta reserva tuvo un reclamo que ya se resolvió.";
    }
    if (role === "musician" && booking.complaint_status === "open") {
        return booking.complaint_reason
            ? `El cliente reclamó: “${booking.complaint_reason}”. Responde con tu versión.`
            : "El cliente presentó un reclamo. Responde con tu versión.";
    }
    if (isDirectExternalBooking(booking)) {
        return role === "contractor" && booking.complaint_status === "open"
            ? "Recibimos tu reclamo. El músico está por responder. El pago fue directo, así que Chivapp media pero no puede devolver ese dinero."
            : "El equipo de Chivapp está revisando el caso. El pago fue directo entre ustedes: Chivapp no retiene ese dinero.";
    }
    if (role === "contractor" && booking.complaint_status === "open") {
        return "Recibimos tu reclamo. El músico está por responder y tu dinero sigue retenido.";
    }
    return "El equipo de Chivapp está revisando el caso. El dinero sigue retenido.";
}

function formatBookingCode(booking: BookingOut): string {
    const year = booking.event_date?.slice(0, 4) || "2026";
    const shortId = booking.id.replace(/-/g, "").slice(0, 4).toUpperCase();
    return `#CHV-${year}-${shortId}`;
}

function formatEventTitle(eventType?: string | null): string {
    const trimmed = eventType?.trim();
    if (!trimmed) return "Evento";
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isPhonePlaceholderCustomerName(name?: string | null): boolean {
    if (!name) return false;
    return /^Cliente\s*\([+\d\s-]+\)$/i.test(name.trim());
}

function computeBookingDurationHours(
    startTime: string,
    endTime?: string | null,
): string | null {
    if (!endTime) return null;
    const [sh, sm] = startTime.slice(0, 5).split(":").map(Number);
    const [eh, em] = endTime.slice(0, 5).split(":").map(Number);
    if (
        !Number.isFinite(sh) ||
        !Number.isFinite(sm) ||
        !Number.isFinite(eh) ||
        !Number.isFinite(em)
    ) {
        return null;
    }
    let diffMinutes = eh * 60 + em - (sh * 60 + sm);
    if (diffMinutes <= 0) diffMinutes += 24 * 60;
    const hours = Math.round((diffMinutes / 60) * 10) / 10;
    return `${hours}h`;
}

function extractPhoneFromText(text?: string | null): string | null {
    if (!text) return null;
    const match = text.match(/(\+?\d[\d\s-]{6,14}\d)/);
    if (!match) return null;
    const digits = match[1].replace(/\D/g, "");
    if (digits.length < 7) return null;
    return match[1].trim();
}

function resolveCounterpartyPhone(
    booking: BookingOut,
    role: Role,
): {
    displayPhone: string | null;
    telHref: string | null;
    waDigits: string | null;
} {
    const raw =
        role === "musician"
            ? booking.contractor_phone ||
              extractPhoneFromText(booking.contractor_name)
            : booking.musician_phone ||
              extractPhoneFromText(booking.musician_name);

    if (!raw) {
        return { displayPhone: null, telHref: null, waDigits: null };
    }
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 7) {
        return { displayPhone: null, telHref: null, waDigits: null };
    }
    const waDigits = digits.length === 9 ? `51${digits}` : digits;
    const formatted =
        digits.length === 9
            ? `+51 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
            : digits.length === 11 && digits.startsWith("51")
              ? `+51 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`
              : raw.trim();

    return {
        displayPhone: formatted,
        telHref: `tel:+${waDigits}`,
        waDigits,
    };
}

function buildQuickWhatsAppUrl({
    waDigits,
    booking,
    role,
    detailHref,
}: {
    waDigits: string;
    booking: BookingOut;
    role: Role;
    detailHref: string;
}): string {
    const origin =
        typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = origin ? `${origin}${detailHref}` : "";
    const dateStr = formatBookingDate(booking.event_date);
    const timeStr = formatBookingTime(booking.start_time);
    const place =
        [booking.location_address, booking.location_city]
            .filter(Boolean)
            .join(", ") || "la ubicación acordada";

    let message = "";
    if (role === "musician") {
        if (
            booking.status === "accepted" ||
            booking.status === "contract_pending" ||
            booking.status === "contract_signed"
        ) {
            message = `¡Hola! Te escribo por tu reserva de ${booking.event_type} para el ${dateStr} a las ${timeStr} en ${place}.${fullUrl ? ` Aquí puedes revisar los detalles: ${fullUrl}` : ""}`;
        } else if (booking.status === "payment_retained") {
            message = `¡Hola! Confirmamos nuestra presentación para tu evento (${booking.event_type}) el ${dateStr} a las ${timeStr} en ${place}. Quedamos atentos para coordinar cualquier detalle.`;
        } else if (booking.status === "in_progress") {
            message = `¡Hola! Ya estamos en curso para tu presentación de ${booking.event_type} en ${place}.`;
        } else {
            message = `¡Hola! Te escribo respecto a tu evento (${booking.event_type}) del ${dateStr} a las ${timeStr}.`;
        }
    } else {
        message = `¡Hola! Te escribo por la reserva de ${booking.event_type} para el ${dateStr} a las ${timeStr} en ${place}.`;
    }

    return `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}`;
}

function resolvePaymentStatusSummary(
    booking: BookingOut,
    isDirectBooking: boolean,
    role: Role,
    advanceAmount?: number | null,
): {
    label: string;
    toneClass: string;
} {
    const money = isDirectBooking ? null : moneyStateSummary(booking, role);
    if (money) return money;
    if (booking.status === "cancelled") {
        return {
            label: "Reserva cancelada",
            toneClass: "text-danger-text",
        };
    }
    if (isDirectBooking) {
        if (
            booking.status === "completed" ||
            booking.status === "payment_released"
        ) {
            return {
                label: "Cobro directo finalizado",
                toneClass: "text-success-text",
            };
        }
        if (advanceAmount != null && advanceAmount > 0) {
            return {
                label: `Monto abonado: ${formatCurrency(advanceAmount)}`,
                toneClass: "text-success-text",
            };
        }
        return {
            label: "Cobro directo con el cliente",
            toneClass: "text-default-500",
        };
    }
    switch (booking.status) {
        case "contract_signed":
            return {
                label: "Falta el pago del cliente",
                toneClass: "text-primary-text",
            };
        default:
            return {
                label: isConfirmedBookingStatus(booking.status)
                    ? "Reserva confirmada"
                    : "Pendiente de acuerdo y pago",
                toneClass: "text-default-600",
            };
    }
}

export type BookingDetailPreviewProps = {
    booking: BookingOut;
    role: Role;
    urgent: boolean;
    /** Hay un pago por confirmarse: no se invita a pagar otra vez. */
    isPaymentInReview?: boolean;
    detailHref: string;
    canCancel: boolean;
    onCancel: () => void;
    onBookingUpdated?: (updated: BookingOut) => void;
    memberBadge?: boolean;
};

export function BookingDetailPreviewContent({
    booking,
    role,
    urgent,
    isPaymentInReview = false,
    detailHref,
    canCancel,
    onCancel,
    onBookingUpdated,
    memberBadge = false,
}: BookingDetailPreviewProps) {
    const { user } = useAuth();
    const [isStartingShow, setIsStartingShow] = useState(false);
    const [isWithdrawingChange, setIsWithdrawingChange] = useState(false);
    const { confirm, confirmDialog } = useConfirm();
    const [isSwitchingPaymentMode, setIsSwitchingPaymentMode] = useState(false);
    const [isNoShowModalOpen, setIsNoShowModalOpen] = useState(false);
    const [isReportingNoShow, setIsReportingNoShow] = useState(false);
    const [isCreatingContractorAccessLink, setIsCreatingContractorAccessLink] =
        useState(false);
    const [contractorAccessLink, setContractorAccessLink] = useState<
        string | null
    >(null);
    const [isCreatingClientLink, setIsCreatingClientLink] = useState(false);
    const [generatedClientLink, setGeneratedClientLink] = useState<
        string | null
    >(null);

    // Modales de acción e información integrada (sin redirigir de página)
    const [activeModal, setActiveModal] = useState<DetailModalKey>(null);
    const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
    const [isShareAchievementOpen, setIsShareAchievementOpen] = useState(false);
    const [isEditCommitmentOpen, setIsEditCommitmentOpen] = useState(false);
    const [isPendingChangesOpen, setIsPendingChangesOpen] = useState(false);
    const [isCalendarSyncOpen, setIsCalendarSyncOpen] = useState(false);
    const [isFinalReviewOpen, setIsFinalReviewOpen] = useState(false);
    const [startWithClaim, setStartWithClaim] = useState(false);
    const [isRequoting, setIsRequoting] = useState(false);
    // La reserva pasa a «completada» al cerrarla: mantiene visible el resultado y los siguientes pasos.
    const [isClosingShow, setIsClosingShow] = useState(false);

    // Estado de mensajes y reseñas para los modales integrados
    const [messages, setMessages] = useState<BookingMessageOut[]>([]);
    const [messagesError, setMessagesError] = useState<string | null>(null);
    const [messageBody, setMessageBody] = useState("");
    const [isSendingMessage, setIsSendingMessage] = useState(false);
    const [hasContractorReview, setHasContractorReview] = useState(false);
    const [hasMusicianRecommendation, setHasMusicianRecommendation] =
        useState(false);
    const [isLoadingMusicianRec, setIsLoadingMusicianRec] = useState(false);

    const isDirectBooking = isDirectExternalBooking(booking);
    const { markReadForBooking } = useNotifications();

    useEffect(() => {
        if (!booking.id) return;
        void markReadForBooking(booking.id);
    }, [booking.id, markReadForBooking]);
    const isGuestContractor = Boolean(
        booking.contractor_is_guest ||
            /^Cliente\s*\(/i.test(booking.contractor_name?.trim() || ""),
    );
    const confirmed = isConfirmedBookingStatus(booking.status);
    const upcoming = isEventUpcoming(booking.event_date, booking.start_time);
    const isMemberView = role === "musician" && memberBadge;
    const memberAccepted =
        isMemberView && booking.member_invite_status === "accepted";
    const memberPending =
        isMemberView && booking.member_invite_status === "pending";

    const loadMessages = useCallback(() => {
        setMessagesError(null);
        listBookingMessages(booking.id)
            .then((data) => {
                setMessages(data);
                setMessagesError(null);
            })
            .catch((err) => {
                setMessages([]);
                setMessagesError(
                    err instanceof Error && err.message
                        ? err.message
                        : "No pudimos cargar los mensajes de la reserva.",
                );
            });
    }, [booking.id]);

    const loadReviewState = useCallback(() => {
        listBookingReviews(booking.id)
            .then((reviews) =>
                setHasContractorReview(
                    reviews.some((r) => Boolean(r.is_final)),
                ),
            )
            .catch(() => setHasContractorReview(false));

        if (!isMemberView) {
            setIsLoadingMusicianRec(true);
            getContractorRecommendation(booking.id)
                .then((rec) => setHasMusicianRecommendation(rec != null))
                .catch(() => setHasMusicianRecommendation(false))
                .finally(() => setIsLoadingMusicianRec(false));
        }
    }, [booking.id, isMemberView]);

    useEffect(() => {
        if (activeModal === "chat") {
            void Promise.resolve().then(() => loadMessages());
            const interval = window.setInterval(() => {
                if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
                loadMessages();
            }, 6000);
            return () => window.clearInterval(interval);
        } else if (activeModal === "reviews") {
            void Promise.resolve().then(() => loadReviewState());
        }
    }, [activeModal, loadMessages, loadReviewState]);

    const rawContractorName = booking.contractor_name?.trim() || "";
    const hasPhonePlaceholderName =
        isPhonePlaceholderCustomerName(rawContractorName);

    const party =
        role === "contractor"
            ? {
                  label: "Músico / Agrupación",
                  name: booking.musician_name?.trim() || "Músico",
                  subtitle: "Músico / Agrupación",
                  imageUrl: resolveUploadUrl(booking.musician_image_url),
                  profileHref: `/musicians/${booking.musician_id}`,
                  canViewProfile: true,
                  icon: "material-symbols:music-note",
              }
            : {
                  label: "Cliente",
                  name: hasPhonePlaceholderName
                      ? "Cliente directo"
                      : rawContractorName || "Cliente",
                  subtitle: isGuestContractor
                      ? hasPhonePlaceholderName
                          ? "Contacto registrado por teléfono"
                          : "Cliente de contrata directa"
                      : "Cliente registrado en Chivapp",
                  imageUrl: resolveUploadUrl(booking.contractor_image_url),
                  profileHref: `/contractors/${booking.contractor_id}`,
                  canViewProfile: !isGuestContractor,
                  icon: "material-symbols:person",
              };

    const phoneInfo = resolveCounterpartyPhone(booking, role);
    const waUrl = phoneInfo.waDigits
        ? buildQuickWhatsAppUrl({
              waDigits: phoneInfo.waDigits,
              booking,
              role,
              detailHref,
          })
        : null;

    const durationComputed = computeBookingDurationHours(
        booking.start_time,
        booking.end_time,
    );
    const timeLabel = `${formatBookingTime(booking.start_time)}${
        booking.end_time ? ` – ${formatBookingTime(booking.end_time)}` : ""
    }${durationComputed ? ` (${durationComputed})` : ""}`;
    const rawDateLabel = formatBookingDate(booking.event_date);
    const dateLabel = rawDateLabel
        ? rawDateLabel.charAt(0).toUpperCase() + rawDateLabel.slice(1)
        : "";
    const whenLabel = `${dateLabel} · ${timeLabel}`;
    const coords = parseLocationReference(booking.location_reference);
    const nonCoordReference =
        !coords && booking.location_reference?.trim()
            ? booking.location_reference.trim()
            : null;
    const mapsUrl = buildGoogleMapsUrl({
        lat: coords?.lat,
        lng: coords?.lng,
        address: booking.location_address,
        city: booking.location_city,
    });
    const addressLine =
        booking.location_address?.trim() || "Dirección exacta por confirmar";
    const cityLine = booking.location_city?.trim() || null;
    const showCityLine = Boolean(
        cityLine &&
            !addressLine.toLowerCase().includes(cityLine.toLowerCase()),
    );

    const totalService =
        booking.price_agreed != null ? Number(booking.price_agreed) : null;
    const fee = platformFeeAmount(booking);
    const contractorTotal = contractorPayableTotal(booking);
    const priceLabel =
        totalService != null ? formatCurrency(totalService) : "Sin cotizar";
    const directAdvanceInfo = parseDirectBookingAdvance(
        booking.musician_quote_notes,
        totalService,
    );
    const paymentSummary = resolvePaymentStatusSummary(
        booking,
        isDirectBooking,
        role,
        directAdvanceInfo.advanceAmount,
    );

    // Al terminar el show la reserva pasa a «Show y cierre», aunque el pago siga protegido.
    const stageStatus =
        isShowFinished(booking) && CONFIRMED_BOOKING_STATUSES.includes(booking.status) && booking.status !== "completed"
            ? "in_progress"
            : booking.status;
    const stage = getBookingStage(stageStatus);
    const timeline = buildBookingTimeline(stageStatus, role);
    const stepperItems: CircularStepItem[] = timeline.steps.map((step) => ({
        id: step.id,
        title: isDirectBooking
            ? step.id === "request"
                ? "Registro"
                : step.id === "quote"
                  ? "Acuerdo"
                  : step.id === "payment"
                    ? "Pago directo"
                    : step.id === "event"
                      ? "Show y cierre"
                      : step.title
            : step.id === "quote"
              ? "Cotización"
              : step.id === "event"
                ? "Show y cierre"
                : step.title,
        state:
            step.state === "done"
                ? "done"
                : step.state === "current"
                  ? "current"
                  : "upcoming",
    }));
    const stageHeaderTitle =
        stage.index === 5 ? "Show y cierre" : stage.title;

    const disputeHint = complaintHint(booking, role);
    const isCompletedWithoutDispute =
        (booking.status === "completed" ||
            booking.status === "payment_released") &&
        !disputeHint;
    const hintText = disputeHint
        ? disputeHint
        : isMissedRequest(booking)
          ? "La fecha del evento pasó sin una cotización. Esta solicitud ya no se puede contratar."
        : booking.status === "cancelled" && booking.rejection_reason?.trim()
          ? `${booking.cancelled_by === "system" ? "" : "Reserva cancelada. Motivo: "}${booking.rejection_reason.trim()}`
        : isCompletedWithoutDispute
          ? null
          : isDirectBooking
            ? booking.status === "payment_retained"
                ? role === "contractor"
                    ? "Contrata directa confirmada (pago acordado directamente con el músico, 0 % comisión). Coordina los últimos detalles por llamada o WhatsApp."
                    : "Contrata directa confirmada (pago gestionado directamente con tu cliente, 0 % comisión). Coordina por llamada o WhatsApp y registra el inicio del show el día del evento."
                : booking.status === "in_progress"
                  ? "Presentación en curso — al finalizar puedes cerrarla con un clic."
                  : booking.status === "contract_pending" ||
                      booking.status === "contract_signed"
                    ? role === "contractor"
                        ? "Revisa y confirma el acuerdo digital para dejar tu reserva lista (pago directo con el músico, sin cobro en plataforma)."
                        : "Pendiente de confirmación del acuerdo digital por parte del cliente (pago directo, 0 % comisión)."
                    : getBookingStatusHint(booking.status, role)
            : getBookingStatusHint(booking.status, role);

    const complaintOpen = booking.complaint_status === "open";
    const inDispute =
        Boolean(booking.complaint_status) &&
        booking.complaint_status !== "settled";

    const displayQuoteNotes = isDirectBooking
        ? directAdvanceInfo.cleanNote
        : booking.musician_quote_notes?.trim() || null;

    const hasEventExtraDetails = Boolean(
        booking.event_description?.trim() || displayQuoteNotes,
    );

    // Permisos y visibilidad de acciones por estado
    const showDateProposal = !isMemberView && hasOpenDateProposal(booking) && upcoming;
    const canReschedule = !isMemberView && Boolean(booking.can_reschedule) && upcoming;
    const hasPendingChanges =
        !isMemberView &&
        !booking.pending_event_date &&
        role === "musician" &&
        booking.status === "change_pending" &&
        booking.change_requested_by === "contractor";
    const waitingOwnChange =
        !isMemberView &&
        !booking.pending_event_date &&
        role === "contractor" &&
        booking.status === "change_pending" &&
        booking.change_requested_by === "contractor";
    const canEditCommitment =
        !isMemberView &&
        booking.status === "payment_retained" &&
        upcoming &&
        !hasPendingChanges;
    const canSyncCalendar =
        (!isMemberView && role === "musician") ||
        (!isMemberView &&
            role === "contractor" &&
            confirmed &&
            booking.status !== "completed") ||
        (isMemberView &&
            memberAccepted &&
            confirmed &&
            booking.status !== "completed");
    const showReviewsSection =
        booking.status === "payment_retained" ||
        booking.status === "change_pending" ||
        booking.status === "in_progress" ||
        booking.status === "payment_released" ||
        booking.status === "completed";
    const showFinished = isShowFinished(booking);
    const isShowDay = booking.event_date === todayPeruIso();
    const isOpenShow =
        booking.status === "payment_retained" ||
        booking.status === "change_pending" ||
        booking.status === "in_progress";
    const canCloseShow =
        !isMemberView &&
        role === "musician" &&
        showFinished &&
        isOpenShow &&
        !booking.complaint_status;
    const showCloseCard = canCloseShow || isClosingShow;
    const canRateAndClose =
        !isMemberView &&
        role === "contractor" &&
        showFinished &&
        Boolean(booking.needs_client_action) &&
        !booking.complaint_status;
    const claimDeadline = booking.claim_deadline_at ?? null;
    const canClaim = !isMemberView && role === "contractor" && showFinished && Boolean(booking.can_claim);
    const claimExpired =
        !isMemberView &&
        role === "contractor" &&
        showFinished &&
        isConfirmedBookingStatus(booking.status) &&
        !booking.complaint_status &&
        claimDeadline != null &&
        !booking.can_claim;
    const validity = quoteValidity(booking);
    const canRequote = !isMemberView && Boolean(booking.can_requote);
    const closedChatReason = chatClosedReason(booking);
    const canPickSongs =
        !isMemberView &&
        role === "contractor" &&
        (booking.status === "payment_retained" || booking.status === "change_pending") &&
        upcoming;
    const canAddReview =
        !isMemberView &&
        role === "contractor" &&
        (booking.status === "payment_retained" ||
            booking.status === "change_pending" ||
            booking.status === "in_progress" ||
            booking.status === "payment_released");
    const showLiveGpsInMapModal =
        booking.status === "payment_retained" ||
        booking.status === "change_pending" ||
        booking.status === "in_progress";
    const canChat =
        booking.status !== "cancelled" && booking.status !== "completed";

    const canMusicianQuote =
        !isMemberView &&
        role === "musician" &&
        (booking.status === "requested" || booking.status === "accepted");
    const canContractorPreConfirmAction =
        !isMemberView &&
        role === "contractor" &&
        !confirmed &&
        booking.status !== "cancelled";
    const contractorActionLabel =
        booking.status === "accepted"
            ? isDirectBooking
                ? "Revisar cotización"
                : "Aceptar y pagar"
            : booking.status === "contract_pending" || booking.status === "contract_signed"
              ? isDirectBooking
                  ? "Confirmar acuerdo"
                  : "Completar pago"
              : "Ver solicitud";
    const canQuickStartShow =
        role === "musician" &&
        !isMemberView &&
        booking.status === "payment_retained" &&
        isShowDay &&
        !showFinished;
    const canGenerateDirectClientLink =
        role === "musician" &&
        !isMemberView &&
        isDirectBooking &&
        booking.status === "payment_retained" &&
        totalService != null &&
        totalService >= 10;
    const canSwitchPaymentMode =
        !isMemberView &&
        role === "musician" &&
        (booking.status === "accepted" ||
            booking.status === "contract_pending" ||
            booking.status === "contract_signed");
    const canShareBookingToContractor =
        !isMemberView &&
        role === "musician" &&
        booking.status !== "cancelled";
    const canReportNoShow =
        !isMemberView &&
        role === "contractor" &&
        !upcoming &&
        isOpenShow &&
        booking.can_claim !== false &&
        !booking.complaint_status;
    const canShareAchievement =
        booking.status === "payment_retained" ||
        booking.status === "in_progress" ||
        booking.status === "payment_released" ||
        booking.status === "completed";

    async function refreshBookingFromServer() {
        try {
            const fresh = await getBooking(booking.id);
            onBookingUpdated?.(fresh);
        } catch {
            // Ignore background refresh error
        }
    }

    async function handleSwitchPaymentMode() {
        const nextMode = isDirectBooking ? "platform" : "direct";
        const accepted = await confirm(
            nextMode === "direct"
                ? {
                      title: "¿El cliente ya te pagó por fuera?",
                      description:
                          "Chivapp dejará de cobrarle y no podrá devolverle el dinero ni ayudarte a cobrar si algo sale mal. El cliente solo firmará el contrato.",
                      confirmLabel: "Sí, omitir el pago",
                      color: "warning",
                  }
                : {
                      title: "¿Volver a cobrar por Chivapp?",
                      description: "El cliente tendrá que pagar la reserva con Mercado Pago para confirmarla.",
                      confirmLabel: "Cobrar por Chivapp",
                      color: "primary",
                  },
        );
        if (!accepted) return;
        setIsSwitchingPaymentMode(true);
        try {
            const updated = await switchBookingPaymentMode(booking.id, nextMode);
            onBookingUpdated?.(updated);
            addToast({
                title:
                    nextMode === "direct"
                        ? "Pago en plataforma omitido (0% comisión)"
                        : "Pago por Mercado Pago reactivado",
                description:
                    nextMode === "direct"
                        ? "El cliente solo tendrá que completar sus datos pendientes y firmar el contrato digital para confirmar."
                        : "El cliente volverá a ver el flujo de pago protegido con Mercado Pago.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo cambiar la modalidad de pago",
                description:
                    error instanceof Error
                        ? error.message
                        : "Inténtalo nuevamente.",
                color: "danger",
            });
        } finally {
            setIsSwitchingPaymentMode(false);
        }
    }

    async function handleShareBookingToContractor() {
        setIsCreatingContractorAccessLink(true);
        try {
            const res = await createContractorBookingAccessLink(booking.id);
            const url = `${window.location.origin}${res.path}`;
            setContractorAccessLink(url);
            let copied = false;
            try {
                await navigator.clipboard.writeText(url);
                copied = true;
            } catch {
                copied = false;
            }
            addToast({
                title: copied
                    ? "Enlace para el cliente copiado"
                    : "Enlace para el cliente generado",
                description:
                    "Compártelo con tu cliente: al ingresar iniciará sesión o creará su cuenta de cliente y entrará directo a esta reserva.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo generar el enlace",
                description:
                    error instanceof Error
                        ? error.message
                        : "Inténtalo nuevamente.",
                color: "danger",
            });
        } finally {
            setIsCreatingContractorAccessLink(false);
        }
    }

    async function handleConfirmReportNoShow() {
        setIsReportingNoShow(true);
        try {
            const res = await reportBookingNoShow(booking.id);
            setIsNoShowModalOpen(false);
            if (res.booking) {
                onBookingUpdated?.(res.booking);
            } else {
                await refreshBookingFromServer();
            }
            addToast({
                title: "Inasistencia reportada",
                description:
                    res.message ||
                    "Se registró el reporte de inasistencia del músico y el caso fue derivado para revisión y reembolso.",
                color: "warning",
            });
        } catch (error) {
            addToast({
                title: "No se pudo reportar la inasistencia",
                description:
                    error instanceof Error
                        ? error.message
                        : "Inténtalo nuevamente.",
                color: "danger",
            });
        } finally {
            setIsReportingNoShow(false);
        }
    }

    async function handleGenerateDirectClientLink() {
        if (!totalService) return;
        setIsCreatingClientLink(true);
        try {
            const cleanContractorName = booking.contractor_name
                ?.replace(/^Cliente\s*\([^)]*\)$/i, "")
                .trim();
            const res = await createBookingLink({
                price: totalService,
                event_date: booking.event_date,
                start_time: booking.start_time,
                end_time: booking.end_time || null,
                event_type: booking.event_type,
                location_address:
                    booking.location_address &&
                    booking.location_address !== "Ubicación por confirmar"
                        ? booking.location_address
                        : null,
                location_city: booking.location_city || null,
                location_reference: booking.location_reference || null,
                client_fullname: cleanContractorName || null,
                client_phone: phoneInfo.waDigits || null,
                event_description: booking.event_description || null,
                source: "direct_booking_followup",
                payment_mode: "direct",
                advance_amount: directAdvanceInfo.advanceAmount ?? null,
                booking_id: booking.id,
            });
            const url = `${window.location.origin}/p/${res.token}`;
            setGeneratedClientLink(url);
            let copied = false;
            try {
                await navigator.clipboard.writeText(url);
                copied = true;
            } catch {
                copied = false;
            }
            addToast({
                title: copied
                    ? "Enlace copiado al portapapeles"
                    : "Enlace generado",
                description:
                    "Envíaselo a tu cliente para que marque la ubicación GPS exacta, complete sus datos y firme el contrato digital (sin cobro).",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo generar el enlace",
                description:
                    error instanceof Error
                        ? error.message
                        : "Inténtalo nuevamente.",
                color: "danger",
            });
        } finally {
            setIsCreatingClientLink(false);
        }
    }

    async function handleQuickStartShow() {
        setIsStartingShow(true);
        try {
            const updated = await startBookingEvent(booking.id);
            onBookingUpdated?.(updated);
            addToast({
                title: "Presentación en curso",
                description: "El estado de la reserva pasó a Show en curso.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "Aún no se puede iniciar el show",
                description:
                    error instanceof Error
                        ? error.message
                        : "Verifica la fecha y hora del evento.",
                color: "warning",
            });
        } finally {
            setIsStartingShow(false);
        }
    }

    async function handleRequote() {
        setIsRequoting(true);
        try {
            const previous = {
                priceAgreed: booking.price_agreed != null ? String(booking.price_agreed) : "",
                quoteNotes: booking.musician_quote_notes ?? "",
            };
            const updated = await requoteBooking(booking.id);
            onBookingUpdated?.(updated);
            if (role === "musician") {
                saveQuoteDraft(booking.id, previous);
                setActiveModal("quote");
            } else {
                addToast({
                    title: "Pedimos una nueva cotización",
                    description: "Te avisaremos cuando el músico responda.",
                    color: "success",
                });
            }
        } catch (error) {
            addToast({
                title: "No se pudo volver a cotizar",
                description: error instanceof Error ? error.message : "Inténtalo de nuevo.",
                color: "danger",
            });
        } finally {
            setIsRequoting(false);
        }
    }

    async function handleWithdrawChange() {
        setIsWithdrawingChange(true);
        try {
            const updated = await cancelBookingChange(booking.id);
            onBookingUpdated?.(updated);
            addToast({
                title: "Solicitud retirada",
                description: "Se restauraron los datos vigentes de la reserva.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo retirar el cambio",
                description:
                    error instanceof Error
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsWithdrawingChange(false);
        }
    }

    async function handleSendMessage(event: FormEvent) {
        event.preventDefault();
        if (!messageBody.trim()) return;
        setIsSendingMessage(true);
        try {
            const created = await postBookingMessage(booking.id, {
                body: messageBody.trim(),
            });
            setMessages((prev) => [...prev, created]);
            setMessageBody("");
        } catch (error) {
            addToast({
                title: "No se pudo enviar",
                description:
                    error instanceof Error
                        ? error.message
                        : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSendingMessage(false);
        }
    }

    function handleCopyContractorPaymentLink() {
        const link = `${window.location.origin}/contractor/bookings?id=${booking.id}`;
        void navigator.clipboard.writeText(link);
        addToast({
            title: "Enlace copiado",
            description: "Enlace de pago para el cliente copiado al portapapeles.",
            color: "success",
        });
    }

    // Abre directamente el paso pendiente: sin bajar a buscar otro botón.
    const nextAction: { label: string; run?: () => void } = memberPending
        ? { label: "Responder", run: () => setActiveModal("member_invite") }
        : complaintOpen && !isMemberView && role === "musician"
          ? { label: "Responder reclamo", run: () => setActiveModal("complaint") }
          : hasPendingChanges
            ? { label: "Revisar cambio", run: () => setIsPendingChangesOpen(true) }
            : canMusicianQuote
              ? { label: "Cotizar ahora", run: () => setActiveModal("quote") }
              : canContractorPreConfirmAction && !isPaymentInReview
                ? { label: contractorActionLabel, run: () => setActiveModal("contractor_act") }
                : canRateAndClose
                  ? { label: "Calificar y cerrar", run: () => setIsFinalReviewOpen(true) }
                  : { label: "Ver opciones" };

    return (
        <div className="flex flex-col gap-5">
            {confirmDialog}
            {/* 1. Cabecera: Estado, Código, Calendar, Evento, Fecha y Monto */}
            <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-default-200/70 pb-4">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Chip
                            size="sm"
                            color={
                                complaintOpen || (urgent && inDispute)
                                    ? "danger"
                                    : urgent
                                      ? "warning"
                                      : inDispute
                                        ? "danger"
                                        : BOOKING_STATUS_COLORS[booking.status]
                            }
                            variant={
                                urgent || inDispute
                                    ? "solid"
                                    : getBookingStatusChipVariant(booking.status)
                            }
                            startContent={
                                <Icon
                                    icon={
                                        booking.status === "cancelled"
                                            ? "material-symbols:cancel-outline"
                                            : urgent
                                              ? "material-symbols:bolt"
                                              : "material-symbols:check-circle-outline"
                                    }
                                    width={15}
                                    aria-hidden="true"
                                />
                            }
                        >
                            {complaintOpen
                                ? COMPLAINT_STATUS_LABEL[
                                      booking.complaint_status || ""
                                  ] || "Reclamo"
                                : inDispute
                                  ? COMPLAINT_STATUS_LABEL[
                                        booking.complaint_status || ""
                                    ] || "En reclamo"
                                  : urgent
                                    ? `Por atender · ${getBookingStatusLabel(booking.status, role)}`
                                    : isMissedRequest(booking)
                                      ? "Sin cotización"
                                      : getBookingStatusLabel(booking.status, role)}
                        </Chip>
                        {isDirectBooking ? (
                            <Chip size="sm" variant="flat" color="secondary">
                                Contrata directa
                            </Chip>
                        ) : null}
                        <span className="text-xs font-semibold text-default-400 tabular-nums">
                            {formatBookingCode(booking)}
                        </span>
                        {memberBadge ? (
                            <Chip size="sm" variant="flat" color="secondary">
                                Como integrante
                            </Chip>
                        ) : null}
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight mt-2">
                        {formatEventTitle(booking.event_type)}
                    </h2>
                    <p className="text-sm text-default-600 mt-1">
                        {whenLabel}
                    </p>
                    {canReschedule ? (
                        <Button
                            variant="flat"
                            color="primary"
                            radius="full"
                            className="mt-2 min-h-11 font-semibold"
                            startContent={
                                <Icon icon="material-symbols:edit-calendar" width={18} aria-hidden="true" />
                            }
                            onPress={() => setIsRescheduleOpen(true)}
                        >
                            Reprogramar
                        </Button>
                    ) : null}
                </div>

                <div className="sm:text-right shrink-0">
                    <p className="text-xs font-medium text-default-500">
                        {role === "musician"
                            ? "Monto acordado"
                            : "Precio del servicio"}
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-foreground tabular-nums mt-0.5">
                        {priceLabel}
                    </p>
                    <p
                        className={`text-xs font-medium mt-0.5 ${paymentSummary.toneClass}`}
                    >
                        {paymentSummary.label}
                    </p>
                    {validity ? (
                        <p className="mt-0.5 text-xs font-semibold text-warning-text">
                            {validity}
                        </p>
                    ) : null}
                </div>
            </header>

            {/* 2. Progreso de la reserva + Guía del paso actual */}
            {!stage.cancelled ? (
                <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-default-600">
                            Progreso de la reserva
                        </p>
                        <span className="text-xs font-semibold text-primary-text">
                            Etapa {stage.index} de {stage.total} · {stageHeaderTitle}
                        </span>
                    </div>
                    <CircularStepper
                        steps={stepperItems}
                        compact
                        ariaLabel="Progreso de la reserva"
                    />
                </div>
            ) : null}

            {showCloseCard ? (
                <div id={`booking-close-show-${booking.id}`}>
                    <BookingCloseShowCard
                        booking={booking}
                        clientName={party.name === "Cliente" ? "tu cliente" : party.name}
                        onUpdated={(updated) => {
                            setIsClosingShow(true);
                            onBookingUpdated?.(updated);
                        }}
                        onShareAchievement={() => setIsShareAchievementOpen(true)}
                        onSplitWithTeam={() => setActiveModal("team")}
                    />
                </div>
            ) : null}

            {canRequote ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-sm font-bold text-foreground">La cotización venció</p>
                        <p className="text-sm text-default-700">
                            {role === "musician"
                                ? "Si todavía te interesa el show, puedes cotizar de nuevo."
                                : "Si todavía quieres contratar, pide que te coticen otra vez."}
                        </p>
                    </div>
                    <Button
                        color="primary"
                        radius="full"
                        className="min-h-11 shrink-0 font-bold"
                        isLoading={isRequoting}
                        onPress={() => void handleRequote()}
                    >
                        Volver a cotizar
                    </Button>
                </div>
            ) : null}

            {showDateProposal ? (
                <BookingDateProposalCard
                    booking={booking}
                    role={role}
                    onUpdated={(updated) => onBookingUpdated?.(updated)}
                />
            ) : null}
            {!isMemberView ? <BookingDateHistory booking={booking} role={role} /> : null}

            {hintText && !showCloseCard && !canRequote && !showDateProposal ? (
                <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-xs sm:text-sm ${
                        disputeHint
                            ? "border-danger/30 bg-danger/10 text-danger-text"
                            : urgent
                              ? "border-warning/35 bg-warning/10 text-warning-text"
                              : booking.status === "cancelled"
                                ? "border-default-200 bg-default-100/80 text-default-600"
                                : "border-primary/25 bg-primary/10 text-foreground"
                    }`}
                >
                    <div className="flex items-start gap-2.5 flex-1 min-w-[200px]">
                        <Icon
                            icon={
                                disputeHint
                                    ? "material-symbols:report-outline"
                                    : urgent
                                      ? "material-symbols:bolt"
                                      : booking.status === "cancelled"
                                        ? "material-symbols:cancel-outline"
                                        : "material-symbols:info-outline"
                            }
                            width={18}
                            className="shrink-0 mt-0.5"
                            aria-hidden="true"
                        />
                        <p className="leading-snug">
                            {urgent && !disputeHint ? (
                                <span className="font-bold">
                                    Siguiente paso (tu turno):{" "}
                                </span>
                            ) : null}
                            {canRateAndClose
                                ? "El show terminó. Cuéntanos cómo te fue para cerrar la reserva."
                                : hintText}
                        </p>
                    </div>
                    {urgent ? (
                        <Button
                            size="sm"
                            color={disputeHint ? "danger" : "warning"}
                            variant="flat"
                            radius="full"
                            className="min-h-9 font-bold shrink-0"
                            onPress={() => {
                                if (nextAction.run) {
                                    nextAction.run();
                                    return;
                                }
                                document
                                    .getElementById(`booking-primary-actions-${booking.id}`)
                                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                        >
                            {nextAction.label}
                        </Button>
                    ) : null}
                </div>
            ) : null}

            {/* 3. Bloques de Cliente/Músico (con Llamar, WhatsApp, Chat y Reseñas) y Ubicación (con Maps, Copiar, Mapa/GPS y Editar) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Contraparte */}
                <div className="rounded-2xl border border-default-200/70 bg-default-50/70 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-default-500">
                            <Icon
                                icon={party.icon}
                                width={16}
                                aria-hidden="true"
                            />
                            <span>{party.label}</span>
                        </div>
                        {phoneInfo.displayPhone ? (
                            <span className="text-xs font-semibold text-default-600 tabular-nums">
                                {phoneInfo.displayPhone}
                            </span>
                        ) : null}
                    </div>

                    <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                            src={party.imageUrl ?? undefined}
                            name={party.name}
                            size="sm"
                            className="size-10 shrink-0"
                            showFallback
                            fallback={
                                <Icon
                                    icon={party.icon}
                                    width={18}
                                    className="text-default-500"
                                />
                            }
                        />
                        <div className="min-w-0">
                            <p className="font-bold text-foreground text-sm sm:text-base truncate">
                                {party.name}
                            </p>
                            <p className="text-xs text-default-500 truncate">
                                {party.subtitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {waUrl ? (
                            <Button
                                as="a"
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="sm"
                                color="success"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold"
                                startContent={
                                    <Icon
                                        icon="mdi:whatsapp"
                                        width={15}
                                    />
                                }
                            >
                                WhatsApp
                            </Button>
                        ) : null}
                        {phoneInfo.telHref ? (
                            <Button
                                as="a"
                                href={phoneInfo.telHref}
                                size="sm"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold bg-default-200/60 text-foreground hover:bg-default-200"
                                startContent={
                                    <Icon
                                        icon="material-symbols:call-outline"
                                        width={15}
                                    />
                                }
                            >
                                Llamar
                            </Button>
                        ) : null}
                        {booking.status !== "cancelled" ? (
                            <Button
                                size="sm"
                                variant="flat"
                                radius="full"
                                aria-label="Abrir chat de la reserva"
                                aria-describedby={closedChatReason ? `chat-cerrado-${booking.id}` : undefined}
                                isDisabled={closedChatReason !== null}
                                className="min-h-11 h-11 px-3 text-xs font-semibold bg-primary/12 text-primary-text hover:bg-primary/20"
                                startContent={
                                    <Icon
                                        icon="material-symbols:chat-outline"
                                        width={16}
                                    />
                                }
                                onPress={() => setActiveModal("chat")}
                            >
                                Chat{messages.length > 0 ? ` (${messages.length})` : ""}
                            </Button>
                        ) : null}
                        {party.canViewProfile ? (
                            <Tooltip content="Ver perfil">
                                <Button
                                    as={Link}
                                    href={party.profileHref}
                                    isIconOnly
                                    size="sm"
                                    variant="flat"
                                    radius="full"
                                    aria-label="Ver perfil"
                                    className="size-11 min-w-11 bg-default-200/60 text-default-700 hover:text-foreground hover:bg-default-200"
                                >
                                    <Icon
                                        icon="material-symbols:account-circle-outline"
                                        width={17}
                                    />
                                </Button>
                            </Tooltip>
                        ) : null}
                    </div>
                    {closedChatReason && booking.status !== "cancelled" ? (
                        <p id={`chat-cerrado-${booking.id}`} className="text-xs text-default-600">
                            {closedChatReason}
                        </p>
                    ) : null}
                </div>

                {/* Lugar del evento */}
                <div className="rounded-2xl border border-default-200/70 bg-default-50/70 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-default-500">
                            <Icon
                                icon="material-symbols:location-on-outline"
                                width={16}
                                aria-hidden="true"
                            />
                            <span>Lugar del evento</span>
                        </div>
                        <div className="flex items-center gap-2">
                            {canEditCommitment ? (
                                <button
                                    type="button"
                                    onClick={() => setIsEditCommitmentOpen(true)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-text hover:underline"
                                >
                                    <Icon icon="lucide:pencil" width={11} />
                                    Editar
                                </button>
                            ) : null}
                            {coords &&
                            booking.location_address?.trim() &&
                            booking.location_address.trim().toLowerCase() !==
                                "ubicación por confirmar" &&
                            (!cityLine ||
                                booking.location_address.trim().toLowerCase() !==
                                    cityLine.toLowerCase()) ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success-text">
                                    <Icon
                                        icon="material-symbols:my-location"
                                        width={13}
                                    />
                                    GPS
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning-text">
                                    <Icon
                                        icon="lucide:map-pin-off"
                                        width={12}
                                    />
                                    Sin punto en el mapa
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="min-w-0">
                        <p className="font-bold text-foreground text-sm sm:text-base break-words">
                            {addressLine}
                        </p>
                        {showCityLine ? (
                            <p className="text-xs font-medium text-default-600 mt-0.5">
                                {cityLine}
                            </p>
                        ) : null}
                        {nonCoordReference ? (
                            <p className="text-xs text-default-500 mt-1">
                                Ref.: {nonCoordReference}
                            </p>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {mapsUrl ? (
                            <Button
                                as="a"
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                size="sm"
                                color="primary"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold"
                                startContent={
                                    <Icon
                                        icon="material-symbols:map-outline"
                                        width={15}
                                    />
                                }
                            >
                                Abrir en Maps
                            </Button>
                        ) : null}
                        <Tooltip content="Copiar dirección">
                            <Button
                                isIconOnly
                                size="sm"
                                variant="flat"
                                radius="full"
                                aria-label="Copiar dirección"
                                className="size-11 min-w-11 bg-default-200/60 text-default-700 hover:text-foreground hover:bg-default-200"
                                onPress={() => {
                                    const textToCopy = showCityLine
                                        ? [addressLine, cityLine]
                                              .filter(Boolean)
                                              .join(", ")
                                        : addressLine;
                                    void navigator.clipboard.writeText(
                                        textToCopy,
                                    );
                                    addToast({
                                        title: "Ubicación copiada",
                                        color: "success",
                                    });
                                }}
                            >
                                <Icon
                                    icon="material-symbols:content-copy-outline"
                                    width={15}
                                />
                            </Button>
                        </Tooltip>
                        {booking.location_address ||
                        coords ||
                        showLiveGpsInMapModal ? (
                            <Button
                                size="sm"
                                variant="flat"
                                radius="full"
                                color={showLiveGpsInMapModal ? "success" : "default"}
                                aria-label={
                                    showLiveGpsInMapModal
                                        ? "Ver mapa y GPS en vivo"
                                        : "Ver mapa del evento"
                                }
                                className="min-h-11 h-11 px-3 text-xs font-semibold"
                                startContent={
                                    <Icon
                                        icon={
                                            showLiveGpsInMapModal
                                                ? "material-symbols:share-location"
                                                : "material-symbols:location-searching"
                                        }
                                        width={16}
                                    />
                                }
                                onPress={() => setActiveModal("map")}
                            >
                                {showLiveGpsInMapModal ? "GPS en vivo" : "Ver mapa"}
                            </Button>
                        ) : null}
                        {waitingOwnChange ? (
                            <Button
                                size="sm"
                                color="danger"
                                variant="flat"
                                radius="full"
                                isLoading={isWithdrawingChange}
                                onPress={() => void handleWithdrawChange()}
                                className="min-h-11 text-xs font-semibold"
                            >
                                Retirar cambio
                            </Button>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* 4. Detalles adicionales del evento */}
            {hasEventExtraDetails ? (
                <div className="rounded-2xl border border-default-200/70 bg-default-50/50 p-4 flex flex-col gap-2.5">
                    <p className="text-xs font-semibold text-default-500 flex items-center gap-1.5">
                        <Icon icon="material-symbols:notes" width={16} />
                        Detalles y requerimientos del evento
                    </p>
                    {booking.event_description?.trim() ? (
                        <p className="text-xs sm:text-sm text-default-700 italic bg-content1 rounded-xl px-3 py-2 border border-default-200/60">
                            “{booking.event_description.trim()}”
                        </p>
                    ) : null}
                    {displayQuoteNotes ? (
                        <p className="text-xs text-default-600">
                            <span className="font-semibold text-foreground">
                                Nota de pago / acuerdo:{" "}
                            </span>
                            {displayQuoteNotes}
                        </p>
                    ) : null}
                </div>
            ) : null}

            {/* 5. Resumen económico + Accesos rápidos a Contrato, Pagos, Equipo y Reclamos */}
            <div className="rounded-2xl border border-default-200/70 bg-default-50/70 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-default-500">
                        Resumen económico
                    </p>
                    <span className="text-[11px] font-semibold text-default-500">
                        {isDirectBooking
                            ? "Contrata directa · 0 % comisión Chivapp"
                            : "Pago protegido por Chivapp"}
                    </span>
                </div>

                {isDirectBooking ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <p className="text-[11px] text-default-500">
                                Tarifa acordada
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {totalService != null
                                    ? formatCurrency(totalService)
                                    : "Por definir"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                {directAdvanceInfo.advanceAmount != null
                                    ? "Monto abonado"
                                    : "Modalidad de pago"}
                            </p>
                            <p className="text-sm sm:text-base font-bold text-success-text tabular-nums mt-0.5">
                                {directAdvanceInfo.advanceAmount != null
                                    ? formatCurrency(
                                          directAdvanceInfo.advanceAmount,
                                      )
                                    : "Pago directo"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                {directAdvanceInfo.advanceAmount != null
                                    ? "Pendiente al evento"
                                    : "Comisión Chivapp"}
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {directAdvanceInfo.advanceAmount != null &&
                                directAdvanceInfo.remainingBalance != null
                                    ? formatCurrency(
                                          directAdvanceInfo.remainingBalance,
                                      )
                                    : formatCurrency(0)}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <p className="text-[11px] text-default-500">
                                {role === "musician"
                                    ? "Tu tarifa neta"
                                    : "Precio servicio"}
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {totalService != null
                                    ? formatCurrency(totalService)
                                    : "Por cotizar"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                Servicio y pasarela
                            </p>
                            <p className="text-sm sm:text-base font-bold text-primary-text tabular-nums mt-0.5">
                                {totalService != null ? formatCurrency(fee) : "—"}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-default-500">
                                Total del cliente
                            </p>
                            <p className="text-sm sm:text-base font-bold text-foreground tabular-nums mt-0.5">
                                {contractorTotal != null
                                    ? formatCurrency(contractorTotal)
                                    : "—"}
                            </p>
                        </div>
                    </div>
                )}

                {(!isMemberView &&
                    role === "musician" &&
                    booking.status === "contract_pending") ||
                canShareBookingToContractor ||
                canSwitchPaymentMode ||
                canReportNoShow ||
                booking.complaint_status ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-default-200/60">
                        {canShareBookingToContractor ? (
                            <>
                                <Button
                                    size="sm"
                                    color="secondary"
                                    variant="flat"
                                    radius="full"
                                    isLoading={isCreatingContractorAccessLink}
                                    className="min-h-11 text-xs font-semibold"
                                    onPress={() =>
                                        void handleShareBookingToContractor()
                                    }
                                    startContent={
                                        !isCreatingContractorAccessLink ? (
                                            <Icon
                                                icon="material-symbols:share-outline"
                                                width={15}
                                            />
                                        ) : null
                                    }
                                >
                                    {contractorAccessLink
                                        ? "Copiar enlace al cliente"
                                        : "Compartir reserva al cliente"}
                                </Button>
                                {contractorAccessLink && phoneInfo.waDigits ? (
                                    <Button
                                        as="a"
                                        href={`https://wa.me/${phoneInfo.waDigits}?text=${encodeURIComponent(
                                            `¡Hola! Te comparto el acceso directo a tu reserva de ${booking.event_type} en Chivapp para que puedas revisarla y completarla: ${contractorAccessLink}`,
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="sm"
                                        color="success"
                                        variant="flat"
                                        radius="full"
                                        className="min-h-11 text-xs font-semibold"
                                        startContent={
                                            <Icon
                                                icon="mdi:whatsapp"
                                                width={15}
                                            />
                                        }
                                    >
                                        Enviar por WhatsApp
                                    </Button>
                                ) : null}
                            </>
                        ) : null}
                        {!isMemberView &&
                        role === "musician" &&
                        booking.status === "contract_pending" ? (
                            <Button
                                size="sm"
                                color="primary"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold"
                                onPress={handleCopyContractorPaymentLink}
                                startContent={
                                    <Icon icon="lucide:link" width={14} />
                                }
                            >
                                Copiar enlace de pago
                            </Button>
                        ) : null}
                        {canSwitchPaymentMode ? (
                            <Button
                                size="sm"
                                color={isDirectBooking ? "default" : "success"}
                                variant="flat"
                                radius="full"
                                isLoading={isSwitchingPaymentMode}
                                className="min-h-11 text-xs font-semibold"
                                onPress={() => void handleSwitchPaymentMode()}
                                startContent={
                                    !isSwitchingPaymentMode ? (
                                        <Icon
                                            icon={
                                                isDirectBooking
                                                    ? "material-symbols:credit-card-outline"
                                                    : "material-symbols:check-circle-outline"
                                            }
                                            width={15}
                                        />
                                    ) : null
                                }
                            >
                                {isDirectBooking
                                    ? "Volver a cobrar por plataforma"
                                    : "Omitir pago (ya pagó por otra vía · 0%)"}
                            </Button>
                        ) : null}
                        {canReportNoShow ? (
                            <Button
                                size="sm"
                                color="danger"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold"
                                onPress={() => setIsNoShowModalOpen(true)}
                                startContent={
                                    <Icon
                                        icon="material-symbols:person-off-outline"
                                        width={15}
                                    />
                                }
                            >
                                Reportar inasistencia del músico
                            </Button>
                        ) : null}
                        {booking.complaint_status ? (
                            <Button
                                size="sm"
                                color="danger"
                                variant="flat"
                                radius="full"
                                className="min-h-11 text-xs font-semibold"
                                onPress={() => setActiveModal("complaint")}
                                startContent={
                                    <Icon
                                        icon="material-symbols:report-outline"
                                        width={15}
                                    />
                                }
                            >
                                {complaintOpen && role === "musician"
                                    ? "Responder reclamo"
                                    : "Ver reclamo"}
                            </Button>
                        ) : null}
                    </div>
                ) : null}
            </div>

            {/* 5.5. Enlace rápido para que el cliente de contrata directa complete GPS, datos y firma */}
            {canGenerateDirectClientLink ? (
                <div className="rounded-2xl border border-secondary/30 bg-secondary/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                            <Icon
                                icon="material-symbols:add-location-alt-outline"
                                width={16}
                                className="text-secondary"
                            />
                            ¿Falta la dirección exacta o confirmar el acuerdo con el cliente?
                        </p>
                        <p className="text-[11px] text-default-600 mt-0.5">
                            Comparte un enlace sin pasarela de pago para que tu cliente marque el mapa GPS y confirme el acuerdo digital sobre esta misma reserva.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                        {generatedClientLink ? (
                            <>
                                <Button
                                    size="sm"
                                    color="secondary"
                                    variant="flat"
                                    radius="full"
                                    className="min-h-11 text-xs font-semibold"
                                    startContent={
                                        <Icon
                                            icon="material-symbols:content-copy-outline"
                                            width={14}
                                        />
                                    }
                                    onPress={() => {
                                        void navigator.clipboard.writeText(
                                            generatedClientLink,
                                        );
                                        addToast({
                                            title: "Enlace copiado",
                                            color: "success",
                                        });
                                    }}
                                >
                                    Copiar enlace
                                </Button>
                                {phoneInfo.waDigits ? (
                                    <Button
                                        as="a"
                                        href={`https://wa.me/${phoneInfo.waDigits}?text=${encodeURIComponent(
                                            `¡Hola! Aquí tienes el enlace oficial de nuestra presentación (${booking.event_type}) para que marques la ubicación exacta en el mapa GPS, completes tus datos y firmes nuestro contrato digital: ${generatedClientLink}`,
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="sm"
                                        color="success"
                                        variant="flat"
                                        radius="full"
                                        className="min-h-11 text-xs font-semibold"
                                        startContent={
                                            <Icon
                                                icon="mdi:whatsapp"
                                                width={15}
                                            />
                                        }
                                    >
                                        Enviar enlace por WhatsApp
                                    </Button>
                                ) : null}
                            </>
                        ) : (
                            <Button
                                size="sm"
                                color="secondary"
                                variant="solid"
                                radius="full"
                                isLoading={isCreatingClientLink}
                                onPress={() =>
                                    void handleGenerateDirectClientLink()
                                }
                                className="min-h-11 text-xs font-semibold"
                                startContent={
                                    !isCreatingClientLink ? (
                                        <Icon
                                            icon="material-symbols:link"
                                            width={15}
                                        />
                                    ) : undefined
                                }
                            >
                                Generar enlace de datos y firma
                            </Button>
                        )}
                    </div>
                </div>
            ) : null}

            {/* 6. Barra inferior unificada: Herramientas del expediente + Menú «···» + Acción destacada */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-default-200/70">
                <div className="flex flex-wrap items-center gap-1.5">
                    {!isMemberView ? (
                        <Button
                            variant="flat"
                            radius="full"
                            size="sm"
                            onPress={() => setActiveModal("contract")}
                            className="font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                            startContent={
                                <Icon
                                    icon="material-symbols:description-outline"
                                    width={16}
                                />
                            }
                        >
                            Contrato y pagos
                        </Button>
                    ) : null}
                    {!isMemberView && role === "musician" ? (
                        <Button
                            variant="flat"
                            radius="full"
                            size="sm"
                            onPress={() => setActiveModal("team")}
                            className="font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                            startContent={
                                <Icon
                                    icon="material-symbols:groups-outline"
                                    width={16}
                                />
                            }
                        >
                            Equipo
                        </Button>
                    ) : null}
                    {showReviewsSection ? (
                        <Button
                            variant="flat"
                            radius="full"
                            size="sm"
                            onPress={() => setActiveModal("reviews")}
                            className="font-semibold bg-default-100 hover:bg-default-200/80 text-foreground"
                            startContent={
                                <Icon
                                    icon="material-symbols:kid-star-outline"
                                    width={16}
                                    className="text-warning"
                                />
                            }
                        >
                            Reseñas
                        </Button>
                    ) : null}

                    {(() => {
                        const moreItems: Array<{
                            key: string;
                            label: string;
                            icon: string;
                            danger?: boolean;
                            onPress: () => void;
                        }> = [];
                        if (canSyncCalendar) {
                            moreItems.push({
                                key: "calendar",
                                label: booking.calendar_event_id
                                    ? "Google Calendar (sincronizado)"
                                    : "Sincronizar con Google Calendar",
                                icon: "lucide:calendar-sync",
                                onPress: () => setIsCalendarSyncOpen(true),
                            });
                        }
                        if (confirmed) {
                            moreItems.push({
                                key: "share_guests",
                                label: "Enlace para invitados",
                                icon: "material-symbols:share-outline",
                                onPress: () => setActiveModal("share_guests"),
                            });
                        }
                        if (canEditCommitment) {
                            moreItems.push({
                                key: "edit",
                                label: "Editar lugar y detalles",
                                icon: "lucide:pencil",
                                onPress: () => setIsEditCommitmentOpen(true),
                            });
                        }
                        if (canPickSongs) {
                            moreItems.push({
                                key: "repertoire",
                                label: "Elegir canciones",
                                icon: "material-symbols:music-note",
                                onPress: () => setActiveModal("repertoire"),
                            });
                        }
                        if (canShareAchievement) {
                            moreItems.push({
                                key: "share_achievement",
                                label: "Compartir logro en redes",
                                icon: "material-symbols:ios-share",
                                onPress: () => setIsShareAchievementOpen(true),
                            });
                        }
                        if (canCancel) {
                            moreItems.push({
                                key: "cancel",
                                label: "Cancelar reserva",
                                icon: "material-symbols:cancel-outline",
                                danger: true,
                                onPress: onCancel,
                            });
                        }
                        if (moreItems.length === 0) return null;
                        return (
                            <Dropdown placement="top-start" shouldCloseOnScroll={false}>
                                <DropdownTrigger>
                                    <Button
                                        isIconOnly
                                        variant="flat"
                                        radius="full"
                                        size="sm"
                                        aria-label="Más opciones de la reserva"
                                        className="size-11 min-w-11 bg-default-100 hover:bg-default-200/80 text-default-700"
                                    >
                                        <Icon
                                            icon="material-symbols:more-horiz"
                                            width={18}
                                        />
                                    </Button>
                                </DropdownTrigger>
                                <DropdownMenu
                                    aria-label="Acciones adicionales de la reserva"
                                    items={moreItems}
                                >
                                    {(menuItem) => (
                                        <DropdownItem
                                            key={menuItem.key}
                                            color={
                                                menuItem.danger
                                                    ? "danger"
                                                    : "default"
                                            }
                                            className={
                                                menuItem.danger
                                                    ? "text-danger"
                                                    : undefined
                                            }
                                            startContent={
                                                <Icon
                                                    icon={menuItem.icon}
                                                    width={16}
                                                />
                                            }
                                            onPress={menuItem.onPress}
                                        >
                                            {menuItem.label}
                                        </DropdownItem>
                                    )}
                                </DropdownMenu>
                            </Dropdown>
                        );
                    })()}
                </div>

                <div
                    id={`booking-primary-actions-${booking.id}`}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                    {memberPending ? (
                        <Button
                            color="warning"
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setActiveModal("member_invite")}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:bolt"
                                    width={18}
                                />
                            }
                        >
                            Responder convocatoria
                        </Button>
                    ) : null}

                    {complaintOpen && !isMemberView && role === "musician" ? (
                        <Button
                            color="danger"
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setActiveModal("complaint")}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:report-outline"
                                    width={18}
                                />
                            }
                        >
                            Responder reclamo
                        </Button>
                    ) : null}

                    {hasPendingChanges ? (
                        <Button
                            color="warning"
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setIsPendingChangesOpen(true)}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:edit-calendar"
                                    width={18}
                                />
                            }
                        >
                            Revisar cambio propuesto
                        </Button>
                    ) : null}

                    {canMusicianQuote ? (
                        <Button
                            color={
                                booking.status === "requested"
                                    ? "warning"
                                    : "primary"
                            }
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setActiveModal("quote")}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon={
                                        booking.status === "requested"
                                            ? "material-symbols:bolt"
                                            : "lucide:pencil"
                                    }
                                    width={17}
                                />
                            }
                        >
                            {booking.status === "accepted"
                                ? "Editar cotización"
                                : "Cotizar ahora"}
                        </Button>
                    ) : null}

                    {canContractorPreConfirmAction ? (
                        <Button
                            color="primary"
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setActiveModal("contractor_act")}
                            isDisabled={isPaymentInReview}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:bolt"
                                    width={18}
                                />
                            }
                        >
                            {contractorActionLabel}
                        </Button>
                    ) : null}

                    {canQuickStartShow ? (
                        <Button
                            color="primary"
                            variant="solid"
                            radius="full"
                            size="md"
                            isLoading={isStartingShow}
                            onPress={() => void handleQuickStartShow()}
                            className="font-bold shadow-soft"
                            startContent={
                                !isStartingShow ? (
                                    <Icon
                                        icon="material-symbols:play-arrow-rounded"
                                        width={18}
                                    />
                                ) : undefined
                            }
                        >
                            Iniciar presentación
                        </Button>
                    ) : null}

                    {canRateAndClose ? (
                        <Button
                            color="primary"
                            variant="solid"
                            radius="full"
                            size="md"
                            onPress={() => setIsFinalReviewOpen(true)}
                            className="font-bold shadow-soft"
                            startContent={
                                <Icon
                                    icon="material-symbols:star-outline-rounded"
                                    width={18}
                                />
                            }
                        >
                            Calificar y cerrar
                        </Button>
                    ) : null}

                    {!memberPending &&
                    !(complaintOpen && !isMemberView) &&
                    !hasPendingChanges &&
                    !canMusicianQuote &&
                    !canContractorPreConfirmAction &&
                    !canQuickStartShow &&
                    !canRateAndClose &&
                    !showCloseCard &&
                    canShareAchievement ? (
                        <Button
                            color="primary"
                            variant="flat"
                            radius="full"
                            size="sm"
                            onPress={() => setIsShareAchievementOpen(true)}
                            className="font-bold"
                            startContent={
                                <Icon
                                    icon="material-symbols:ios-share"
                                    width={16}
                                />
                            }
                        >
                            Compartir logro
                        </Button>
                    ) : null}
                </div>
            </div>

            {canClaim ? (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-default-200 bg-content1 px-4 py-2.5">
                    <p className="text-sm text-default-700">
                        {claimDeadline
                            ? `¿Algo salió mal? Puedes reclamar hasta el ${formatDeadline(claimDeadline)}`
                            : "¿Algo salió mal? Todavía puedes reclamar."}
                    </p>
                    <Button
                        variant="light"
                        color="danger"
                        radius="full"
                        className="min-h-11 font-semibold"
                        onPress={() => {
                            setStartWithClaim(true);
                            setIsFinalReviewOpen(true);
                        }}
                    >
                        Tuve un problema
                    </Button>
                </div>
            ) : claimExpired && claimDeadline ? (
                <p className="rounded-2xl border border-default-200 bg-content1 px-4 py-3 text-sm text-default-600">
                    El plazo para reclamar terminó el {formatDeadline(claimDeadline)} Si necesitas ayuda, escríbenos a{" "}
                    <a
                        href={`mailto:${SUPPORT_EMAIL}`}
                        className="font-semibold text-primary-text underline underline-offset-2"
                    >
                        {SUPPORT_EMAIL}
                    </a>
                    .
                </p>
            ) : null}

            {/* Modales contextuales integrados (sin redirección de página) */}
            <BookingEditCommitmentModal
                booking={booking}
                role={role}
                isOpen={isEditCommitmentOpen}
                onOpenChange={setIsEditCommitmentOpen}
                onUpdated={(updated) => onBookingUpdated?.(updated)}
            />

            <BookingPendingChangesModal
                booking={booking}
                isOpen={isPendingChangesOpen}
                onOpenChange={setIsPendingChangesOpen}
                onUpdated={(updated) => onBookingUpdated?.(updated)}
            />

            <BookingCalendarSyncModal
                booking={booking}
                role={role}
                isMemberView={isMemberView}
                isOpen={isCalendarSyncOpen}
                onOpenChange={setIsCalendarSyncOpen}
                onUpdated={(updated) => onBookingUpdated?.(updated)}
            />

            <BookingAchievementShareModal
                isOpen={isShareAchievementOpen}
                onOpenChange={setIsShareAchievementOpen}
                role={role}
                musicianName={
                    booking.musician_name?.trim() || "Agrupación Musical"
                }
                musicianId={booking.musician_id}
                musicianImageUrl={booking.musician_image_url}
                bookingStatus={booking.status}
                eventType={formatEventTitle(booking.event_type)}
                eventDate={booking.event_date}
                startTime={booking.start_time}
                city={booking.location_city || booking.location_address}
            />

            {role === "contractor" ? (
                <BookingFinalReviewModal
                    bookingId={booking.id}
                    claimDeadline={claimDeadline}
                    canClaim={booking.can_claim !== false}
                    isDirect={isDirectBooking}
                    startWithClaim={startWithClaim}
                    isOpen={isFinalReviewOpen}
                    onOpenChange={(open) => {
                        setIsFinalReviewOpen(open);
                        if (!open) setStartWithClaim(false);
                    }}
                    onSubmitted={async () => {
                        setHasContractorReview(true);
                        await refreshBookingFromServer();
                    }}
                />
            ) : null}

            {/* Modal unificado para las secciones del expediente (Contrato, Equipo, Chat, Reseñas, Mapa, Cotización, Firma, Queja, Invitados) */}
            <Modal
                isOpen={activeModal !== null}
                onOpenChange={(open) => {
                    if (!open) setActiveModal(null);
                }}
                size={
                    activeModal === "contract" ||
                    activeModal === "team" ||
                    activeModal === "contractor_act"
                        ? "3xl"
                        : "2xl"
                }
                scrollBehavior="inside"
                placement="center"
                closeButton={
                    <ModalCloseButton aria-label="Cerrar ventana" />
                }
                classNames={{
                    base: "rounded-3xl border border-default-200/80 bg-content1 shadow-2xl max-h-[90dvh]",
                    header: "border-b border-default-200/60 px-6 pt-5 pb-3",
                    body: "px-6 py-5 overflow-y-auto",
                    footer: "border-t border-default-200/60 px-6 py-3",
                }}
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-0.5">
                                <span className="text-lg font-bold text-foreground">
                                    {activeModal === "contract"
                                        ? "Contrato digital y registro de pagos"
                                        : activeModal === "team"
                                          ? "Integrantes y reparto del evento"
                                          : activeModal === "chat"
                                            ? "Conversación de la reserva"
                                            : activeModal === "reviews"
                                              ? "Reseñas y calificación del evento"
                                              : activeModal === "map"
                                                ? "Mapa y ubicación del evento"
                                                : activeModal === "quote"
                                                  ? booking.status === "accepted"
                                                      ? "Editar cotización"
                                                      : "Enviar cotización"
                                                  : activeModal ===
                                                      "contractor_act"
                                                    ? isDirectBooking
                                                        ? "Revisión y confirmación de acuerdo"
                                                        : "Aceptar y pagar"
                                                    : activeModal === "repertoire"
                                                      ? "Elegir canciones"
                                                    : activeModal === "complaint"
                                                      ? "Reclamo y resolución"
                                                      : activeModal ===
                                                          "share_guests"
                                                        ? "Compartir con invitados"
                                                        : "Convocatoria de integrante"}
                                </span>
                                <span className="text-xs font-normal text-default-500">
                                    {formatEventTitle(booking.event_type)} ·{" "}
                                    {whenLabel}
                                </span>
                            </ModalHeader>

                            <ModalBody>
                                {activeModal === "contract" ? (
                                    <div className="flex flex-col gap-5">
                                        <CancellationRefundNotice
                                            booking={booking}
                                        />
                                        <BookingDocumentsCard
                                            booking={booking}
                                        />
                                    </div>
                                ) : null}

                                {activeModal === "team" ? (
                                    <div className="flex flex-col gap-6">
                                        {booking.status !== "completed" &&
                                        booking.status !== "cancelled" ? (
                                            <BookingEnsemblePanel
                                                booking={booking}
                                            />
                                        ) : null}
                                        <BookingMemberPayoutPanel
                                            booking={booking}
                                        />
                                    </div>
                                ) : null}

                                {activeModal === "chat" ? (
                                    <div className="flex flex-col gap-4">
                                        <div className="max-h-80 overflow-y-auto rounded-2xl border border-default-200 bg-default-50 p-4 flex flex-col gap-3">
                                            {messagesError ? (
                                                <div
                                                    role="alert"
                                                    className="flex flex-col items-center gap-2 py-4 text-center"
                                                >
                                                    <p className="text-sm text-danger-text">
                                                        {messagesError}
                                                    </p>
                                                    <Button
                                                        size="sm"
                                                        color="danger"
                                                        variant="flat"
                                                        onPress={loadMessages}
                                                    >
                                                        Reintentar
                                                    </Button>
                                                </div>
                                            ) : messages.length === 0 ? (
                                                <p className="text-sm text-default-500 text-center py-6">
                                                    Aún no hay mensajes en esta
                                                    reserva. Escribe aquí para
                                                    coordinar detalles.
                                                </p>
                                            ) : (
                                                messages.map((message) => {
                                                    const mine =
                                                        message.sender_user_id ===
                                                        user?.id;
                                                    return (
                                                        <div
                                                            key={message.id}
                                                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                                                                mine
                                                                    ? "ml-auto bg-primary text-primary-foreground"
                                                                    : "bg-content1 border border-default-200"
                                                            }`}
                                                        >
                                                            <p className="text-xs opacity-80 mb-1">
                                                                {message.sender_name ??
                                                                    "Usuario"}{" "}
                                                                •{" "}
                                                                {formatDateTime(
                                                                    message.created_at,
                                                                )}
                                                            </p>
                                                            <p>{message.body}</p>
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>

                                        {canChat ? (
                                            <form
                                                onSubmit={handleSendMessage}
                                                className="flex gap-2"
                                            >
                                                <Input
                                                    aria-label="Escribe un mensaje"
                                                    value={messageBody}
                                                    onValueChange={
                                                        setMessageBody
                                                    }
                                                    placeholder="Escribe un mensaje…"
                                                    variant="bordered"
                                                    radius="full"
                                                />
                                                <Button
                                                    type="submit"
                                                    color="primary"
                                                    radius="full"
                                                    className="font-bold px-5"
                                                    isLoading={isSendingMessage}
                                                >
                                                    Enviar
                                                </Button>
                                            </form>
                                        ) : (
                                            <p className="text-xs text-default-500 text-center">
                                                Esta reserva ya finalizó; el
                                                historial de mensajes está en
                                                modo lectura.
                                            </p>
                                        )}
                                    </div>
                                ) : null}

                                {activeModal === "reviews" ? (
                                    <div className="flex flex-col gap-5">
                                        {!isMemberView ? (
                                            <BookingReviewStatusCountdown
                                                booking={booking}
                                                role={role}
                                                hasContractorReview={
                                                    hasContractorReview
                                                }
                                                hasMusicianRecommendation={
                                                    hasMusicianRecommendation
                                                }
                                                isLoadingMusicianRecommendation={
                                                    isLoadingMusicianRec
                                                }
                                                onOpenContractorFinalReview={() => {
                                                    setActiveModal(null);
                                                    setIsFinalReviewOpen(true);
                                                }}
                                            />
                                        ) : null}
                                        <BookingReviewsTimeline
                                            booking={booking}
                                            role={role}
                                            canAdd={canAddReview}
                                            onReviewsChanged={(_, hasFinal) =>
                                                setHasContractorReview(hasFinal)
                                            }
                                        />
                                        {!isMemberView && role === "musician" ? (
                                            <RecommendContractorCard
                                                booking={booking}
                                                onRecommendationStatusChange={
                                                    setHasMusicianRecommendation
                                                }
                                            />
                                        ) : null}
                                    </div>
                                ) : null}

                                {activeModal === "map" ? (
                                    <div className="flex flex-col gap-5">
                                        {booking.location_address || coords ? (
                                            <LocationMapPreview
                                                address={
                                                    booking.location_address
                                                }
                                                city={booking.location_city}
                                                reference={
                                                    booking.location_reference
                                                }
                                            />
                                        ) : null}
                                        {showLiveGpsInMapModal ? (
                                            <BookingLiveLocationCard
                                                bookingId={booking.id}
                                                role={role}
                                            />
                                        ) : null}
                                    </div>
                                ) : null}

                                {activeModal === "quote" ? (
                                    <BookingQuoteForm
                                        booking={booking}
                                        onUpdated={(updated) => {
                                            onBookingUpdated?.(updated);
                                            setActiveModal(null);
                                        }}
                                    />
                                ) : null}

                                {activeModal === "contractor_act" ? (
                                    <BookingContractorActions
                                        booking={booking}
                                        onUpdated={(updated) => {
                                            onBookingUpdated?.(updated);
                                            // Aceptar y pagar sigue en la misma ventana; el resto la cierra.
                                            if (updated.status === "requested" || updated.status === "cancelled") {
                                                setActiveModal(null);
                                            }
                                        }}
                                        onDone={() => setActiveModal(null)}
                                        onEdit={() => {
                                            setActiveModal(null);
                                            setIsEditCommitmentOpen(true);
                                        }}
                                    />
                                ) : null}

                                {activeModal === "repertoire" ? (
                                    <BookingRepertoirePicker
                                        booking={booking}
                                        canEdit
                                        onUpdated={(updated) => onBookingUpdated?.(updated)}
                                    />
                                ) : null}

                                {activeModal === "complaint" ? (
                                    <BookingComplaintPanel
                                        isDirect={isDirectBooking}
                                        bookingId={booking.id}
                                        role={role}
                                        onUpdated={() => {
                                            void refreshBookingFromServer();
                                        }}
                                    />
                                ) : null}

                                {activeModal === "share_guests" ? (
                                    <BookingShareCard booking={booking} />
                                ) : null}

                                {activeModal === "member_invite" ? (
                                    <BookingMemberInviteCard
                                        booking={booking}
                                        onUpdated={(updated) => {
                                            onBookingUpdated?.(updated);
                                            setActiveModal(null);
                                        }}
                                    />
                                ) : null}
                            </ModalBody>

                            <ModalFooter>
                                <Button
                                    variant="flat"
                                    radius="full"
                                    onPress={onClose}
                                >
                                    Cerrar
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>

            {canReschedule ? (
                <BookingRescheduleModal
                    booking={booking}
                    role={role}
                    isOpen={isRescheduleOpen}
                    onOpenChange={setIsRescheduleOpen}
                    onUpdated={(updated) => onBookingUpdated?.(updated)}
                />
            ) : null}

            <Modal
                closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isNoShowModalOpen}
                onOpenChange={setIsNoShowModalOpen}
                placement="center"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex items-center gap-2 text-danger">
                                <Icon
                                    icon="material-symbols:person-off-outline"
                                    width={22}
                                />
                                <span>Reportar inasistencia del músico</span>
                            </ModalHeader>
                            <ModalBody>
                                <p className="text-sm text-default-600 leading-relaxed">
                                    Usa esta opción únicamente si el músico o agrupación no se presentó al evento acordado. Tu dinero quedará retenido mientras el equipo de Chivapp revisa el caso y define la devolución de la tarifa.
                                </p>
                            </ModalBody>
                            <ModalFooter>
                                <Button
                                    variant="flat"
                                    radius="full"
                                    onPress={onClose}
                                    isDisabled={isReportingNoShow}
                                >
                                    Volver
                                </Button>
                                <Button
                                    color="danger"
                                    radius="full"
                                    isLoading={isReportingNoShow}
                                    onPress={() => void handleConfirmReportNoShow()}
                                >
                                    Confirmar inasistencia
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}

export type BookingAgendaListItemProps = {
    booking: BookingOut;
    role: Role;
    urgent: boolean;
    isSelected: boolean;
    onSelect: () => void;
    memberBadge?: boolean;
};

function getCompactStatusBadge(
    booking: BookingOut,
    role: Role,
    urgent: boolean,
): { label: string; className: string } {
    if (booking.complaint_status === "open") {
        return {
            label: "Reclamo abierto",
            className: "bg-danger/15 text-danger-text border-danger/30",
        };
    }
    if (urgent) {
        return {
            label:
                booking.status === "requested"
                    ? role === "musician"
                        ? "Por cotizar"
                        : "Por confirmar"
                    : "Por atender",
            className: "bg-warning/20 text-warning-text border-warning/35",
        };
    }
    switch (booking.status) {
        case "payment_retained":
            return {
                label: "Confirmada",
                className: "bg-success/15 text-success-text border-success/30",
            };
        case "in_progress":
            return {
                label: "Show en curso",
                className: "bg-primary/15 text-primary-text border-primary/30",
            };
        case "payment_released":
        case "completed":
            return {
                label: "Finalizada",
                className: "bg-success/20 text-success-text border-success/35",
            };
        case "cancelled":
            return {
                label: "Cancelada",
                className: "bg-danger/10 text-danger-text border-danger/25",
            };
        case "accepted":
            return {
                label: "Cotizada",
                className: "bg-primary/15 text-primary-text border-primary/25",
            };
        case "contract_pending":
        case "contract_signed":
            return {
                label: "Por confirmar",
                className: "bg-secondary/15 text-secondary border-secondary/25",
            };
        default:
            return {
                label: isMissedRequest(booking) ? "Sin cotización" : getBookingStatusLabel(booking.status, role),
                className: "bg-default-100 text-default-700 border-default-200",
            };
    }
}

export function BookingAgendaListItem({
    booking,
    role,
    urgent,
    isSelected,
    onSelect,
    memberBadge = false,
}: BookingAgendaListItemProps) {
    const startTime = formatBookingTime(booking.start_time);
    const durationLabel =
        computeBookingDurationHours(booking.start_time, booking.end_time) ??
        (booking.end_time ? formatBookingTime(booking.end_time) : "Show");
    const rawAddr = booking.location_address?.trim() || "";
    const rawCity = booking.location_city?.trim() || "";
    const placeLabel =
        rawAddr && rawCity
            ? rawAddr.toLowerCase().includes(rawCity.toLowerCase())
                ? rawAddr
                : `${rawAddr}, ${rawCity}`
            : rawAddr || rawCity || "Ubicación por definir";
    const phoneInfo = resolveCounterpartyPhone(booking, role);
    const rawCounterpartyName =
        role === "contractor"
            ? booking.musician_name?.trim() || "Músico"
            : booking.contractor_name?.trim() || "Cliente";
    const counterpartyName =
        role === "musician" &&
        isPhonePlaceholderCustomerName(rawCounterpartyName) &&
        phoneInfo.displayPhone
            ? `Cliente · ${phoneInfo.displayPhone}`
            : rawCounterpartyName;
    const priceLabel =
        booking.price_agreed != null
            ? formatCurrency(Number(booking.price_agreed))
            : "Sin cotizar";
    const statusBadge = getCompactStatusBadge(booking, role, urgent);
    const isDirect = isDirectExternalBooking(booking);

    const timeBoxClass =
        booking.status === "cancelled"
            ? "bg-default-100 text-default-500"
            : urgent
              ? "bg-warning/20 text-warning-text"
              : booking.status === "completed" ||
                  booking.status === "payment_released"
                ? "bg-success/15 text-success-text"
                : "bg-primary/15 text-primary-text";

    return (
        <button
            type="button"
            aria-pressed={isSelected}
            onClick={onSelect}
            className={`w-full text-left rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isSelected
                    ? "border-2 border-primary bg-primary/[0.04] shadow-soft"
                    : "border-default-200/80 bg-content1 hover:border-default-300 hover:bg-default-50/50"
            }`}
        >
            {/* Bloque izquierdo: Hora + Duración */}
            <div
                className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-2 min-w-[4.25rem] shrink-0 ${timeBoxClass}`}
            >
                <span className="text-sm font-extrabold tabular-nums leading-tight">
                    {startTime}
                </span>
                <span className="text-[11px] font-semibold mt-0.5 tabular-nums">
                    {durationLabel}
                </span>
            </div>

            {/* Bloque central: Evento, Ubicación y Cliente/Músico */}
            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-sm sm:text-base text-foreground truncate">
                        {formatEventTitle(booking.event_type)}
                    </span>
                    {isDirect ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary/15 text-secondary shrink-0">
                            Directa
                        </span>
                    ) : null}
                    {memberBadge ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary/15 text-secondary shrink-0">
                            Integrante
                        </span>
                    ) : null}
                </div>
                <p
                    className="text-xs text-default-600 truncate flex items-center gap-1"
                    title={placeLabel}
                >
                    <Icon
                        icon="material-symbols:location-on-outline"
                        width={13}
                        className="shrink-0 text-default-400"
                        aria-hidden="true"
                    />
                    <span className="truncate">{placeLabel}</span>
                </p>
                <p className="text-[11px] text-default-500 truncate flex items-center gap-1">
                    <Icon
                        icon={
                            role === "contractor"
                                ? "material-symbols:music-note"
                                : "material-symbols:person-outline"
                        }
                        width={13}
                        className="shrink-0 text-default-400"
                        aria-hidden="true"
                    />
                    <span className="truncate">{counterpartyName}</span>
                </p>
            </div>

            {/* Bloque derecho: Estado + Monto */}
            <div className="flex flex-col items-end justify-between gap-1.5 shrink-0 text-right">
                <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusBadge.className}`}
                >
                    {statusBadge.label}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-foreground tabular-nums">
                    {priceLabel}
                </span>
            </div>
        </button>
    );
}

export type BookingDateGroup = {
    eventDate: string;
    headerLabel: string;
    isToday: boolean;
    items: BookingOut[];
};

export function groupBookingsByEventDate(
    bookings: BookingOut[],
): BookingDateGroup[] {
    const todayIso = new Date().toLocaleDateString("sv-SE", {
        timeZone: "America/Lima",
    });
    const map = new Map<string, BookingOut[]>();
    for (const booking of bookings) {
        const key = booking.event_date || "Sin fecha";
        const existing = map.get(key);
        if (existing) {
            existing.push(booking);
        } else {
            map.set(key, [booking]);
        }
    }

    const groups: BookingDateGroup[] = [];
    for (const [eventDate, items] of map.entries()) {
        const isToday = eventDate === todayIso;
        let formatted = eventDate;
        if (/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
            const d = new Date(`${eventDate}T12:00:00-05:00`);
            const raw = d.toLocaleDateString("es-PE", {
                timeZone: "America/Lima",
                weekday: "long",
                day: "numeric",
                month: "short",
            });
            formatted = raw.charAt(0).toUpperCase() + raw.slice(1);
        }
        groups.push({
            eventDate,
            headerLabel: isToday ? `Hoy · ${formatted}` : formatted,
            isToday,
            items,
        });
    }
    return groups;
}

export function BookingMobileSheet({
    isOpen,
    onOpenChange,
    ...props
}: BookingDetailPreviewProps & {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onOpenChange(false);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen, onOpenChange]);

    if (!isOpen || typeof document === "undefined") return null;

    // En el body para cubrir las barras de navegación: si no, tapan «Volver a reservas» y las últimas acciones.
    return createPortal(
        <div
            role="region"
            aria-label="Detalle de reserva"
            className="fixed inset-0 z-50 flex flex-col bg-background text-foreground lg:hidden"
        >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-default-200/80 bg-background/95 backdrop-blur-md px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))]">
                <Button
                    size="sm"
                    variant="light"
                    radius="full"
                    className="min-h-11 font-semibold text-foreground"
                    startContent={<Icon icon="material-symbols:arrow-back" width={18} />}
                    onPress={() => onOpenChange(false)}
                >
                    Volver a reservas
                </Button>
                <span className="text-xs font-semibold text-default-500 pr-2">
                    Detalle de reserva
                </span>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] pt-3">
                <BookingDetailPreviewContent {...props} />
            </div>
        </div>,
        document.body,
    );
}
