"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
    Button,
    Card,
    CardBody,
    CardHeader,
    Input,
    Radio,
    RadioGroup,
    addToast,
} from "@heroui/react";
import {
    ONBOARDING_REDIRECT_STORAGE_KEY,
    ONBOARDING_ROLE_STORAGE_KEY,
} from "@/components/auth/register-onboarding";
import { useAuth } from "@/contexts/auth-context";
import { buildAuthModalUrl } from "@/contexts/auth-modal-context";
import { ApiError } from "@/lib/api";
import { completeOAuthRegistration, getOAuthPending } from "@/lib/auth";
import { getPostLoginPath } from "@/lib/profiles";
import { UI } from "@/lib/ui-classes";
import type { UserRole } from "@/types/api";

/** Adónde iba la persona antes de entrar con Google o Facebook. Solo rutas de esta web. */
function pendingRedirect(): string | null {
    let target: string | null = null;
    try {
        target = window.sessionStorage.getItem(ONBOARDING_REDIRECT_STORAGE_KEY);
    } catch {
        // Sin almacenamiento queda la dirección.
    }
    target ??= new URLSearchParams(window.location.search).get("redirect");
    return target && target.startsWith("/") && !target.startsWith("//") ? target : null;
}

export default function CompleteRolePage() {
    const router = useRouter();
    const { refresh } = useAuth();
    const [fullname, setFullname] = useState("");
    const [email, setEmail] = useState<string | null>(null);
    const [provider, setProvider] = useState("");
    const [phone, setPhone] = useState("");
    const [role, setRole] = useState<Extract<UserRole, "musician" | "contractor">>(
        "contractor",
    );
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const initStartedRef = useRef(false);

    useEffect(() => {
        if (initStartedRef.current) return;
        initStartedRef.current = true;
        void (async () => {
            try {
                const pending = await getOAuthPending();
                setFullname(pending.fullname);
                setEmail(pending.email);
                setProvider(pending.provider);

                // Si el usuario ya eligió su rol (en /register o al pedir cotización) antes de OAuth,
                // completamos el registro automáticamente y redirigimos al destino esperado.
                let preselectedRole: string | null = null;
                let savedRedirect: string | null = null;
                let skipOnboarding = false;
                try {
                    preselectedRole = window.sessionStorage.getItem(ONBOARDING_ROLE_STORAGE_KEY);
                    savedRedirect = window.sessionStorage.getItem(ONBOARDING_REDIRECT_STORAGE_KEY);
                    skipOnboarding = window.sessionStorage.getItem("chivapp:oauth_skip_onboarding") === "1";
                } catch {
                    // ignore
                }
                if (!savedRedirect) {
                    const urlRedirect = new URLSearchParams(window.location.search).get("redirect");
                    if (urlRedirect && urlRedirect.startsWith("/") && !urlRedirect.startsWith("//")) {
                        savedRedirect = urlRedirect;
                    }
                }
                if (preselectedRole === "musician" || preselectedRole === "contractor") {
                    try {
                        const user = await completeOAuthRegistration({
                            role: preselectedRole,
                            phone: null,
                        });
                        try {
                            window.sessionStorage.removeItem(ONBOARDING_ROLE_STORAGE_KEY);
                            window.sessionStorage.removeItem(ONBOARDING_REDIRECT_STORAGE_KEY);
                            window.sessionStorage.removeItem("chivapp:oauth_skip_onboarding");
                        } catch {
                            // ignore
                        }
                        await refresh();
                        if (
                            skipOnboarding &&
                            user.role === "contractor" &&
                            savedRedirect &&
                            savedRedirect.startsWith("/") &&
                            !savedRedirect.startsWith("//")
                        ) {
                            router.replace(savedRedirect);
                            router.refresh();
                            return;
                        }
                        const params = new URLSearchParams({
                            step: "profile",
                            role: user.role,
                        });
                        if (savedRedirect) params.set("redirect", savedRedirect);
                        router.replace(`/register?${params.toString()}`);
                        router.refresh();
                        return;
                    } catch (err) {
                        setRole(preselectedRole);
                        addToast({
                            title: "No se pudo completar el registro",
                            description:
                                err instanceof ApiError
                                    ? err.message
                                    : "Intenta continuar manualmente.",
                            color: "danger",
                        });
                        return;
                    }
                }
            } catch {
                router.replace(
                    buildAuthModalUrl("login", { oauthError: "pending_expired" }),
                );
                return;
            } finally {
                setLoading(false);
            }
        })();
    }, [router, refresh]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const user = await completeOAuthRegistration({
                role,
                phone: phone.trim() || null,
            });
            await refresh();
            addToast({
                title: "Cuenta lista",
                description: "Completa tu perfil para empezar a usar Chivapp.",
                color: "success",
            });
            // Músico o contratante recién creado pasa al Paso 3 unificado en /register.
            if (user.role === "musician" || user.role === "contractor") {
                const params = new URLSearchParams({
                    step: "profile",
                    role: user.role,
                });
                const target = pendingRedirect();
                if (target) params.set("redirect", target);
                router.replace(`/register?${params.toString()}`);
            } else {
                router.replace(getPostLoginPath(user.role, user.is_verified, user.is_ensemble_member));
            }
            router.refresh();
        } catch (error) {
            addToast({
                title: "No se pudo completar el registro",
                description:
                    error instanceof ApiError
                        ? error.message
                        : "Intenta iniciar sesión social de nuevo.",
                color: "danger",
            });
            setIsSubmitting(false);
        }
    }

    if (loading) {
        return (
            <div className="w-full max-w-md h-80 rounded-4xl bg-content1 border border-default-200 animate-pulse" />
        );
    }

    return (
        <Card className="w-full max-w-md border border-default-200/70 shadow-elevated">
            <CardHeader className="flex flex-col items-start gap-1 px-6 pt-6">
                <h1 className="text-2xl font-bold text-foreground tracking-tight">
                    Elige tu rol
                </h1>
                <p className="text-sm text-default-500">
                    Continúas con {provider || "tu cuenta social"}
                    {email ? ` (${email})` : ""}.
                </p>
            </CardHeader>
            <CardBody className="gap-4 px-6 pb-6">
                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <Input
                        label="Nombre"
                        value={fullname}
                        isReadOnly
                        variant="bordered"
                        classNames={UI.authInput}
                    />
                    <RadioGroup
                        label="¿Cómo usarás Chivapp?"
                        value={role}
                        onValueChange={(value) =>
                            setRole(value as "musician" | "contractor")
                        }
                    >
                        <Radio value="contractor">Quiero contratar músicos</Radio>
                        <Radio value="musician">Soy músico / agrupación</Radio>
                    </RadioGroup>
                    <Input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        label="Teléfono (opcional)"
                        value={phone}
                        onValueChange={setPhone}
                        variant="bordered"
                        classNames={UI.authInput}
                    />
                    <Button
                        type="submit"
                        color="primary"
                        radius="lg"
                        className="font-semibold"
                        isLoading={isSubmitting}
                    >
                        Continuar
                    </Button>
                </form>
            </CardBody>
        </Card>
    );
}
