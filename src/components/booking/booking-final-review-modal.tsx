"use client";

import { FormEvent, useEffect, useState } from "react";
import {
    Button,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import FileUploadField from "@/components/ui/file-upload-field";
import StarRating from "@/components/booking/star-rating";
import { formatDeadline } from "@/lib/booking-status";
import { createFinalBookingReview } from "@/lib/bookings";

type Props = {
    bookingId: string;
    /** Hora límite para reclamar (fin del show + 24 h). */
    claimDeadline?: string | null;
    canClaim?: boolean;
    /** Pago directo: Chivapp media, pero no tiene el dinero. */
    isDirect?: boolean;
    /** Ya calificó: se abre directo en el reclamo. */
    startWithClaim?: boolean;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    onSubmitted: (result?: {
        mode: "review" | "complaint";
        completed?: boolean;
    }) => void | Promise<void>;
};

export default function BookingFinalReviewModal({
    bookingId,
    claimDeadline,
    canClaim = true,
    isDirect = false,
    startWithClaim = false,
    isOpen,
    onOpenChange,
    onSubmitted,
}: Props) {
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState("");
    const [withComplaint, setWithComplaint] = useState(false);
    const [complaintReason, setComplaintReason] = useState("");
    const [complaintEvidence, setComplaintEvidence] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        void Promise.resolve().then(() => {
            setRating(5);
            setComment("");
            setWithComplaint(startWithClaim);
            setComplaintReason("");
            setComplaintEvidence(null);
            setIsSaving(false);
        });
    }, [isOpen, bookingId, startWithClaim]);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();

        if (withComplaint) {
            const reason = complaintReason.trim();
            if (reason.length < 10) {
                addToast({
                    title: "Cuéntanos qué pasó",
                    description: "Escribe al menos 10 caracteres para poder revisar tu caso.",
                    color: "warning",
                });
                return;
            }

            setIsSaving(true);
            try {
                const result = await createFinalBookingReview(bookingId, {
                    complaint_reason: reason,
                    ...(complaintEvidence
                        ? { complaint_evidence_url: complaintEvidence }
                        : {}),
                });
                addToast({
                    title: "Reclamo enviado",
                    description: isDirect
                        ? "El equipo de Chivapp revisará el caso y te avisará."
                        : "Tu dinero queda retenido mientras el equipo de Chivapp revisa el caso.",
                    color: "warning",
                });
                // Backend already completes on complaint path; refresh parent state.
                await onSubmitted(result);
                onOpenChange(false);
            } catch (error) {
                addToast({
                    title: "No se pudo enviar el reclamo",
                    description:
                        error instanceof Error ? error.message : "Intenta de nuevo.",
                    color: "danger",
                });
            } finally {
                setIsSaving(false);
            }
            return;
        }

        const trimmed = comment.trim();
        setIsSaving(true);
        try {
            await createFinalBookingReview(bookingId, {
                rating,
                comment: trimmed || undefined,
            });
            addToast({
                title: "¡Gracias por calificar!",
                description: "La reserva quedó cerrada.",
                color: "success",
            });
            await onSubmitted({ mode: "review", completed: false });
            onOpenChange(false);
        } catch (error) {
            addToast({
                title: "No se pudo publicar la reseña",
                description:
                    error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="lg"
            scrollBehavior="inside"
            placement="center"
            isDismissable={!isSaving}
            hideCloseButton={isSaving}
            classNames={{
                base: "mx-2 sm:mx-auto max-w-[calc(100vw-1rem)] sm:max-w-lg",
                wrapper: "items-end sm:items-center",
                body: "px-4 sm:px-6",
                header: "px-4 sm:px-6",
                footer: "px-4 sm:px-6",
            }}
        >
            <ModalContent>
                {(onClose) => (
                    <form onSubmit={handleSubmit} className="contents">
                        <ModalHeader className="flex flex-col items-start gap-1 pb-2">
                            <span className="text-xl font-bold tracking-tight">
                                {withComplaint
                                    ? "Reclamar por el show"
                                    : "Calificar y cerrar"}
                            </span>
                            <span className="text-sm font-normal text-default-500">
                                {withComplaint
                                    ? "Cuéntanos qué pasó. El equipo de Chivapp revisa el caso y define la devolución."
                                    : "Tu calificación cierra la reserva y ayuda a otras personas a elegir."}
                            </span>
                        </ModalHeader>
                        <ModalBody className="gap-4 pb-2">
                            {!withComplaint ? (
                                <>
                                    <StarRating
                                        value={rating}
                                        onChange={setRating}
                                        label="Califica el show"
                                        isDisabled={isSaving}
                                    />
                                    <Textarea
                                        label="Comentario (opcional)"
                                        description="Se verá en el perfil del músico."
                                        maxLength={2000}
                                        value={comment}
                                        onValueChange={setComment}
                                        variant="bordered"
                                        minRows={3}
                                        isDisabled={isSaving}
                                    />
                                    {canClaim ? (
                                        <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => setWithComplaint(true)}
                                            className="flex min-h-11 w-full items-start gap-3 rounded-2xl border border-danger/40 bg-danger/5 p-4 text-left hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                                        >
                                            <Icon
                                                icon="material-symbols:report-outline"
                                                width={22}
                                                className="mt-0.5 shrink-0 text-danger-text"
                                                aria-hidden="true"
                                            />
                                            <span>
                                                <span className="block font-semibold text-danger-text">
                                                    Tuve un problema con el show
                                                </span>
                                                <span className="block text-sm text-default-600">
                                                    {claimDeadline
                                                        ? `Puedes reclamar hasta el ${formatDeadline(claimDeadline)}`
                                                        : isDirect
                                                          ? "El equipo de Chivapp revisará tu caso."
                                                          : "Retenemos el pago mientras revisamos tu caso."}
                                                </span>
                                            </span>
                                        </button>
                                    ) : null}
                                </>
                            ) : (
                                <div className="rounded-2xl border border-danger/30 bg-danger/5 p-4 flex flex-col gap-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="font-semibold text-danger flex items-center gap-2">
                                            <Icon
                                                icon="material-symbols:report"
                                                width={20}
                                            />
                                            Tu reclamo
                                        </p>
                                        {startWithClaim ? null : <Button
                                            size="sm"
                                            variant="light"
                                            onPress={() => {
                                                setWithComplaint(false);
                                                setComplaintReason("");
                                                setComplaintEvidence(null);
                                            }}
                                            isDisabled={isSaving}
                                        >
                                            Volver a calificar
                                        </Button>}
                                    </div>
                                    <Textarea
                                        label="¿Qué pasó?"
                                        placeholder="Ej. Llegaron dos horas tarde y tocaron la mitad del tiempo."
                                        value={complaintReason}
                                        onValueChange={setComplaintReason}
                                        variant="bordered"
                                        minRows={4}
                                        isRequired
                                        isDisabled={isSaving}
                                    />
                                    <FileUploadField
                                        label="Foto o documento (opcional)"
                                        privateUpload
                                        value={complaintEvidence}
                                        onChange={setComplaintEvidence}
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                    />
                                    <p className="text-xs text-default-500">
                                        {isDirect
                                            ? "Pagaste directo al músico, así que Chivapp puede mediar pero no devolver ese dinero."
                                            : "Tu dinero queda retenido mientras se revisa."}{" "}
                                        El músico también podrá contar su versión.
                                        {claimDeadline
                                            ? ` Puedes reclamar hasta el ${formatDeadline(claimDeadline)}`
                                            : ""}
                                    </p>
                                </div>
                            )}
                        </ModalBody>
                        <ModalFooter>
                            <Button
                                variant="light"
                                radius="lg"
                                onPress={onClose}
                                isDisabled={isSaving}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                color={withComplaint ? "danger" : "success"}
                                radius="lg"
                                className="font-semibold"
                                isLoading={isSaving}
                                startContent={
                                    isSaving ? undefined : (
                                        <Icon
                                            icon={
                                                withComplaint
                                                    ? "material-symbols:report"
                                                    : "material-symbols:check-circle"
                                            }
                                            width={18}
                                        />
                                    )
                                }
                            >
                                {withComplaint
                                    ? "Enviar reclamo"
                                    : "Calificar y cerrar"}
                            </Button>
                        </ModalFooter>
                    </form>
                )}
            </ModalContent>
        </Modal>
    );
}

