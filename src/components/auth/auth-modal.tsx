"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Modal,
    ModalBody,
    ModalContent,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AppLogo from "@/components/layout/app-logo";
import LoginForm from "@/components/auth/login-form";

export type AuthModalMode = "login" | "register";

type Props = {
    isOpen: boolean;
    redirect?: string | null;
    oauthError?: string | null;
    onOpenChange: (open: boolean) => void;
    onGoToRegister: () => void;
    onAuthenticated: (destination: string) => void;
};

const AUTH_HEADLINES: Array<{
    lines: string[];
    highlight: string;
    tail: string;
}> = [
    {
        lines: ["Encuentra la música"],
        highlight: "perfecta",
        tail: "para tu evento",
    },
    {
        lines: ["Contrata músicos"],
        highlight: "verificados",
        tail: "en todo el Perú",
    },
    {
        lines: ["Bandas, mariachis"],
        highlight: "y DJs en vivo",
        tail: "con pago protegido",
    },
    {
        lines: ["Cotiza en minutos"],
        highlight: "y asegura tu show",
        tail: "con contrato digital",
    },
];

function RotatingAuthHeadline() {
    const prefersReducedMotion = useReducedMotion();
    const [index, setIndex] = useState(0);

    useEffect(() => {
        if (prefersReducedMotion) return;
        const interval = window.setInterval(() => {
            setIndex((prev) => (prev + 1) % AUTH_HEADLINES.length);
        }, 3800);
        return () => window.clearInterval(interval);
    }, [prefersReducedMotion]);

    const current = AUTH_HEADLINES[index];

    return (
        <div className="h-[144px] flex items-center mb-4 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
                <motion.h2
                    key={index}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="text-[1.95rem] lg:text-[2.15rem] font-extrabold leading-[1.14] text-white tracking-tight flex flex-col gap-0.5"
                >
                    {current.lines.map((line) => (
                        <span key={line}>{line}</span>
                    ))}
                    <span className="inline-block text-cyan-400">
                        {current.highlight}
                    </span>
                    <span>{current.tail}</span>
                </motion.h2>
            </AnimatePresence>
        </div>
    );
}

export default function AuthModal({
    isOpen,
    redirect,
    oauthError,
    onOpenChange,
    onGoToRegister,
    onAuthenticated,
}: Props) {
    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="4xl"
            backdrop="blur"
            scrollBehavior="inside"
            placement="center"
            hideCloseButton
            classNames={{
                base: "mx-3 sm:mx-auto my-3 sm:my-auto w-full max-w-[calc(100vw-1.5rem)] sm:max-w-[900px] rounded-3xl sm:rounded-[2.25rem] border border-default-200/70 outline-none ring-0 shadow-2xl bg-content1 max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh] flex flex-col overflow-hidden",
                wrapper: "items-center justify-center p-0 overflow-hidden",
                body: "p-0 flex-1 min-h-0 overflow-y-auto overscroll-contain",
                header: "hidden",
            }}
        >
            <ModalContent>
                {(onClose) => (
                    <ModalBody className="p-0">
                        <div className="flex flex-col md:flex-row w-full md:min-h-[540px] bg-content1">
                            {/* Left Column (Brand/Info — Desktop) */}
                            <div className="hidden md:flex flex-col justify-between md:w-[320px] lg:w-[390px] shrink-0 bg-[#0B1221] text-white p-8 lg:p-10 relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-br from-[#0e2240] via-[#0B1221] to-[#070c17] opacity-80 pointer-events-none" />

                                <div className="relative z-10 flex-1 flex flex-col justify-center">
                                    <AppLogo height={30} className="mb-8 self-start" color="white" priority />

                                    <RotatingAuthHeadline />

                                    <p className="text-sm text-white/75 leading-relaxed font-medium max-w-[34ch]">
                                        Conecta de inmediato con agrupaciones y solistas verificados, cotizaciones claras y pago protegido.
                                    </p>
                                </div>

                                <div className="relative z-10 mt-8 border-t border-white/10 pt-5">
                                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                                        {[
                                            { icon: "thesvg-color:mercado-pago", label: "Mercado Pago", height: 18 },
                                            { icon: "logos:google-calendar", label: "Calendar", height: 17 },
                                            { icon: "logos:whatsapp-icon", label: "WhatsApp", height: 18 },
                                        ].map((item) => (
                                            <div key={item.label} className="inline-flex items-center gap-2 text-white/75">
                                                <Icon
                                                    icon={item.icon}
                                                    height={item.height}
                                                    role="img"
                                                    aria-hidden="true"
                                                />
                                                <span className="text-xs font-medium tracking-tight text-white/75">
                                                    {item.label}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Right Column (Login Form) */}
                            <div className="flex-1 flex flex-col justify-center px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-9 bg-content1">
                                <div className="w-full max-w-[380px] mx-auto">
                                    {/* Cabecera sin superposición: título a la izquierda y botón cerrar en su propia columna */}
                                    <div className="flex items-start justify-between gap-3 mb-6">
                                        <div className="min-w-0">
                                            <div className="md:hidden mb-3">
                                                <AppLogo height={24} />
                                            </div>
                                            <h3 className="text-2xl font-extrabold tracking-tight text-foreground leading-tight">
                                                Iniciar sesión
                                            </h3>
                                            <p className="text-sm text-default-500 mt-1">
                                                Accede a tu cuenta de Chivapp
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            aria-label="Cerrar"
                                            onClick={onClose}
                                            className="size-10 -mr-1 -mt-1 shrink-0 flex items-center justify-center text-default-500 hover:text-foreground hover:bg-default-100 rounded-full transition-colors"
                                        >
                                            <Icon icon="lucide:x" width={20} />
                                        </button>
                                    </div>

                                    <LoginForm
                                        key="login"
                                        redirect={redirect}
                                        oauthError={oauthError}
                                        onSuccess={onAuthenticated}
                                        onSwitchToRegister={onGoToRegister}
                                    />

                                    <div className="mt-6 pt-4 border-t border-default-200/70 text-center">
                                        <p className="text-sm text-default-500">
                                            ¿Nuevo en Chivapp?{" "}
                                            <button
                                                type="button"
                                                onClick={onGoToRegister}
                                                className="font-bold text-primary-text hover:underline underline-offset-2"
                                            >
                                                Crear cuenta gratis
                                            </button>
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </ModalBody>
                )}
            </ModalContent>
        </Modal>
    );
}
