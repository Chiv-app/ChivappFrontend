"use client";

import {
    Modal,
    ModalBody,
    ModalContent,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AppLogo from "@/components/layout/app-logo";
import LoginForm from "@/components/auth/login-form";
import RegisterForm from "@/components/auth/register-form";
import type { UserRole } from "@/types/api";

export type AuthModalMode = "login" | "register";

type Props = {
    isOpen: boolean;
    mode: AuthModalMode;
    redirect?: string | null;
    oauthError?: string | null;
    defaultRole?: UserRole;
    onOpenChange: (open: boolean) => void;
    onSwitchMode: (mode: AuthModalMode) => void;
    onAuthenticated: (destination: string) => void;
};

function RotatingText() {
    return <span className="inline-block text-cyan-400">perfecta</span>;
}

export default function AuthModal({
    isOpen,
    mode,
    redirect,
    oauthError,
    defaultRole,
    onOpenChange,
    onSwitchMode,
    onAuthenticated,
}: Props) {
    const isLogin = mode === "login";

    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="5xl"
            backdrop="blur"
            scrollBehavior="inside"
            placement="center"
            hideCloseButton
            classNames={{
                base: "mx-2 sm:mx-auto max-w-[calc(100vw-1rem)] sm:max-w-[960px] rounded-[2rem] sm:rounded-[2.25rem] border-0 outline-none ring-0 shadow-2xl bg-transparent max-h-[calc(100dvh-2rem)] sm:max-h-[92dvh] overflow-hidden",
                wrapper: "items-end sm:items-center",
                body: "p-0 overflow-y-auto",
                header: "hidden",
            }}
        >
            <ModalContent>
                {(onClose) => (
                    <ModalBody className="p-0">
                        <div className="flex flex-col sm:flex-row w-full min-h-[580px] rounded-[2rem] sm:rounded-[2.25rem] overflow-hidden bg-content1">
                            {/* Left Column (Brand/Info) */}
                            <div className="hidden sm:flex flex-col justify-between w-[420px] shrink-0 bg-[#0B1221] text-white p-10 relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-br from-[#0e2240] via-[#0B1221] to-[#070c17] opacity-80 pointer-events-none" />

                                <div className="relative z-10 flex-1 flex flex-col justify-center">
                                    <AppLogo height={30} className="mb-8 self-start" color="white" priority />

                                    <h2 className="text-[2.65rem] font-extrabold leading-[1.12] mb-5 text-white tracking-tight flex flex-col gap-1">
                                        <span>Encuentra la</span>
                                        <span>música</span>
                                        <RotatingText />
                                        <span>para tu evento</span>
                                    </h2>

                                    <p className="text-[0.95rem] text-white/75 leading-relaxed font-medium max-w-[34ch]">
                                        Conecta de inmediato con agrupaciones y solistas verificados, cotizaciones claras y pago protegido.
                                    </p>
                                </div>

                                <div className="relative z-10 mt-10 bg-[#131F33]/90 border border-white/10 rounded-2xl p-4 backdrop-blur-md">
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85">
                                            <Icon icon="lucide:shield-check" className="text-cyan-400 text-base shrink-0" />
                                            Integraciones oficiales
                                        </span>
                                        <span className="text-[11px] font-bold text-cyan-400 bg-cyan-400/10 border border-cyan-400/20 px-2 py-0.5 rounded-full">
                                            100% seguro
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.06] py-2 px-2.5">
                                            <Icon icon="thesvg-color:mercado-pago" height={18} />
                                            <span className="text-[11px] font-medium text-white/75 truncate">Mercado Pago</span>
                                        </div>
                                        <div className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.06] py-2 px-2.5">
                                            <Icon icon="logos:google-calendar" height={16} />
                                            <span className="text-[11px] font-medium text-white/75 truncate">Calendar</span>
                                        </div>
                                        <div className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] border border-white/[0.06] py-2 px-2.5">
                                            <Icon icon="logos:whatsapp-icon" height={17} />
                                            <span className="text-[11px] font-medium text-white/75 truncate">WhatsApp</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column (Form) */}
                            <div className="flex-1 flex flex-col justify-center p-6 sm:p-10 relative bg-content1">
                                <button
                                    type="button"
                                    aria-label="Cerrar"
                                    onClick={onClose}
                                    className="absolute top-4 right-4 size-10 flex items-center justify-center text-default-500 hover:text-foreground hover:bg-default-100 rounded-full transition-colors"
                                >
                                    <Icon icon="lucide:x" width={20} />
                                </button>

                                <div className="w-full max-w-[380px] mx-auto pt-4 sm:pt-0">
                                    <div className="flex items-start justify-between gap-3 mb-6">
                                        <div className="min-w-0">
                                            <h3 className="text-2xl font-extrabold tracking-tight text-foreground leading-tight">
                                                {isLogin ? "Iniciar sesión" : "Crear cuenta"}
                                            </h3>
                                            <p className="text-sm text-default-500 mt-1">
                                                {isLogin ? "Accede a tu cuenta de Chivapp" : "Comienza gratis en menos de un minuto."}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onSwitchMode(isLogin ? "register" : "login")}
                                            className="mt-0.5 inline-flex items-center justify-center text-xs font-bold text-primary-text bg-primary/10 hover:bg-primary/15 border border-primary/20 px-3.5 py-2 rounded-xl transition-colors shrink-0"
                                        >
                                            {isLogin ? "Crear cuenta" : "Iniciar sesión"}
                                        </button>
                                    </div>

                                    {isLogin ? (
                                        <LoginForm
                                            key="login"
                                            redirect={redirect}
                                            oauthError={oauthError}
                                            onSuccess={onAuthenticated}
                                            onSwitchToRegister={() => onSwitchMode("register")}
                                        />
                                    ) : (
                                        <RegisterForm
                                            key={`register-${defaultRole ?? "none"}`}
                                            redirect={redirect}
                                            oauthError={oauthError}
                                            defaultRole={defaultRole}
                                            onSuccess={onAuthenticated}
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                    </ModalBody>
                )}
            </ModalContent>
        </Modal>
    );
}
