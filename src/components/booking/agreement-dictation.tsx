"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Textarea, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import { autocompleteBookingLink } from "@/lib/booking-links";
import { formatLocationReference, looksLikeSharedLocationText, resolveSharedLocation } from "@/lib/geocoding";
import { startVoiceDictation, type VoiceDictationSession } from "@/lib/voice-dictation";

export type AgreementData = Awaited<ReturnType<typeof autocompleteBookingLink>>;

type Props = {
    /** Recibe lo que se entendió y devuelve cuántos campos se llenaron. */
    onExtracted: (data: AgreementData, source: "text" | "voice") => number;
};

/** Dictar o pegar lo acordado con el cliente para llenar el formulario en la misma pantalla. */
export default function AgreementDictation({ onExtracted }: Props) {
    const [isOpen, setIsOpen] = useState(false);
    const [note, setNote] = useState("");
    const [isExtracting, setIsExtracting] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const sessionRef = useRef<VoiceDictationSession | null>(null);

    useEffect(() => () => sessionRef.current?.stop(), []);

    function apply(data: AgreementData, source: "text" | "voice") {
        if (data.transcript) setNote(data.transcript);
        const filled = onExtracted(data, source);
        if (filled > 0) {
            addToast({
                title: filled === 1 ? "Llenamos 1 campo" : `Llenamos ${filled} campos`,
                description: "Revísalos antes de continuar.",
                color: "success",
            });
            setIsOpen(false);
        } else {
            addToast({
                title: "No encontramos datos claros",
                description: "Menciona la fecha, la hora, el lugar, el celular del cliente o el monto.",
                color: "warning",
            });
        }
    }

    async function extractFromText() {
        const text = note.trim();
        if (!text || isExtracting) return;
        setIsExtracting(true);
        try {
            const [data, shared] = await Promise.all([
                autocompleteBookingLink({ text }),
                looksLikeSharedLocationText(text) ? resolveSharedLocation(text).catch(() => null) : null,
            ]);
            if (shared) {
                data.location_address = shared.address || data.location_address;
                data.location_city = shared.city || data.location_city;
                data.location_reference = formatLocationReference(shared.lat, shared.lng);
            }
            apply(data, "text");
        } catch (err) {
            addToast({
                title: "No se pudo leer el acuerdo",
                description: err instanceof Error ? err.message : "Puedes llenar los campos a mano.",
                color: "danger",
            });
        } finally {
            setIsExtracting(false);
        }
    }

    async function toggleRecording() {
        if (isRecording) {
            sessionRef.current?.stop();
            setIsRecording(false);
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            addToast({
                title: "Micrófono no disponible",
                description: "Tu navegador no permite grabar aquí. Escribe o pega el texto.",
                color: "warning",
            });
            return;
        }
        try {
            sessionRef.current = await startVoiceDictation({
                initialText: note,
                onTranscriptChange: setNote,
                onComplete: async ({ transcriptText, base64DataUrl, mimeType }) => {
                    setIsRecording(false);
                    const text = transcriptText.trim() || note.trim();
                    if (!text && !base64DataUrl) return;
                    setIsExtracting(true);
                    try {
                        apply(
                            await autocompleteBookingLink({
                                text: text || null,
                                audio_base64: base64DataUrl || null,
                                audio_mime_type: mimeType,
                            }),
                            "voice",
                        );
                    } catch (err) {
                        addToast({
                            title: "No se pudo procesar el audio",
                            description: err instanceof Error ? err.message : "Puedes llenar los campos a mano.",
                            color: "danger",
                        });
                    } finally {
                        setIsExtracting(false);
                    }
                },
            });
            setIsRecording(true);
        } catch (err) {
            const name = err instanceof DOMException ? err.name : "";
            const noDevice = name === "NotFoundError" || name === "DevicesNotFoundError";
            const isBusy = name === "NotReadableError" || name === "TrackStartError";
            addToast({
                title: noDevice ? "No encontramos un micrófono" : isBusy ? "Micrófono en uso" : "Permiso de micrófono bloqueado",
                description: noDevice
                    ? "Conecta un micrófono o escribe los detalles."
                    : isBusy
                      ? "Otra aplicación lo está usando. Ciérrala e inténtalo de nuevo."
                      : "Permítelo desde el ícono junto a la dirección del navegador.",
                color: "warning",
            });
        }
    }

    if (!isOpen) {
        return (
            <Button
                type="button"
                variant="flat"
                color="primary"
                radius="lg"
                size="lg"
                fullWidth
                className="font-semibold"
                startContent={<Icon icon="material-symbols:mic-rounded" width={20} aria-hidden="true" />}
                onPress={() => setIsOpen(true)}
            >
                Dictar o pegar el acuerdo
            </Button>
        );
    }

    return (
        <section aria-label="Dictar o pegar el acuerdo" className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4">
            <Textarea
                autoFocus
                label="Lo que acordaron"
                labelPlacement="outside"
                minRows={3}
                maxRows={6}
                placeholder="Ej. Cumpleaños de Carlos (987 654 321) el 20 de diciembre a las 8 p. m., 2 horas, en Av. Grau 450, Barranco, por S/ 800"
                description="Pega el mensaje de WhatsApp o díctalo. Llenamos los campos y tú los revisas."
                value={note}
                onValueChange={setNote}
                variant="bordered"
                onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void extractFromText();
                    }
                }}
            />
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    color={isRecording ? "danger" : "primary"}
                    variant={isRecording ? "solid" : "flat"}
                    radius="lg"
                    onPress={() => void toggleRecording()}
                    isDisabled={isExtracting}
                    startContent={<Icon icon={isRecording ? "lucide:square" : "lucide:mic"} width={16} aria-hidden="true" />}
                >
                    {isRecording ? "Detener" : "Dictar"}
                </Button>
                <Button
                    type="button"
                    color="primary"
                    radius="lg"
                    className="font-semibold"
                    isLoading={isExtracting}
                    isDisabled={!note.trim() || isRecording}
                    onPress={() => void extractFromText()}
                >
                    Llenar los campos
                </Button>
                <Button type="button" variant="light" radius="lg" isDisabled={isExtracting || isRecording} onPress={() => setIsOpen(false)}>
                    Cerrar
                </Button>
            </div>
        </section>
    );
}
