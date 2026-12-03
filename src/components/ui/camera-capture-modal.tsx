"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";

export interface CameraCaptureModalProps {
    open: boolean;
    onClose: () => void;
    onCapture: (file: File) => void;
    /** "user" para selfie / foto de perfil, "environment" para DNI / documentos. */
    defaultFacingMode?: "user" | "environment";
    title?: string;
    subtitle?: string;
    fileNamePrefix?: string;
}

type CameraStatus = "requesting" | "streaming" | "captured" | "denied" | "not_found" | "unsupported" | "error";

export function CameraCaptureModal(props: CameraCaptureModalProps) {
    if (!props.open) return null;
    return <CameraCaptureDialog {...props} />;
}

function CameraCaptureDialog({
    onClose,
    onCapture,
    defaultFacingMode = "user",
    title = "Tomar foto",
    subtitle = "Asegúrate de tener buena iluminación y encuadra bien la imagen.",
    fileNamePrefix = "foto-chivapp",
}: CameraCaptureModalProps) {
    const [facingMode, setFacingMode] = useState<"user" | "environment">(defaultFacingMode);
    const [status, setStatus] = useState<CameraStatus>("requesting");
    const [errorDetail, setErrorDetail] = useState<string>("");
    const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
    const [capturedFile, setCapturedFile] = useState<File | null>(null);

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const capturedUrlRef = useRef<string | null>(null);

    const stopStream = useCallback(() => {
        if (streamRef.current) {
            for (const track of streamRef.current.getTracks()) {
                track.stop();
            }
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, []);

    const revokeCapturedUrl = useCallback(() => {
        if (capturedUrlRef.current) {
            URL.revokeObjectURL(capturedUrlRef.current);
            capturedUrlRef.current = null;
        }
    }, []);

    const startCamera = useCallback(
        async (mode: "user" | "environment") => {
            stopStream();
            revokeCapturedUrl();
            setCapturedUrl(null);
            setCapturedFile(null);
            setErrorDetail("");

            if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
                setStatus("unsupported");
                return;
            }

            setStatus("requesting");
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: mode },
                        width: { ideal: 1280 },
                        height: { ideal: 960 },
                    },
                    audio: false,
                });
                streamRef.current = stream;
                setStatus("streaming");
                requestAnimationFrame(() => {
                    if (videoRef.current && streamRef.current) {
                        videoRef.current.srcObject = streamRef.current;
                        videoRef.current.play().catch(() => {});
                    }
                });
            } catch (err) {
                const name = err instanceof DOMException ? err.name : "";
                if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
                    setStatus("denied");
                } else if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
                    setStatus("not_found");
                } else {
                    setStatus("error");
                    setErrorDetail(err instanceof Error ? err.message : "No se pudo abrir la cámara.");
                }
            }
        },
        [stopStream, revokeCapturedUrl],
    );

    useEffect(() => {
        let cancelled = false;
        void Promise.resolve().then(() => {
            if (!cancelled) void startCamera(defaultFacingMode);
        });
        return () => {
            cancelled = true;
            stopStream();
            revokeCapturedUrl();
        };
    }, [defaultFacingMode, startCamera, stopStream, revokeCapturedUrl]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    const handleSwitchCamera = () => {
        const nextMode = facingMode === "user" ? "environment" : "user";
        setFacingMode(nextMode);
        void startCamera(nextMode);
    };

    const handleTakePhoto = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas) return;
        const width = video.videoWidth || 1280;
        const height = video.videoHeight || 720;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        if (facingMode === "user") {
            ctx.translate(width, 0);
            ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, width, height);

        canvas.toBlob(
            (blob) => {
                if (!blob) return;
                const file = new File([blob], `${fileNamePrefix}-${Date.now()}.jpg`, { type: "image/jpeg" });
                const previewUrl = URL.createObjectURL(blob);
                stopStream();
                revokeCapturedUrl();
                capturedUrlRef.current = previewUrl;
                setCapturedFile(file);
                setCapturedUrl(previewUrl);
                setStatus("captured");
            },
            "image/jpeg",
            0.9,
        );
    };

    const handleConfirm = () => {
        if (!capturedFile) return;
        onCapture(capturedFile);
        onClose();
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-default-200 bg-content1 shadow-2xl">
                <div className="flex items-start justify-between gap-3 border-b border-default-200 px-5 py-4">
                    <div className="min-w-0">
                        <h3 className="text-base font-semibold text-foreground">{title}</h3>
                        <p className="mt-0.5 text-xs text-default-500">{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar cámara"
                        className="rounded-lg p-1.5 text-default-500 transition-colors hover:bg-default-100 hover:text-foreground"
                    >
                        <Icon icon="mdi:close" className="text-lg" />
                    </button>
                </div>

                <div className="p-4">
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black/90">
                        {status === "streaming" && (
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className={`h-full w-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""}`}
                            />
                        )}

                        {status === "captured" && capturedUrl && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={capturedUrl} alt="Vista previa de la foto tomada" className="h-full w-full object-cover" />
                        )}

                        {status === "requesting" && (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <Icon icon="mdi:camera-outline" className="animate-pulse text-4xl text-primary" />
                                <p className="text-sm font-medium">Solicitando permiso de cámara...</p>
                                <p className="max-w-xs text-xs text-white/70">
                                    Pulsa &laquo;Permitir&raquo; en el aviso de tu navegador para activar la cámara.
                                </p>
                            </div>
                        )}

                        {status === "denied" && (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
                                    <Icon icon="mdi:camera-off-outline" className="text-2xl" />
                                </span>
                                <p className="text-sm font-semibold">Permiso de cámara bloqueado</p>
                                <p className="max-w-sm text-xs leading-relaxed text-white/75">
                                    Para tomar una foto necesitas autorizar la cámara en el icono de candado o ajustes de la barra de direcciones, y luego reintentar. También puedes subir una foto desde tu dispositivo.
                                </p>
                            </div>
                        )}

                        {status === "not_found" && (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/80">
                                    <Icon icon="mdi:camera-off-outline" className="text-2xl" />
                                </span>
                                <p className="text-sm font-semibold">No encontramos una cámara disponible</p>
                                <p className="max-w-sm text-xs leading-relaxed text-white/75">
                                    Verifica que tu dispositivo tenga cámara conectada y no esté en uso por otra aplicación, o sube una foto desde tu galería.
                                </p>
                            </div>
                        )}

                        {status === "unsupported" && (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <Icon icon="mdi:alert-circle-outline" className="text-3xl text-amber-400" />
                                <p className="text-sm font-semibold">Cámara no compatible en este navegador</p>
                                <p className="max-w-sm text-xs leading-relaxed text-white/75">
                                    Tu navegador no permite abrir la cámara directamente desde esta página. Usa el botón &laquo;Subir foto&raquo; para elegir una imagen.
                                </p>
                            </div>
                        )}

                        {status === "error" && (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <Icon icon="mdi:alert-circle-outline" className="text-3xl text-danger" />
                                <p className="text-sm font-semibold">No pudimos iniciar la cámara</p>
                                <p className="max-w-sm text-xs text-white/75">{errorDetail || "Intenta de nuevo o sube una foto desde tu dispositivo."}</p>
                            </div>
                        )}
                    </div>

                    <canvas ref={canvasRef} className="hidden" />

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        {status === "streaming" && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleSwitchCamera}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-default-200 px-3.5 py-2 text-xs font-medium text-default-600 transition-colors hover:border-foreground/30 hover:text-foreground"
                                >
                                    <Icon icon="mdi:camera-flip-outline" className="text-base" />
                                    Cambiar cámara
                                </button>
                                <button
                                    type="button"
                                    onClick={handleTakePhoto}
                                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                                >
                                    <Icon icon="mdi:camera" className="text-lg" />
                                    Capturar foto
                                </button>
                            </>
                        )}

                        {status === "captured" && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => void startCamera(facingMode)}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-default-200 px-4 py-2 text-sm font-medium text-default-600 transition-colors hover:text-foreground"
                                >
                                    <Icon icon="mdi:refresh" className="text-base" />
                                    Repetir
                                </button>
                                <button
                                    type="button"
                                    onClick={handleConfirm}
                                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                                >
                                    <Icon icon="mdi:check" className="text-lg" />
                                    Usar esta foto
                                </button>
                            </>
                        )}

                        {(status === "denied" || status === "not_found" || status === "unsupported" || status === "error") && (
                            <>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-default-200 px-4 py-2 text-sm font-medium text-default-600 transition-colors hover:text-foreground"
                                >
                                    Cerrar
                                </button>
                                {status !== "unsupported" && (
                                    <button
                                        type="button"
                                        onClick={() => void startCamera(facingMode)}
                                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                                    >
                                        <Icon icon="mdi:refresh" className="text-base" />
                                        Reintentar permiso
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
