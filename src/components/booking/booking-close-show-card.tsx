"use client";

import { useState } from "react";
import { Button, Textarea } from "@heroui/react";
import { Icon } from "@iconify/react";
import StarRating from "@/components/booking/star-rating";
import { closeShow, reportShowProblem } from "@/lib/bookings";
import { formatCurrency } from "@/lib/booking-labels";
import { isDirectExternalBooking } from "@/lib/platform-fee";
import type { BookingOut, ShowProblemKind } from "@/types/api";

type View = "rate" | "problem" | "closed" | "reported";

const PROBLEMS: Array<{ kind: ShowProblemKind; label: string }> = [
    { kind: "not_performed", label: "El show no se realizó" },
    { kind: "client_changed", label: "El cliente cambió lo acordado" },
    { kind: "other", label: "Otro" },
];

const MIN_DETAILS = 10;

/** «Cerrar el show» del músico: una sola acción cuando la hora del show ya pasó. */
export default function BookingCloseShowCard({
    booking,
    clientName,
    onUpdated,
    onShareAchievement,
    onSplitWithTeam,
}: {
    booking: BookingOut;
    clientName: string;
    onUpdated: (booking: BookingOut) => void;
    onShareAchievement: () => void;
    onSplitWithTeam: () => void;
}) {
    const isDirect = isDirectExternalBooking(booking);
    const [view, setView] = useState<View>("rate");
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState("");
    const [problem, setProblem] = useState<ShowProblemKind | null>(null);
    const [details, setDetails] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    async function submit(request: () => Promise<BookingOut>, next: View) {
        setIsSaving(true);
        setError(null);
        try {
            const updated = await request();
            setView(next);
            onUpdated(updated);
        } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar. Inténtalo de nuevo.");
        } finally {
            setIsSaving(false);
        }
    }

    function sendProblem() {
        if (!problem) {
            setError("Elige qué pasó.");
            return;
        }
        if (details.trim().length < MIN_DETAILS) {
            setError("Cuéntanos un poco más para poder ayudarte.");
            return;
        }
        void submit(() => reportShowProblem(booking.id, { kind: problem, details: details.trim() }), "reported");
    }

    const errorText = error ? (
        <p role="alert" className="text-sm text-danger-text">
            {error}
        </p>
    ) : null;

    return (
        <section
            aria-label="Cerrar el show"
            className="flex flex-col gap-4 rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5"
        >
            {view === "rate" ? (
                <>
                    <div className="text-center">
                        <p className="text-sm font-semibold text-default-600">El show ya terminó</p>
                        <h3 className="text-lg font-bold text-foreground">¿Cómo te fue con {clientName}?</h3>
                        {booking.price_agreed != null ? (
                            <p className="mt-1 text-sm text-default-600">
                                Tu tarifa: <strong className="text-foreground">{formatCurrency(Number(booking.price_agreed))}</strong>
                            </p>
                        ) : null}
                    </div>
                    <StarRating value={rating} onChange={setRating} label="Califica al cliente" isDisabled={isSaving} />
                    <Textarea
                        label="Comentario (opcional)"
                        description="Se verá en el perfil del cliente."
                        value={comment}
                        onValueChange={setComment}
                        maxLength={2000}
                        minRows={2}
                        variant="bordered"
                        isDisabled={isSaving}
                    />
                    {errorText}
                    <div className="flex flex-col gap-2">
                        <Button
                            color="primary"
                            size="lg"
                            radius="full"
                            className="font-bold"
                            isLoading={isSaving}
                            onPress={() =>
                                void submit(
                                    () => closeShow(booking.id, { rating, comment: comment.trim() || undefined }),
                                    "closed",
                                )
                            }
                        >
                            Cerrar y calificar
                        </Button>
                        <Button
                            variant="light"
                            radius="full"
                            className="min-h-11 font-semibold"
                            isDisabled={isSaving}
                            onPress={() => {
                                setError(null);
                                setView("problem");
                            }}
                        >
                            Tuve un problema
                        </Button>
                    </div>
                </>
            ) : null}

            {view === "problem" ? (
                <>
                    <div>
                        <h3 className="text-lg font-bold text-foreground">¿Qué pasó?</h3>
                        <p className="text-sm text-default-600">
                            El equipo de Chivapp revisará el caso.
                            {isDirect ? "" : " Mientras tanto, el dinero queda protegido."}
                        </p>
                    </div>
                    <fieldset className="flex flex-col gap-2" disabled={isSaving}>
                        <legend className="sr-only">Qué pasó</legend>
                        {PROBLEMS.map((item) => (
                            <label
                                key={item.kind}
                                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-default-200 bg-content1 px-3.5 text-sm font-medium text-foreground has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
                            >
                                <input
                                    type="radio"
                                    name="problema-show"
                                    className="size-4 accent-[hsl(var(--heroui-primary))]"
                                    checked={problem === item.kind}
                                    onChange={() => setProblem(item.kind)}
                                />
                                {item.label}
                            </label>
                        ))}
                    </fieldset>
                    <Textarea
                        label="Cuéntanos"
                        value={details}
                        onValueChange={setDetails}
                        maxLength={2000}
                        minRows={3}
                        variant="bordered"
                        isDisabled={isSaving}
                    />
                    {errorText}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Button
                            variant="flat"
                            radius="full"
                            className="min-h-11 font-semibold"
                            isDisabled={isSaving}
                            onPress={() => {
                                setError(null);
                                setView("rate");
                            }}
                        >
                            Atrás
                        </Button>
                        <Button
                            color="primary"
                            radius="full"
                            className="min-h-11 font-bold"
                            isLoading={isSaving}
                            onPress={sendProblem}
                        >
                            Enviar a revisión
                        </Button>
                    </div>
                </>
            ) : null}

            {view === "closed" || view === "reported" ? (
                <div role="status" className="flex items-start gap-3">
                    <Icon
                        icon="material-symbols:check-circle-outline"
                        width={24}
                        className="mt-0.5 shrink-0 text-success-text"
                        aria-hidden="true"
                    />
                    <div>
                        <p className="font-bold text-foreground">
                            {view === "closed" ? "Show cerrado" : "Enviado a revisión"}
                        </p>
                        <p className="text-sm text-default-600">
                            {view === "closed"
                                ? `Le pedimos al cliente que confirme y te califique.${isDirect ? "" : " Te avisaremos cuando tu pago esté listo."}`
                                : `Revisaremos el caso y te avisaremos.${isDirect ? "" : " El dinero sigue protegido."}`}
                        </p>
                    </div>
                </div>
            ) : null}
            {view === "closed" ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button color="primary" variant="flat" radius="full" className="min-h-11 font-semibold" onPress={onShareAchievement}>
                        Compartir logro
                    </Button>
                    <Button color="primary" variant="flat" radius="full" className="min-h-11 font-semibold" onPress={onSplitWithTeam}>
                        Repartir entre integrantes
                    </Button>
                </div>
            ) : null}
        </section>
    );
}
