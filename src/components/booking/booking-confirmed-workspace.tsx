"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
    Button,
    Chip,
    Input,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import BookingDocumentsCard from "@/components/booking/booking-documents-card";
import CollapsiblePhaseSection from "@/components/booking/collapsible-phase-section";
import BookingEnsemblePanel from "@/components/booking/booking-ensemble-panel";
import BookingLiveLocationCard from "@/components/booking/booking-live-location-card";
import BookingMemberPayoutPanel from "@/components/booking/booking-member-payout-panel";
import BookingFinalReviewModal from "@/components/booking/booking-final-review-modal";
import BookingReviewStatusCountdown from "@/components/booking/booking-review-status-countdown";
import BookingReviewsTimeline from "@/components/booking/booking-reviews-timeline";
import BookingShareCard from "@/components/booking/booking-share-card";
import RecommendContractorCard from "@/components/booking/recommend-contractor-card";
import { useAuth } from "@/contexts/auth-context";
import { useProfileVerification } from "@/hooks/use-profile-verification";
import { formatDateTime, isBookingReviewGraceExpired } from "@/lib/date-utils";
import {
    cancelBookingChange,
    completeBooking,
    getBooking,
    getContractorRecommendation,
    listBookingMessages,
    postBookingMessage,
} from "@/lib/bookings";
import { getCompletionGates } from "@/lib/booking-timeline";
import { isDirectExternalBooking } from "@/lib/platform-fee";
import type {
    BookingMessageOut,
    BookingOut,
    UserRole,
} from "@/types/api";

type Role = Extract<UserRole, "musician" | "contractor">;

type Props = {
    booking: BookingOut;
    role: Role;
    /** owner = líder/contratista; member = integrante aceptado */
    mode?: "owner" | "member";
    onUpdated: (booking: BookingOut) => void;
    hasReview?: boolean;
    onReviewsChanged?: (count: number, hasFinal: boolean) => void;
};

function LockedFeatureCard({ title, icon, actionText }: { title: string, icon: string, actionText: string }) {
    return (
        <div className="border border-warning-200 bg-warning-50/50 shadow-soft rounded-2xl p-6 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-12 h-12 bg-warning-100 text-warning-600 rounded-full flex items-center justify-center mb-1">
                    <Icon icon={icon} width={28} />
                </div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="text-sm text-default-600 max-w-sm">
                    Para usar esta función, completa los datos obligatorios de tu perfil para verificar tu cuenta automáticamente.
                </p>
                <Button
                    as="a"
                    href="/contractor/profile"
                    color="warning"
                    variant="flat"
                    className="mt-2 font-semibold"
                >
                    {actionText}
                </Button>
        </div>
    );
}

export default function BookingConfirmedWorkspace({
    booking,
    role,
    mode = "owner",
    onUpdated,
    hasReview = false,
    onReviewsChanged,
}: Props) {
    const isMemberMode = mode === "member";
    const { user } = useAuth();
    const { isVerified: profileIsVerified } = useProfileVerification(
        role,
        true,
        user?.is_verified
    );

    const isLocked = role === "contractor" && !profileIsVerified;

    const [messages, setMessages] = useState<BookingMessageOut[]>([]);
    const [messagesError, setMessagesError] = useState<string | null>(null);
    const [messageBody, setMessageBody] = useState("");
    const [isSendingMessage, setIsSendingMessage] = useState(false);

    const [isCompleting, setIsCompleting] = useState(false);
    const [isWithdrawingChange, setIsWithdrawingChange] = useState(false);
    const [isFinalReviewOpen, setIsFinalReviewOpen] = useState(false);
    const [hasMusicianRecommendation, setHasMusicianRecommendation] =
        useState(false);
    const [isLoadingMusicianRec, setIsLoadingMusicianRec] = useState(false);
    const [countdownExpired, setCountdownExpired] = useState(false);
    const isExternalBooking = isDirectExternalBooking(booking);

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

    useEffect(() => {
        void Promise.resolve().then(() => loadMessages());
    }, [booking.status, isMemberMode, loadMessages]);

    useEffect(() => {
        if (isMemberMode || role !== "contractor") return;
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) setIsLoadingMusicianRec(true);
        });
        getContractorRecommendation(booking.id)
            .then((data) => {
                if (!cancelled) setHasMusicianRecommendation(data != null);
            })
            .catch(() => {
                if (!cancelled) setHasMusicianRecommendation(false);
            })
            .finally(() => {
                if (!cancelled) setIsLoadingMusicianRec(false);
            });
        return () => {
            cancelled = true;
        };
    }, [booking.id, booking.status, isMemberMode, role]);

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
                    error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSendingMessage(false);
        }
    }

    async function handleWithdrawChange() {
        setIsWithdrawingChange(true);
        try {
            const updated = await cancelBookingChange(booking.id);
            onUpdated(updated);
            addToast({
                title: "Solicitud retirada",
                description: "Se restauraron los datos vigentes de la reserva.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo retirar el cambio",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsWithdrawingChange(false);
        }
    }

    async function finalizeBooking() {
        setIsCompleting(true);
        try {
            const updated = await completeBooking(booking.id);
            onUpdated(updated);
            addToast({ title: "Reserva finalizada", color: "success" });
        } catch (error) {
            addToast({
                title: "No se pudo finalizar",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
            throw error;
        } finally {
            setIsCompleting(false);
        }
    }

    const gracePeriodExpired =
        countdownExpired ||
        isBookingReviewGraceExpired(
            booking.event_date,
            booking.start_time,
            booking.end_time,
        );

    async function handleComplete() {
        const { canFinalize, missing } = getCompletionGates(booking.status, {
            hasReview,
            role,
            isExternalBooking,
            gracePeriodExpired,
        });

        if (!canFinalize) {
            const first = missing[0];
            addToast({
                title: "Aún no puedes finalizar",
                description: first
                    ? `Te falta: ${first.title}. ${first.hint}`
                    : "Revisa el checklist de pasos pendientes.",
                color: "warning",
            });
            return;
        }

        if (role === "contractor" && !hasReview) {
            setIsFinalReviewOpen(true);
            return;
        }

        try {
            await finalizeBooking();
        } catch {
            // Toast already shown in finalizeBooking
        }
    }

    async function handleFinalReviewSubmitted(result?: {
        mode: "review" | "complaint";
        completed?: boolean;
    }) {
        onReviewsChanged?.(0, true);
        if (result?.completed) {
            try {
                const updated = await getBooking(booking.id);
                onUpdated(updated);
            } catch {
                await finalizeBooking();
            }
            return;
        }
        await finalizeBooking();
    }

    const waitingOwnChange =
        !isMemberMode &&
        role === "contractor" &&
        booking.status === "change_pending" &&
        booking.change_requested_by === "contractor";
    const isCompleted = booking.status === "completed";
    const canChat =
        booking.status !== "cancelled" && booking.status !== "completed";
    const showReview =
        booking.status === "payment_retained" ||
        booking.status === "change_pending" ||
        booking.status === "in_progress" ||
        booking.status === "payment_released" ||
        booking.status === "completed";
    const reviewGateDone = hasReview || gracePeriodExpired || isCompleted;
    // Finalizada: solo lectura (sin nuevas reacciones).
    const canAddReview =
        !isMemberMode &&
        role === "contractor" &&
        (booking.status === "payment_retained" ||
            booking.status === "change_pending" ||
            booking.status === "in_progress" ||
            booking.status === "payment_released");
    const showCompletePanel =
        !isMemberMode && booking.status !== "cancelled" && !isCompleted;
    const completion = getCompletionGates(booking.status, {
        hasReview,
        role,
        isExternalBooking,
        gracePeriodExpired,
    });

    const showMusicianRecommend =
        !isMemberMode &&
        role === "musician" &&
        (booking.status === "payment_retained" ||
            booking.status === "change_pending" ||
            booking.status === "in_progress" ||
            booking.status === "payment_released" ||
            booking.status === "completed");

    return (
        <div className="flex flex-col gap-6">
            {!isMemberMode && role === "musician" ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:groups"
                    title="Integrantes del evento"
                    summary="Reparto y sincronización de músicos"
                    customBadgeLabel="Opcional"
                    customBadgeColor="default"
                    defaultExpanded={!isCompleted}
                >
                    <div className="flex flex-col gap-6 pt-2">
                        {!isCompleted ? <BookingEnsemblePanel booking={booking} /> : null}
                        <BookingMemberPayoutPanel booking={booking} />
                    </div>
                </CollapsiblePhaseSection>
            ) : null}

            {waitingOwnChange ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:edit-calendar"
                    title="Modificación de reserva"
                    summary="En validación"
                    customBadgeLabel="Enviado"
                    customBadgeColor="default"
                    defaultExpanded={true}
                >
                    <div className="pt-2">
                        <div className="border border-primary/30 shadow-soft rounded-2xl bg-primary/5 p-6 flex flex-col gap-3">
                            <Chip color="primary" variant="flat" size="sm" className="w-fit">
                                En validación
                            </Chip>
                            <h3 className="text-lg font-bold">Cambio enviado</h3>
                            <p className="text-sm text-default-600">
                                Esperando que el músico acepte o rechace tu solicitud de cambio.
                                No se requiere una nueva firma.
                            </p>
                            <div>
                                <Button
                                    size="sm"
                                    color="danger"
                                    variant="flat"
                                    radius="lg"
                                    className="font-semibold"
                                    isLoading={isWithdrawingChange}
                                    onPress={handleWithdrawChange}
                                >
                                    Retirar solicitud de cambio
                                </Button>
                            </div>
                        </div>
                    </div>
                </CollapsiblePhaseSection>
            ) : null}

            {booking.status === "payment_retained" ||
            booking.status === "change_pending" ||
            booking.status === "in_progress" ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:location-on"
                    title="Ubicación en vivo"
                    summary="Fase de evento"
                    customBadgeLabel="Activo"
                    customBadgeColor="success"
                    defaultExpanded={true}
                >
                    <div className="pt-2">
                        {isLocked ? (
                            <LockedFeatureCard title="Ubicación en vivo" icon="material-symbols:location-on" actionText="Completar mi perfil" />
                        ) : (
                            <BookingLiveLocationCard bookingId={booking.id} role={role} />
                        )}
                    </div>
                </CollapsiblePhaseSection>
            ) : null}



            {/* 3. Conversación */}
            {canChat ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:chat"
                    title="Conversación con el cliente"
                    summary="Canal directo y notas de coordinación"
                    customBadgeLabel={messages.length === 1 ? "1 mensaje nuevo" : `${messages.length} mensajes`}
                    customBadgeColor="success"
                    defaultExpanded={true}
                >
                    {isLocked ? (
                        <LockedFeatureCard title="Conversación" icon="material-symbols:chat" actionText="Completar mi perfil" />
                    ) : (
                        <div className="flex flex-col gap-4">
                            <div className="max-h-72 overflow-y-auto rounded-xl border border-default-200 bg-default-50 p-4 flex flex-col gap-3">
                                {messagesError ? (
                                    <div
                                        role="alert"
                                        className="flex flex-col items-center gap-2 py-4 text-center"
                                    >
                                        <p className="text-sm text-danger-text">{messagesError}</p>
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
                                        Aún no hay mensajes. Coordina detalles del evento aquí.
                                    </p>
                                ) : (
                                    messages.map((message) => {
                                        const mine = message.sender_user_id === user?.id;
                                        return (
                                            <div
                                                key={message.id}
                                                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                                                    mine
                                                        ? "ml-auto bg-primary text-primary-foreground"
                                                        : "bg-content1 border border-default-200"
                                                }`}
                                            >
                                                <p className="text-xs opacity-80 mb-1">
                                                    {message.sender_name ?? "Usuario"} • {" "}
                                                    {formatDateTime(message.created_at)}
                                                </p>
                                                <p>{message.body}</p>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                            <form onSubmit={handleSendMessage} className="flex gap-2">
                                <Input
                                    aria-label="Escribe un mensaje"
                                    value={messageBody}
                                    onValueChange={setMessageBody}
                                    placeholder="Escribe un mensaje…"
                                    variant="bordered"
                                    radius="lg"
                                />
                                <Button
                                    type="submit"
                                    color="primary"
                                    radius="lg"
                                    isLoading={isSendingMessage}
                                >
                                    Enviar
                                </Button>
                            </form>
                        </div>
                    )}
                </CollapsiblePhaseSection>
            ) : null}

            {/* 4. Documentos contractuales — ya están listos en este punto del
                flujo (contrato firmado y pago confirmado), así que arranca
                colapsado; se puede reabrir para revisarlos. */}
            {!isMemberMode ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:description"
                    title="Contrato y pagos"
                    summary="Fondos asegurados y términos de servicio"
                    customBadgeLabel="Al día / Completado"
                    customBadgeColor="success"
                    defaultExpanded={false}
                >
                    <div className="flex flex-col gap-6 pt-2">
                        <BookingDocumentsCard
                            booking={booking}
                            title="Contrato y pagos"
                            description="Documentos firmados y registro de pagos asociados a esta reserva."
                        />
                    </div>
                </CollapsiblePhaseSection>
            ) : null}

            {/* 5. Compartir con invitados */}
            <CollapsiblePhaseSection
                icon="material-symbols:share"
                title="Compartir con invitados"
                summary="Enlace de cortesía en modo vista"
                customBadgeLabel="Enlace disponible"
                customBadgeColor="default"
                defaultExpanded={false}
            >
                <div className="pt-2">
                    {isLocked ? (
                        <LockedFeatureCard title="Compartir con invitados" icon="material-symbols:share" actionText="Completar mi perfil" />
                    ) : (
                        <BookingShareCard booking={booking} />
                    )}
                </div>
            </CollapsiblePhaseSection>

            {/* 6. Reseñas y recomendación */}
            {showReview ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:reviews"
                    title="Reseñas y recomendación"
                    summary={
                        hasReview && hasMusicianRecommendation
                            ? "Ambas reseñas ya registradas"
                            : gracePeriodExpired || isCompleted
                              ? "Cobro desbloqueado tras 24 h (puedes dejar tu reseña)"
                              : !hasReview && !hasMusicianRecommendation
                                ? "Faltan las reseñas del contratista y del músico (o 24 h post-show)"
                                : !hasReview
                                  ? "Falta la reseña final del contratista (o 24 h post-show)"
                                  : "Falta la recomendación del músico (o 24 h post-show)"
                    }
                    done={reviewGateDone}
                    pendingLabel="Pendiente de reseñas"
                >
                    <div className="flex flex-col gap-6 pt-2">
                        {!isMemberMode ? (
                            <BookingReviewStatusCountdown
                                booking={booking}
                                role={role}
                                hasContractorReview={hasReview}
                                hasMusicianRecommendation={hasMusicianRecommendation}
                                isLoadingMusicianRecommendation={isLoadingMusicianRec}
                                onOpenContractorFinalReview={() => setIsFinalReviewOpen(true)}
                                onCountdownExpiredChange={setCountdownExpired}
                            />
                        ) : null}
                        <BookingReviewsTimeline
                            booking={booking}
                            role={role}
                            canAdd={canAddReview}
                            onReviewsChanged={onReviewsChanged}
                        />
                        {showMusicianRecommend ? (
                            <RecommendContractorCard
                                booking={booking}
                                onRecommendationStatusChange={setHasMusicianRecommendation}
                            />
                        ) : null}
                    </div>
                </CollapsiblePhaseSection>
            ) : null}

            {/* 7. Cierre */}
            {showCompletePanel ? (
                <CollapsiblePhaseSection
                    icon="material-symbols:check-circle"
                    title="Finalizar contratación"
                    summary="Cierre del evento"
                    customBadgeLabel={completion.canFinalize ? "Listo" : "Pasos pendientes"}
                    customBadgeColor={completion.canFinalize ? "success" : "warning"}
                    defaultExpanded={true}
                >
                    <div className="pt-2">
                        <div
                            className={`border overflow-hidden shadow-soft rounded-2xl flex flex-col gap-4 p-6 ${
                                completion.canFinalize
                                    ? "border-success/40 bg-success/5"
                                    : "border-warning/40 bg-warning/5"
                            }`}
                        >
                            <div className="flex flex-col gap-2">
                                <h3 className="text-xl font-bold text-foreground">
                                    Finalizar contratación
                                </h3>
                                <p className="text-sm text-default-600 max-w-2xl">
                                    {completion.canFinalize
                                        ? role === "contractor" && !hasReview
                                            ? "Al finalizar te pediremos la reseña del show. Luego se liberan los pagos y se cierra la reserva."
                                            : "Todos los pasos están listos. Al finalizar se liberan los pagos y se cierra la reserva."
                                        : "Para cerrar el contrato debes completar los pasos marcados abajo. El timeline de la izquierda también te indica el pendiente."}
                                </p>
                            </div>
                        <ul className="flex flex-col gap-2">
                            {completion.gates
                                .filter((gate) => gate.id !== "done")
                                .map((gate) => (
                                    <li
                                        key={gate.id}
                                        className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
                                            gate.done
                                                ? "border-success/30 bg-success/10"
                                                : "border-warning/30 bg-warning/10"
                                        }`}
                                    >
                                        <Icon
                                            icon={
                                                gate.done
                                                    ? "material-symbols:check-circle"
                                                    : "material-symbols:radio-button-unchecked"
                                            }
                                            width={20}
                                            className={
                                                gate.done
                                                    ? "text-success shrink-0 mt-0.5"
                                                    : "text-warning shrink-0 mt-0.5"
                                            }
                                        />
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-foreground">
                                                {gate.title}
                                            </p>
                                            {!gate.done ? (
                                                <p className="text-xs text-default-600 mt-0.5">
                                                    {gate.hint}
                                                </p>
                                            ) : null}
                                        </div>
                                    </li>
                                ))}
                        </ul>

                        {!completion.canFinalize && completion.missing[0] ? (
                            <div className="rounded-xl border border-warning/30 bg-warning/5 px-4 py-3">
                                <p className="text-sm font-semibold text-foreground">
                                    Siguiente paso: {completion.missing[0].title}
                                </p>
                                <p className="text-xs text-default-600 mt-1">
                                    {completion.missing[0].hint}
                                </p>
                            </div>
                        ) : null}

                        <div className="flex justify-end">
                            <Button
                                color="success"
                                radius="lg"
                                size="lg"
                                className="font-semibold"
                                isLoading={isCompleting}
                                isDisabled={!completion.canFinalize}
                                onPress={handleComplete}
                                startContent={
                                    <Icon
                                        icon="material-symbols:check-circle"
                                        width={20}
                                    />
                                }
                            >
                                {completion.canFinalize
                                    ? role === "contractor" && !hasReview
                                        ? "Finalizar y dejar reseña"
                                        : "Finalizar contratación"
                                    : "Completa los pasos para finalizar"}
                            </Button>
                        </div>
                        </div>
                    </div>
                </CollapsiblePhaseSection>
            ) : null}

            {role === "contractor" ? (
                <BookingFinalReviewModal
                    bookingId={booking.id}
                    isOpen={isFinalReviewOpen}
                    onOpenChange={setIsFinalReviewOpen}
                    onSubmitted={handleFinalReviewSubmitted}
                />
            ) : null}

        </div>
    );
}
