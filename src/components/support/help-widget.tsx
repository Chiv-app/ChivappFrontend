"use client";

import { ModalCloseButton } from "@/components/ui/modal-close-button";
import {
    type CSSProperties,
    type PointerEvent as ReactPointerEvent,
    useEffect,
    useEffectEvent,
    useRef,
    useState,
} from "react";
import { usePathname } from "next/navigation";
import {
    Accordion,
    AccordionItem,
    Button,
    Chip,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Textarea,
    addToast,
    useDisclosure,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { useAuth } from "@/contexts/auth-context";
import { ApiError } from "@/lib/api";
import { createSupportTicket, getMySupportTickets } from "@/lib/support";
import type { SupportTicketOut, SupportTicketStatus } from "@/types/api";
import { isScrollRevealRoute } from "@/lib/scroll-reveal-routes";

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
    open: "Recibido",
    in_progress: "En revisión",
    resolved: "Resuelto",
};

const STATUS_COLOR: Record<SupportTicketStatus, "warning" | "primary" | "success"> = {
    open: "warning",
    in_progress: "primary",
    resolved: "success",
};

type SnapEdge = "left" | "right" | "top" | "bottom";

interface EdgeSnapPosition {
    edge: SnapEdge;
    offsetPercent: number;
}

/** Lo emite el menú de la cuenta para abrir la ayuda. */
export const OPEN_HELP_EVENT = "chivapp:open-help";

const STORAGE_KEY = "chivapp_help_widget_edge_v1";
const BUTTON_SIZE = 48;
const EDGE_MARGIN = 16;
const TOP_SAFE_INSET = 72;
const BOTTOM_SAFE_INSET = 24;

function clamp(val: number, min: number, max: number): number {
    return Math.min(Math.max(val, min), max);
}

function readStoredEdgePosition(): EdgeSnapPosition | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<EdgeSnapPosition>;
        if (
            (parsed.edge === "left" ||
                parsed.edge === "right" ||
                parsed.edge === "top" ||
                parsed.edge === "bottom") &&
            typeof parsed.offsetPercent === "number" &&
            Number.isFinite(parsed.offsetPercent)
        ) {
            return {
                edge: parsed.edge,
                offsetPercent: clamp(parsed.offsetPercent, 8, 92),
            };
        }
    } catch {
        // Ignore storage read errors
    }
    return null;
}

export default function HelpWidget() {
    const { user } = useAuth();
    const pathname = usePathname();
    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [message, setMessage] = useState("");
    const [guestName, setGuestName] = useState("");
    const [guestEmail, setGuestEmail] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [myTickets, setMyTickets] = useState<SupportTicketOut[] | null>(null);
    const [snapPos, setSnapPos] = useState<EdgeSnapPosition | null>(() =>
        readStoredEdgePosition(),
    );
    const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(
        null,
    );

    const dragStateRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        originLeft: number;
        originTop: number;
        moved: boolean;
    } | null>(null);
    const suppressNextClickRef = useRef(false);

    function handlePointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        dragStateRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            originLeft: rect.left,
            originTop: rect.top,
            moved: false,
        };
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
            // Ignore pointer capture errors in synthetic test environments
        }
    }

    function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
        const state = dragStateRef.current;
        if (!state || state.pointerId !== e.pointerId) return;

        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        if (!state.moved && Math.hypot(dx, dy) < 6) {
            return;
        }
        state.moved = true;

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const nextX = clamp(
            state.originLeft + dx,
            EDGE_MARGIN,
            Math.max(EDGE_MARGIN, vw - BUTTON_SIZE - EDGE_MARGIN),
        );
        const nextY = clamp(
            state.originTop + dy,
            TOP_SAFE_INSET,
            Math.max(TOP_SAFE_INSET, vh - BUTTON_SIZE - BOTTOM_SAFE_INSET),
        );
        setDragCoords({ x: nextX, y: nextY });
    }

    function finishDrag(e: ReactPointerEvent<HTMLButtonElement>) {
        const state = dragStateRef.current;
        if (!state || state.pointerId !== e.pointerId) return;
        dragStateRef.current = null;
        try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
            }
        } catch {
            // Ignore pointer capture errors
        }

        if (!state.moved) {
            setDragCoords(null);
            return;
        }

        suppressNextClickRef.current = true;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const finalX = clamp(
            state.originLeft + (e.clientX - state.startX),
            EDGE_MARGIN,
            Math.max(EDGE_MARGIN, vw - BUTTON_SIZE - EDGE_MARGIN),
        );
        const finalY = clamp(
            state.originTop + (e.clientY - state.startY),
            TOP_SAFE_INSET,
            Math.max(TOP_SAFE_INSET, vh - BUTTON_SIZE - BOTTOM_SAFE_INSET),
        );

        const centerX = finalX + BUTTON_SIZE / 2;
        const centerY = finalY + BUTTON_SIZE / 2;

        const distances: Array<{ edge: SnapEdge; dist: number }> = [
            { edge: "left", dist: centerX },
            { edge: "right", dist: vw - centerX },
            { edge: "top", dist: Math.max(0, centerY - TOP_SAFE_INSET) },
            { edge: "bottom", dist: vh - centerY },
        ];
        distances.sort((a, b) => a.dist - b.dist);
        const nearestEdge = distances[0].edge;

        const offsetPercent =
            nearestEdge === "left" || nearestEdge === "right"
                ? clamp(Math.round((centerY / Math.max(1, vh)) * 100), 10, 88)
                : clamp(Math.round((centerX / Math.max(1, vw)) * 100), 8, 92);

        const nextSnap: EdgeSnapPosition = {
            edge: nearestEdge,
            offsetPercent,
        };
        setSnapPos(nextSnap);
        setDragCoords(null);
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSnap));
        } catch {
            // Ignore storage errors
        }
    }

    function resetForm() {
        setMessage("");
        setGuestName("");
        setGuestEmail("");
    }

    async function loadMyTickets() {
        if (!user) return;
        try {
            const tickets = await getMySupportTickets();
            setMyTickets(tickets);
        } catch {
            setMyTickets(null);
        }
    }

    async function handleSubmit() {
        if (!message.trim()) return;
        if (!user && (!guestName.trim() || !guestEmail.trim())) return;

        setIsSubmitting(true);
        try {
            await createSupportTicket({
                message: message.trim(),
                guest_name: user ? undefined : guestName.trim(),
                guest_email: user ? undefined : guestEmail.trim(),
                page_path: pathname,
            });
            addToast({
                title: "Comentario enviado",
                description: "Nuestro equipo lo revisará pronto.",
                color: "success",
            });
            resetForm();
            void loadMyTickets();
        } catch (error) {
            addToast({
                title: "No se pudo enviar",
                description:
                    error instanceof ApiError ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setIsSubmitting(false);
        }
    }

    // En los paneles, en pantallas chicas, el botón flotante taparía montos y estados: se abre desde el menú de la cuenta.
    const isPanel = /^\/(musician|contractor|admin)(\/|$)/.test(pathname) && !pathname.includes("/onboarding");

    const openHelp = useEffectEvent(() => {
        onOpen();
        void loadMyTickets();
    });
    useEffect(() => {
        window.addEventListener(OPEN_HELP_EVENT, openHelp);
        return () => window.removeEventListener(OPEN_HELP_EVENT, openHelp);
    }, []);

    const canSubmit =
        message.trim().length >= 5 &&
        (!!user || (guestName.trim() && guestEmail.trim()));

    const hasBottomStickyBar =
        isScrollRevealRoute(pathname) ||
        /^\/musicians\/[^/]+/.test(pathname) ||
        pathname.startsWith("/musician/onboarding") ||
        pathname.startsWith("/contractor/onboarding") ||
        pathname.startsWith("/musician/profile") ||
        pathname.startsWith("/contractor/profile") ||
        pathname.startsWith("/musician/earnings") ||
        pathname.startsWith("/musician/assistant") ||
        pathname.startsWith("/musician/reports") ||
        pathname.startsWith("/p/") ||
        pathname.startsWith("/pay/");

    const dynamicStyle: CSSProperties | undefined = dragCoords
        ? ({
              "--help-drag-x": `${dragCoords.x}px`,
              "--help-drag-y": `${dragCoords.y}px`,
          } as CSSProperties)
        : snapPos
          ? ({
                "--help-snap-offset": `${snapPos.offsetPercent}%`,
            } as CSSProperties)
          : undefined;

    const positionClass = dragCoords
        ? "left-[var(--help-drag-x)] top-[var(--help-drag-y)] cursor-grabbing scale-105"
        : snapPos
          ? snapPos.edge === "left"
              ? "left-3 sm:left-4 top-[var(--help-snap-offset)] -translate-y-1/2 transition-all duration-200 cursor-grab"
              : snapPos.edge === "right"
                ? "right-3 sm:right-4 top-[var(--help-snap-offset)] -translate-y-1/2 transition-all duration-200 cursor-grab"
                : snapPos.edge === "top"
                  ? "top-[4.5rem] left-[var(--help-snap-offset)] -translate-x-1/2 transition-all duration-200 cursor-grab"
                  : "bottom-[calc(var(--bottom-nav-h,0px)+var(--cookie-h,0px)+env(safe-area-inset-bottom,0px)+1rem)] left-[var(--help-snap-offset)] -translate-x-1/2 transition-all duration-200 cursor-grab"
          : hasBottomStickyBar
            ? "right-4 sm:right-6 bottom-[calc(var(--bottom-nav-h,0px)+var(--cookie-h,0px)+env(safe-area-inset-bottom,0px)+7.25rem)] sm:bottom-[calc(var(--cookie-h,0px)+7rem)] lg:bottom-[calc(var(--cookie-h,0px)+5.5rem)] transition-all duration-200 cursor-grab"
            : "right-4 sm:right-6 bottom-[calc(var(--bottom-nav-h,0px)+var(--cookie-h,0px)+env(safe-area-inset-bottom,0px)+1.25rem)] lg:bottom-[calc(var(--cookie-h,0px)+1.5rem)] transition-all duration-200 cursor-grab";

    return (
        <>
            <button
                type="button"
                style={dynamicStyle}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onClick={() => {
                    if (suppressNextClickRef.current) {
                        suppressNextClickRef.current = false;
                        return;
                    }
                    onOpen();
                    void loadMyTickets();
                }}
                aria-label="Ayuda y comentarios"
                className={`fixed z-40 ${isPanel ? "hidden lg:flex" : "flex"} items-center justify-center size-12 rounded-full border border-default-200/70 bg-content1/90 backdrop-blur-md shadow-elevated text-default-600 hover:text-primary-text hover:border-primary/40 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${positionClass}`}
            >
                <Icon
                    icon="material-symbols:support-agent"
                    width={24}
                    height={24}
                    aria-hidden="true"
                />
            </button>

            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={isOpen}
                onOpenChange={onOpenChange}
                placement="bottom-center" scrollBehavior="inside"
                backdrop="blur"
                classNames={{
                    base: "border border-default-200/80 bg-content1 shadow-2xl rounded-3xl",
                    header: "pt-6 px-6 pb-2",
                    body: "px-6 py-2",
                    footer: "pb-6 px-6 pt-2",
                }}
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-1">
                                Ayuda y comentarios
                            </ModalHeader>
                            <ModalBody>
                                <p className="text-sm text-default-500">
                                    Cuéntanos tu duda, sugerencia o problema. Un
                                    administrador lo revisará y te responderá.
                                </p>

                                {user ? (
                                    <p className="text-xs text-default-400">
                                        Enviarás esto como{" "}
                                        <strong>{user.fullname || user.email}</strong> ({user.email}).
                                    </p>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        <Input
                                            label="Nombre"
                                            variant="bordered"
                                            value={guestName}
                                            onValueChange={setGuestName}
                                            isRequired
                                        />
                                        <Input
                                            label="Correo electrónico"
                                            type="email"
                                            variant="bordered"
                                            value={guestEmail}
                                            onValueChange={setGuestEmail}
                                            isRequired
                                        />
                                    </div>
                                )}

                                <Textarea
                                    label="Mensaje"
                                    placeholder="Escribe tu comentario..."
                                    variant="bordered"
                                    minRows={4}
                                    value={message}
                                    onValueChange={setMessage}
                                    isRequired
                                />

                                {user && myTickets && myTickets.length > 0 ? (
                                    <Accordion variant="bordered" className="mt-2">
                                        <AccordionItem
                                            key="history"
                                            aria-label="Tus consultas anteriores"
                                            title={`Tus consultas anteriores (${myTickets.length})`}
                                        >
                                            <div className="flex flex-col gap-3 pb-2">
                                                {myTickets.map((ticket) => (
                                                    <div
                                                        key={ticket.id}
                                                        className="rounded-2xl border border-default-200/70 p-3"
                                                    >
                                                        <div className="flex items-center justify-between gap-2 mb-1">
                                                            <Chip
                                                                size="sm"
                                                                color={STATUS_COLOR[ticket.status]}
                                                                variant="flat"
                                                            >
                                                                {STATUS_LABEL[ticket.status]}
                                                            </Chip>
                                                        </div>
                                                        <p className="text-sm text-foreground line-clamp-2">
                                                            {ticket.message}
                                                        </p>
                                                        {ticket.admin_response ? (
                                                            <p className="text-sm text-default-500 mt-2 border-t border-default-200/70 pt-2">
                                                                <strong>Respuesta:</strong>{" "}
                                                                {ticket.admin_response}
                                                            </p>
                                                        ) : null}
                                                    </div>
                                                ))}
                                            </div>
                                        </AccordionItem>
                                    </Accordion>
                                ) : null}
                            </ModalBody>
                            <ModalFooter>
                                <Button variant="light" onPress={onClose}>
                                    Cerrar
                                </Button>
                                <Button
                                    color="primary"
                                    isLoading={isSubmitting}
                                    isDisabled={!canSubmit}
                                    onPress={handleSubmit}
                                >
                                    Enviar
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </>
    );
}

