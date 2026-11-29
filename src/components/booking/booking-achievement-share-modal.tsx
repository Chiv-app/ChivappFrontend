"use client";

import { useEffect, useState } from "react";
import {
    Button,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AppLogo from "@/components/layout/app-logo";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { formatBookingDate, formatBookingTime } from "@/lib/booking-labels";
import { getMusicianById } from "@/lib/musicians";
import { resolveUploadUrl } from "@/lib/uploads";

type Role = "musician" | "contractor";
type CardAspect = "story" | "square";
type CardTheme = "obsidian" | "ivory";

export type BookingAchievementShareModalProps = {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    role: Role;
    eventType: string;
    eventDate: string;
    startTime: string;
    city?: string | null;
    musicianName: string;
    musicianId?: string | null;
    musicianImageUrl?: string | null;
    bookingStatus?: string;
};

function capitalizeFirst(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return "";
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function loadImage(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image();
        if (crossOrigin) img.crossOrigin = crossOrigin;
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
): number {
    const words = text.split(" ");
    let line = "";
    let currentY = y;
    for (let n = 0; n < words.length; n += 1) {
        const testLine = line + words[n] + " ";
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
            ctx.fillText(line.trim(), x, currentY);
            line = words[n] + " ";
            currentY += lineHeight;
        } else {
            line = testLine;
        }
    }
    ctx.fillText(line.trim(), x, currentY);
    return currentY + lineHeight;
}

async function renderAchievementCanvas({
    role,
    aspect,
    theme,
    eventType,
    formattedDate,
    formattedTime,
    cityLabel,
    musicianName,
    musicianSlug,
    bgPhotoUrl,
    isCompleted,
}: {
    role: Role;
    aspect: CardAspect;
    theme: CardTheme;
    eventType: string;
    formattedDate: string;
    formattedTime: string;
    cityLabel: string;
    musicianName: string;
    musicianSlug?: string | null;
    bgPhotoUrl?: string | null;
    isCompleted: boolean;
}): Promise<HTMLCanvasElement> {
    const width = 1080;
    const height = aspect === "story" ? 1920 : 1080;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    const isDark = theme === "obsidian";

    // 1. Fondo base degradado
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    if (isDark) {
        bgGrad.addColorStop(0, "#070C17");
        bgGrad.addColorStop(0.5, "#0F172A");
        bgGrad.addColorStop(1, "#0B2535");
    } else {
        bgGrad.addColorStop(0, "#F8FAFC");
        bgGrad.addColorStop(0.55, "#EFF6FF");
        bgGrad.addColorStop(1, "#E0F2FE");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Foto de galería del músico con blur suave cinematográfico + velo balanceado
    if (bgPhotoUrl) {
        const bgImg = await loadImage(bgPhotoUrl, "anonymous");
        if (bgImg && bgImg.naturalWidth > 0) {
            ctx.save();
            const scale =
                Math.max(width / bgImg.naturalWidth, height / bgImg.naturalHeight) *
                1.08;
            const drawW = bgImg.naturalWidth * scale;
            const drawH = bgImg.naturalHeight * scale;
            const drawX = (width - drawW) / 2;
            const drawY = (height - drawH) / 2;
            ctx.filter = "blur(6px)";
            ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
            ctx.restore();

            // Velo balanceado para que la foto se note claramente sin perder legibilidad
            const scrim = ctx.createLinearGradient(0, 0, 0, height);
            if (isDark) {
                scrim.addColorStop(0, "rgba(7, 12, 23, 0.56)");
                scrim.addColorStop(0.5, "rgba(9, 17, 34, 0.42)");
                scrim.addColorStop(1, "rgba(7, 12, 23, 0.80)");
            } else {
                scrim.addColorStop(0, "rgba(255, 255, 255, 0.62)");
                scrim.addColorStop(0.5, "rgba(255, 255, 255, 0.48)");
                scrim.addColorStop(1, "rgba(240, 249, 255, 0.82)");
            }
            ctx.fillStyle = scrim;
            ctx.fillRect(0, 0, width, height);
        }
    }

    // 3. Marco sutil estilo póster
    const pad = aspect === "story" ? 76 : 60;
    ctx.strokeStyle = isDark
        ? "rgba(255, 255, 255, 0.16)"
        : "rgba(15, 23, 42, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 52);
    ctx.stroke();

    const centerX = width / 2;
    ctx.textAlign = "center";

    // 4. Logo oficial de Chivapp arriba
    const logoImg = await loadImage("/logo-chivappv2.png");
    let cursorY = aspect === "story" ? 190 : 125;
    if (logoImg && logoImg.naturalWidth > 0) {
        const logoH = aspect === "story" ? 72 : 56;
        const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
        ctx.drawImage(logoImg, centerX - logoW / 2, cursorY - logoH / 2, logoW, logoH);
    }

    cursorY += aspect === "story" ? 150 : 96;

    // 5. Píldora de logro dinámica
    const badgeText =
        role === "musician"
            ? isCompleted
                ? "SHOW COMPLETADO · AGENDA VERIFICADA"
                : "¡NUEVA FECHA CONFIRMADA!"
            : "MÚSICA EN VIVO CONFIRMADA";
    ctx.font = "800 25px system-ui, -apple-system, sans-serif";
    const badgeWidth = ctx.measureText(badgeText).width + 76;
    ctx.fillStyle = isDark
        ? "rgba(56, 189, 248, 0.20)"
        : "rgba(2, 132, 199, 0.14)";
    ctx.strokeStyle = isDark
        ? "rgba(56, 189, 248, 0.45)"
        : "rgba(2, 132, 199, 0.30)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(centerX - badgeWidth / 2, cursorY - 38, badgeWidth, 58, 29);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? "#38BDF8" : "#0369A1";
    ctx.fillText(badgeText, centerX, cursorY);

    cursorY += aspect === "story" ? 190 : 125;

    // 6. Nombre del artista / agrupación
    ctx.fillStyle = isDark ? "#FFFFFF" : "#0F172A";
    ctx.font =
        aspect === "story"
            ? "900 76px system-ui, -apple-system, sans-serif"
            : "900 62px system-ui, -apple-system, sans-serif";
    cursorY = wrapCanvasText(
        ctx,
        musicianName,
        centerX,
        cursorY,
        width - pad * 3,
        aspect === "story" ? 88 : 72,
    );

    cursorY += aspect === "story" ? 36 : 20;

    // 7. Frase de impacto
    ctx.fillStyle = isDark ? "#CBD5E1" : "#334155";
    ctx.font = "600 34px system-ui, -apple-system, sans-serif";
    const subCopy =
        role === "musician"
            ? isCompleted
                ? "Gracias por confiar en nuestra música en vivo"
                : "Llevando nuestra música en vivo a"
            : "Celebrando con música en vivo en nuestro";
    ctx.fillText(subCopy, centerX, cursorY);

    cursorY += aspect === "story" ? 115 : 80;

    // 8. Tipo de evento destacado con tipografía editorial de póster + líneas decorativas
    ctx.save();
    ctx.shadowColor = isDark ? "rgba(56, 189, 248, 0.35)" : "rgba(2, 132, 199, 0.18)";
    ctx.shadowBlur = 18;
    const eventGrad = ctx.createLinearGradient(centerX - 300, cursorY - 60, centerX + 300, cursorY + 20);
    if (isDark) {
        eventGrad.addColorStop(0, "#7DD3FC");
        eventGrad.addColorStop(0.5, "#38BDF8");
        eventGrad.addColorStop(1, "#2DD4BF");
    } else {
        eventGrad.addColorStop(0, "#0284C7");
        eventGrad.addColorStop(0.5, "#0369A1");
        eventGrad.addColorStop(1, "#0F766E");
    }
    ctx.fillStyle = eventGrad;
    ctx.font =
        aspect === "story"
            ? 'italic 800 94px Georgia, "Times New Roman", serif'
            : 'italic 800 76px Georgia, "Times New Roman", serif';
    cursorY = wrapCanvasText(
        ctx,
        eventType,
        centerX,
        cursorY,
        width - pad * 3,
        aspect === "story" ? 102 : 84,
    );
    ctx.restore();

    // Línea decorativa sutil debajo del evento
    ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.55)" : "rgba(2, 132, 199, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerX - 110, cursorY - 18);
    ctx.lineTo(centerX + 110, cursorY - 18);
    ctx.stroke();

    cursorY += aspect === "story" ? 56 : 30;

    // 9. Tarjeta Glassmorphism de Fecha y Ciudad
    const boxWidth = width - pad * 3;
    const boxHeight = aspect === "story" ? 236 : 168;
    ctx.fillStyle = isDark
        ? "rgba(15, 23, 42, 0.62)"
        : "rgba(255, 255, 255, 0.84)";
    ctx.strokeStyle = isDark
        ? "rgba(255, 255, 255, 0.22)"
        : "rgba(15, 23, 42, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(centerX - boxWidth / 2, cursorY, boxWidth, boxHeight, 36);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? "#F8FAFC" : "#0F172A";
    ctx.font = "800 38px system-ui, -apple-system, sans-serif";
    ctx.fillText(
        formattedDate,
        centerX,
        cursorY + (aspect === "story" ? 96 : 72),
    );

    ctx.fillStyle = isDark ? "#94A3B8" : "#475569";
    ctx.font = "600 32px system-ui, -apple-system, sans-serif";
    ctx.fillText(
        `${formattedTime} hrs  ·  ${cityLabel}`,
        centerX,
        cursorY + (aspect === "story" ? 166 : 126),
    );

    // 10. Pie con «RESERVA TU FECHA EN» arriba y el enlace corto en cápsula destacada debajo
    const footerY = height - pad - (aspect === "story" ? 68 : 42);
    const shortUrl = musicianSlug ? `chiv.app/${musicianSlug}` : "chiv.app";

    ctx.fillStyle = isDark ? "#CBD5E1" : "#334155";
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(
        role === "musician" ? "RESERVA TU FECHA EN" : "CONTRATA MÚSICA EN VIVO EN",
        centerX,
        footerY - 72,
    );

    // Cápsula destacada del link corto
    ctx.font = "800 29px system-ui, -apple-system, sans-serif";
    const linkPillW = Math.min(width - pad * 2.6, ctx.measureText(shortUrl).width + 64);
    const linkPillH = 58;
    ctx.fillStyle = isDark ? "rgba(56, 189, 248, 0.22)" : "#0F172A";
    ctx.strokeStyle = isDark ? "rgba(56, 189, 248, 0.55)" : "#0F172A";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(centerX - linkPillW / 2, footerY - 54, linkPillW, linkPillH, 29);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? "#F0F9FF" : "#FFFFFF";
    ctx.fillText(shortUrl, centerX, footerY - 15);

    ctx.fillStyle = isDark ? "#94A3B8" : "#475569";
    ctx.font = "500 21px system-ui, -apple-system, sans-serif";
    ctx.fillText(
        "Contrato digital · Pago protegido",
        centerX,
        footerY + 34,
    );

    return canvas;
}

export default function BookingAchievementShareModal({
    isOpen,
    onOpenChange,
    role,
    eventType,
    eventDate,
    startTime,
    city,
    musicianName,
    musicianId,
    musicianImageUrl,
    bookingStatus,
}: BookingAchievementShareModalProps) {
    const [aspect, setAspect] = useState<CardAspect>("story");
    const [theme, setTheme] = useState<CardTheme>("obsidian");
    const [isSharing, setIsSharing] = useState(false);
    const [galleryPhotos, setGalleryPhotos] = useState<string[]>([]);
    const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(
        resolveUploadUrl(musicianImageUrl) ?? null,
    );
    const [musicianSlug, setMusicianSlug] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen || !musicianId) return;
        let cancelled = false;
        getMusicianById(musicianId)
            .then((detail) => {
                if (cancelled) return;
                const uniquePhotos = Array.from(
                    new Set(
                        [
                            ...(detail.galleryImages ?? []),
                            detail.image,
                            resolveUploadUrl(musicianImageUrl),
                        ].filter((u): u is string => Boolean(u)),
                    ),
                );
                setGalleryPhotos(uniquePhotos);
                setSelectedPhotoUrl((prev) => prev || uniquePhotos[0] || null);
                setMusicianSlug(detail.slug || null);
            })
            .catch(() => {
                // Keep fallback photo if musician lookup fails
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, musicianId, musicianImageUrl]);

    const formattedDate = capitalizeFirst(formatBookingDate(eventDate));
    const formattedTime = formatBookingTime(startTime);
    const cityLabel = city?.trim() ? capitalizeFirst(city) : "Perú";
    const isDark = theme === "obsidian";
    const isCompleted =
        bookingStatus === "completed" || bookingStatus === "payment_released";
    const shortProfileUrl = musicianSlug
        ? `chiv.app/${musicianSlug}`
        : "chiv.app";

    const captionText =
        role === "musician"
            ? isCompleted
                ? `🎶 ¡Show completado con éxito! Gracias por confiar en ${musicianName} para este ${eventType} en ${cityLabel}. Reserva tu próxima fecha en https://${shortProfileUrl}`
                : `🎶 ¡Nueva fecha confirmada! Estaremos llevando nuestra música en vivo a un ${eventType} este ${formattedDate} en ${cityLabel}. Cotiza con ${musicianName} en https://${shortProfileUrl}`
            : `🎶 ¡Música en vivo confirmada! ${musicianName} estará en nuestro ${eventType} este ${formattedDate}. Descubre más artistas en https://${shortProfileUrl}`;

    async function handleDownloadOrShare(mode: "download" | "share") {
        setIsSharing(true);
        try {
            const canvas = await renderAchievementCanvas({
                role,
                aspect,
                theme,
                eventType,
                formattedDate,
                formattedTime,
                cityLabel,
                musicianName,
                musicianSlug,
                bgPhotoUrl: selectedPhotoUrl,
                isCompleted,
            });

            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, "image/png"),
            );
            if (!blob) throw new Error("No se pudo generar la imagen.");

            const fileName = `chivapp-${eventType.toLowerCase().replace(/\s+/g, "-")}-${eventDate}.png`;

            if (
                mode === "share" &&
                typeof navigator !== "undefined" &&
                navigator.share
            ) {
                const file = new File([blob], fileName, { type: "image/png" });
                const canShareFiles =
                    typeof navigator.canShare === "function" &&
                    navigator.canShare({ files: [file] });
                if (canShareFiles) {
                    await navigator.share({
                        title: `${musicianName} · ${eventType}`,
                        text: captionText,
                        files: [file],
                    });
                    return;
                }
            }

            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);

            if (typeof navigator !== "undefined" && navigator.clipboard) {
                await navigator.clipboard.writeText(captionText).catch(() => {});
            }
            addToast({
                title: "Imagen lista para tus redes",
                description:
                    "Se descargó la tarjeta en alta resolución y copiamos el texto sugerido al portapapeles.",
                color: "success",
            });
        } catch (error) {
            if ((error as Error)?.name !== "AbortError") {
                addToast({
                    title: "No se pudo compartir",
                    description:
                        error instanceof Error
                            ? error.message
                            : "Intenta descargar la imagen.",
                    color: "warning",
                });
            }
        } finally {
            setIsSharing(false);
        }
    }

    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="lg"
            scrollBehavior="inside"
            placement="center"
            closeButton={<ModalCloseButton aria-label="Cerrar" />}
        >
            <ModalContent>
                {(onClose) => (
                    <>
                        <ModalHeader className="flex flex-col gap-1 pb-2">
                            <span className="text-lg font-bold text-foreground">
                                Compartir logro en redes
                            </span>
                            <span className="text-xs font-normal text-default-500">
                                {role === "musician"
                                    ? "Publica en tus historias o estados con tu foto y tu link directo de Chivapp (sin mostrar dirección exacta ni datos privados del cliente)."
                                    : "Comparte en tus historias que ya tienes música en vivo confirmada."}
                            </span>
                        </ModalHeader>

                        <ModalBody className="flex flex-col gap-4 py-3">
                            {/* Controles de formato y estilo */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-1 rounded-full border border-default-200 bg-default-100/70 p-1">
                                    <button
                                        type="button"
                                        aria-pressed={aspect === "story"}
                                        onClick={() => setAspect("story")}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                                            aspect === "story"
                                                ? "bg-primary text-primary-foreground"
                                                : "text-default-600"
                                        }`}
                                    >
                                        Historia (9:16)
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={aspect === "square"}
                                        onClick={() => setAspect("square")}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                                            aspect === "square"
                                                ? "bg-primary text-primary-foreground"
                                                : "text-default-600"
                                        }`}
                                    >
                                        Post (1:1)
                                    </button>
                                </div>

                                <div className="inline-flex items-center gap-1 rounded-full border border-default-200 bg-default-100/70 p-1">
                                    <button
                                        type="button"
                                        aria-pressed={theme === "obsidian"}
                                        onClick={() => setTheme("obsidian")}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                                            theme === "obsidian"
                                                ? "bg-foreground text-background"
                                                : "text-default-600"
                                        }`}
                                    >
                                        Oscuro
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={theme === "ivory"}
                                        onClick={() => setTheme("ivory")}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                                            theme === "ivory"
                                                ? "bg-foreground text-background"
                                                : "text-default-600"
                                        }`}
                                    >
                                        Claro
                                    </button>
                                </div>
                            </div>

                            {/* Selector de foto de galería para el fondo con blur */}
                            {galleryPhotos.length > 0 ? (
                                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                    <span className="text-[11px] font-semibold text-default-500 shrink-0">
                                        Fondo:
                                    </span>
                                    {galleryPhotos.slice(0, 6).map((url, idx) => {
                                        const active = selectedPhotoUrl === url;
                                        return (
                                            <button
                                                key={url}
                                                type="button"
                                                aria-label={`Usar foto ${idx + 1} de la galería`}
                                                aria-pressed={active}
                                                onClick={() =>
                                                    setSelectedPhotoUrl(url)
                                                }
                                                className={`relative size-9 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                                                    active
                                                        ? "border-primary scale-105 shadow-xs"
                                                        : "border-transparent opacity-70 hover:opacity-100"
                                                }`}
                                            >
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={url}
                                                    alt=""
                                                    className="size-full object-cover"
                                                />
                                            </button>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        aria-pressed={selectedPhotoUrl === null}
                                        onClick={() => setSelectedPhotoUrl(null)}
                                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold shrink-0 transition-colors ${
                                            selectedPhotoUrl === null
                                                ? "border-primary bg-primary/10 text-primary-text"
                                                : "border-default-200 text-default-500 hover:bg-default-100"
                                        }`}
                                    >
                                        Sin foto
                                    </button>
                                </div>
                            ) : null}

                            {/* Vista previa en vivo con foto blur + logo oficial */}
                            <div className="flex justify-center">
                                <div
                                    className={`relative overflow-hidden rounded-3xl border p-5 flex flex-col items-center justify-between text-center shadow-xl transition-all ${
                                        aspect === "story"
                                            ? "w-64 aspect-[9/16]"
                                            : "w-72 aspect-square"
                                    } ${
                                        isDark
                                            ? "bg-slate-950 border-white/15 text-white"
                                            : "bg-slate-50 border-slate-200 text-slate-900"
                                    }`}
                                >
                                    {/* Fondo con foto de galería + blur suave (se distingue claramente la foto) */}
                                    {selectedPhotoUrl ? (
                                        <>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={selectedPhotoUrl}
                                                alt=""
                                                aria-hidden="true"
                                                className="absolute inset-0 size-full object-cover scale-105 blur-[3px] pointer-events-none"
                                            />
                                            <div
                                                aria-hidden="true"
                                                className={`absolute inset-0 pointer-events-none ${
                                                    isDark
                                                        ? "bg-gradient-to-b from-slate-950/60 via-slate-950/40 to-slate-950/85"
                                                        : "bg-gradient-to-b from-white/65 via-white/45 to-sky-50/85"
                                                }`}
                                            />
                                        </>
                                    ) : (
                                        <div
                                            aria-hidden="true"
                                            className={`absolute inset-0 pointer-events-none ${
                                                isDark
                                                    ? "bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950"
                                                    : "bg-gradient-to-br from-white via-slate-50 to-sky-100"
                                            }`}
                                        />
                                    )}

                                    {/* Logo oficial arriba */}
                                    <div className="relative z-10 flex flex-col items-center gap-2">
                                        <AppLogo height={22} />
                                        <span
                                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[9px] font-extrabold tracking-wider uppercase backdrop-blur-xs ${
                                                isDark
                                                    ? "border-sky-400/45 bg-sky-400/25 text-sky-200"
                                                    : "border-sky-700/25 bg-white/75 text-sky-800"
                                            }`}
                                        >
                                            {role === "musician"
                                                ? isCompleted
                                                    ? "Show completado"
                                                    : "¡Nueva fecha confirmada!"
                                                : "Música en vivo confirmada"}
                                        </span>
                                    </div>

                                    {/* Contenido central con tipografía editorial llamativa */}
                                    <div className="relative z-10 flex flex-col items-center gap-1 my-auto px-1 w-full">
                                        <p className="text-lg sm:text-xl font-black tracking-tight leading-tight drop-shadow-sm">
                                            {musicianName}
                                        </p>
                                        <p
                                            className={`text-[10px] font-semibold ${
                                                isDark
                                                    ? "text-slate-100/90"
                                                    : "text-slate-800"
                                            }`}
                                        >
                                            {role === "musician"
                                                ? isCompleted
                                                    ? "Gracias por confiar en nuestra música en vivo"
                                                    : "Llevando nuestra música en vivo a"
                                                : "Celebrando con música en vivo en nuestro"}
                                        </p>
                                        <div className="flex flex-col items-center mt-0.5">
                                            <p
                                                className={`font-serif italic text-2xl sm:text-[1.7rem] font-extrabold tracking-wide leading-tight bg-clip-text text-transparent drop-shadow-xs ${
                                                    isDark
                                                        ? "bg-gradient-to-r from-sky-300 via-cyan-300 to-teal-300"
                                                        : "bg-gradient-to-r from-sky-700 via-cyan-700 to-teal-700"
                                                }`}
                                            >
                                                {eventType}
                                            </p>
                                            <span
                                                aria-hidden="true"
                                                className={`mt-1 h-[2px] w-12 rounded-full ${
                                                    isDark
                                                        ? "bg-sky-400/60"
                                                        : "bg-sky-600/50"
                                                }`}
                                            />
                                        </div>

                                        <div
                                            className={`mt-2.5 w-full rounded-2xl border px-3 py-2 text-xs backdrop-blur-md shadow-xs ${
                                                isDark
                                                    ? "border-white/20 bg-slate-950/60 text-slate-100"
                                                    : "border-slate-900/10 bg-white/85 text-slate-900"
                                            }`}
                                        >
                                            <p className="font-bold">
                                                {formattedDate}
                                            </p>
                                            <p className="text-[11px] opacity-85 mt-0.5">
                                                {formattedTime} hrs · {cityLabel}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Pie con «Reserva tu fecha en» arriba y link en cápsula destacada debajo */}
                                    <div className="relative z-10 flex flex-col items-center gap-1 w-full">
                                        <span className="text-[9px] font-bold uppercase tracking-widest opacity-85">
                                            {role === "musician"
                                                ? "Reserva tu fecha en"
                                                : "Contrata música en vivo en"}
                                        </span>
                                        <span
                                            className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-[10px] font-extrabold tracking-tight max-w-full truncate shadow-xs ${
                                                isDark
                                                    ? "bg-sky-400/25 border border-sky-400/50 text-sky-100"
                                                    : "bg-slate-900 text-white"
                                            }`}
                                        >
                                            {shortProfileUrl}
                                        </span>
                                        <span className="text-[9px] opacity-80">
                                            Contrato digital · Pago protegido
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </ModalBody>

                        <ModalFooter className="flex flex-wrap items-center justify-between gap-2">
                            <Button
                                variant="light"
                                radius="full"
                                size="sm"
                                className="font-medium text-default-600"
                                onPress={onClose}
                            >
                                Cerrar
                            </Button>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="bordered"
                                    radius="full"
                                    size="sm"
                                    isLoading={isSharing}
                                    onPress={() =>
                                        void handleDownloadOrShare("download")
                                    }
                                    startContent={
                                        <Icon
                                            icon="material-symbols:download"
                                            width={17}
                                        />
                                    }
                                    className="font-semibold"
                                >
                                    Descargar PNG
                                </Button>
                                <Button
                                    color="primary"
                                    radius="full"
                                    size="sm"
                                    isLoading={isSharing}
                                    onPress={() =>
                                        void handleDownloadOrShare("share")
                                    }
                                    startContent={
                                        <Icon
                                            icon="material-symbols:ios-share"
                                            width={17}
                                        />
                                    }
                                    className="font-bold"
                                >
                                    Compartir ahora
                                </Button>
                            </div>
                        </ModalFooter>
                    </>
                )}
            </ModalContent>
        </Modal>
    );
}
