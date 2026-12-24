"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, Divider, Input, addToast, Form } from "@heroui/react";
import { Icon } from "@iconify/react";
import { PasswordInput } from "@/components/auth/password-input";
import SocialAuthButtons from "@/components/auth/social-auth-buttons";
import { useAuth } from "@/contexts/auth-context";
import { ApiError } from "@/lib/api";
import { isEmailTakenError } from "@/lib/auth-errors";
import { resolveAuthRedirect } from "@/lib/profiles";
import { UI } from "@/lib/ui-classes";
import { loginStepOne, resendVerificationEmail } from "@/lib/auth";

type Props = {
    redirect?: string | null;
    oauthError?: string | null;
    oauthProvider?: string | null;
    onSuccess?: (destination: string) => void;
    onSwitchToRegister?: () => void;
};

type Step = "email" | "password" | "otp";

/** El servidor no envía otro código antes de un minuto. */
const OTP_COOLDOWN_SECONDS = 60;

export default function LoginForm({
    redirect = "/",
    oauthError,
    oauthProvider,
    onSuccess,
    onSwitchToRegister,
}: Props) {
    const { login, loginWithOtp } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const resolvedProvider = (oauthProvider ?? searchParams.get("oauth_provider") ?? "").toLowerCase();
    const providerLabel =
        resolvedProvider === "facebook"
            ? "Facebook"
            : resolvedProvider === "google"
              ? "Google"
              : "tu cuenta social";

    const [step, setStep] = useState<Step>("email");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [otp, setOtp] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [unverifiedEmailError, setUnverifiedEmailError] = useState(false);
    const [isResendingVerification, setIsResendingVerification] = useState(false);
    const [inlineError, setInlineError] = useState<string | null>(null);
    const [otpCooldown, setOtpCooldown] = useState(0);
    const [isResendingOtp, setIsResendingOtp] = useState(false);

    useEffect(() => {
        if (otpCooldown <= 0) return;
        const timer = window.setInterval(() => {
            setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [otpCooldown]);

    const handleSuccess = (loggedIn: {
        role: "contractor" | "musician" | "admin";
        is_verified?: boolean;
        is_ensemble_member?: boolean;
    }) => {
        let destination = resolveAuthRedirect(
            loggedIn.role,
            redirect,
            loggedIn.is_verified,
            loggedIn.is_ensemble_member,
        );

        if (loggedIn.role === "musician") {
            if (!loggedIn.is_verified) {
                destination = "/musician/onboarding";
            } else if (
                destination === "/musician/onboarding" ||
                destination === "/"
            ) {
                destination = "/musician/bookings";
            }
        } else if (loggedIn.role === "contractor" && !loggedIn.is_verified) {
            if (destination === "/" || destination === "/contractor/profile") {
                destination = "/contractor/onboarding";
            }
        }

        addToast({
            title: "Bienvenido",
            description:
                loggedIn.role === "admin"
                    ? "Accede al panel de administración."
                    : loggedIn.role === "musician"
                      ? "Gestiona tu perfil, reservas e ingresos."
                      : "Explora músicos y gestiona tus reservas.",
            color: "success",
        });

        if (onSuccess) {
            onSuccess(destination);
            return;
        }

        if (destination !== pathname) {
            router.replace(destination);
        }
        router.refresh();
    };

    const handleError = (error: unknown) => {
        const raw =
            error instanceof ApiError
                ? error.message
                : "No se pudo iniciar sesión. Intenta de nuevo.";
        if (
            error instanceof ApiError &&
            error.status === 403 &&
            raw.toLowerCase().includes("verificar tu correo")
        ) {
            setUnverifiedEmailError(true);
        }
        const isEmailTaken = isEmailTakenError(raw);
        const displayMessage = isEmailTaken
            ? "No se puede utilizar este correo porque ya está en uso."
            : raw;
        setInlineError(displayMessage);
        addToast({
            title: isEmailTaken
                ? "Correo no disponible"
                : "Error al iniciar sesión",
            description: displayMessage,
            color: "danger",
        });
    };

    async function handleResendOtp() {
        if (!email.trim() || otpCooldown > 0 || isResendingOtp) return;
        setIsResendingOtp(true);
        setInlineError(null);
        try {
            await loginStepOne(email.trim());
            setOtpCooldown(OTP_COOLDOWN_SECONDS);
            addToast({
                title: "Listo, pedimos otro código",
                description: `Si ${email.trim()} tiene cuenta, te llegará en unos segundos. Usa siempre el último código.`,
                color: "success",
            });
        } catch (err) {
            handleError(err);
        } finally {
            setIsResendingOtp(false);
        }
    }

    async function handleResendVerification() {
        if (!email.trim()) return;
        setIsResendingVerification(true);
        try {
            const res = await resendVerificationEmail(email.trim());
            addToast({
                title: "Correo enviado",
                description:
                    res.message ||
                    "Revisa tu bandeja de entrada para confirmar tu correo.",
                color: "success",
            });
        } catch (err) {
            addToast({
                title: "No se pudo reenviar",
                description:
                    err instanceof ApiError
                        ? err.message
                        : "Intenta nuevamente en unos minutos.",
                color: "danger",
            });
        } finally {
            setIsResendingVerification(false);
        }
    }

    async function handleEmailSubmit(e: FormEvent) {
        e.preventDefault();
        setInlineError(null);
        setIsSubmitting(true);
        try {
            // La respuesta es la misma exista o no la cuenta (no se revela qué correos están registrados).
            const res = await loginStepOne(email);
            if (res.status === "requires_password") {
                setStep("password");
            } else {
                setStep("otp");
                setOtpCooldown(OTP_COOLDOWN_SECONDS);
            }
        } catch (error) {
            handleError(error);
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handlePasswordSubmit(e: FormEvent) {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const loggedIn = await login({ email, password });
            handleSuccess(loggedIn);
        } catch (error) {
            handleError(error);
            setIsSubmitting(false);
        }
    }

    async function handleOtpSubmit(e: FormEvent) {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const loggedIn = await loginWithOtp(email, otp);
            handleSuccess(loggedIn);
        } catch (error) {
            handleError(error);
            setIsSubmitting(false);
        }
    }

    return (
        <div className="flex flex-col gap-4 w-full">
            {oauthError ? (
                <p
                    role="alert"
                    className="w-full text-sm text-danger-text rounded-xl bg-danger/10 border border-danger/20 px-3.5 py-2.5 leading-relaxed"
                >
                    {oauthError === "google_not_configured"
                        ? "El inicio de sesión con Google no está disponible en este momento. Puedes ingresar con tu correo y contraseña."
                        : oauthError === "facebook_not_configured"
                          ? "El inicio de sesión con Facebook no está disponible en este momento. Puedes ingresar con tu correo y contraseña."
                          : oauthError === "access_denied"
                            ? `Cancelaste el inicio de sesión con ${providerLabel}. Puedes intentarlo nuevamente cuando quieras.`
                            : oauthError === "pending_expired"
                              ? `El registro con ${providerLabel} expiró. Vuelve a intentarlo para continuar.`
                              : oauthError === "email_in_use"
                                ? `Ya existe una cuenta registrada con este correo. Inicia sesión con tu contraseña o tu método habitual y luego vincula ${providerLabel} desde Mi perfil → Integraciones.`
                                : oauthError === "invalid_state"
                                  ? `La sesión con ${providerLabel} expiró o no es válida. Vuelve a intentarlo desde este navegador.`
                                  : oauthError === "invalid_magic_link"
                                    ? "El enlace de acceso expiró o ya fue utilizado. Solicita un nuevo código desde aquí."
                                    : oauthError === "user_not_found"
                                      ? "No encontramos la cuenta asociada a ese enlace. Inicia sesión con tu correo."
                                      : "No se pudo completar el acceso social. Intenta de nuevo o ingresa con tu correo."}
                </p>
            ) : null}

            {step === "email" && (
                <>
                    <SocialAuthButtons intent="login" />
                    <div className="flex items-center gap-3 w-full">
                        <Divider className="flex-1" />
                        <span className="text-xs font-medium text-default-500">
                            O con correo
                        </span>
                        <Divider className="flex-1" />
                    </div>
                    <Form
                        onSubmit={handleEmailSubmit}
                        className="flex flex-col items-stretch gap-4 w-full"
                        validationBehavior="native"
                    >
                        <Input
                            label="Correo electrónico"
                            labelPlacement="outside"
                            placeholder="correo@ejemplo.com"
                            type="email"
                            variant="bordered"
                            radius="lg"
                            size="lg"
                            value={email}
                            onValueChange={setEmail}
                            isRequired
                            autoComplete="email"
                            startContent={
                                <Icon
                                    icon="lucide:mail"
                                    className="text-default-400 shrink-0"
                                    width={18}
                                />
                            }
                            classNames={UI.authInput}
                        />
                        <Button
                            type="submit"
                            color="primary"
                            radius="lg"
                            size="lg"
                            className="font-bold shadow-soft w-full mt-1 hover:opacity-90 transition-opacity"
                            isLoading={isSubmitting}
                        >
                            Continuar
                        </Button>
                    </Form>
                </>
            )}

            {step === "password" && (
                <Form
                    onSubmit={handlePasswordSubmit}
                    className="flex flex-col items-stretch gap-4 w-full"
                    validationBehavior="native"
                >
                    <div className="w-full flex items-center justify-between gap-2 rounded-xl border border-default-200/80 bg-default-50/80 px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                            <Icon
                                icon="lucide:mail"
                                className="text-primary shrink-0"
                                width={16}
                            />
                            <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                                {email}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setStep("email")}
                            className="text-xs font-bold text-primary-text hover:underline shrink-0"
                        >
                            Cambiar correo
                        </button>
                    </div>

                    {unverifiedEmailError ? (
                        <div
                            role="alert"
                            className="w-full rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs text-default-700 flex flex-col gap-2"
                        >
                            <p className="font-semibold text-warning-text">
                                Debes confirmar tu correo electrónico antes de ingresar con contraseña.
                            </p>
                            <p>
                                Revisa tu bandeja de entrada o solicita un nuevo enlace. También puedes{" "}
                                <Link
                                    href="/forgot-password"
                                    className="font-semibold text-primary-text underline underline-offset-2"
                                >
                                    restablecer tu contraseña
                                </Link>{" "}
                                para confirmar tu correo automáticamente.
                            </p>
                            <div>
                                <Button
                                    type="button"
                                    size="sm"
                                    color="warning"
                                    variant="flat"
                                    isLoading={isResendingVerification}
                                    onPress={handleResendVerification}
                                >
                                    Reenviar correo de verificación
                                </Button>
                            </div>
                        </div>
                    ) : null}

                    <PasswordInput
                        label="Contraseña"
                        labelPlacement="outside"
                        placeholder="Ingresa tu contraseña"
                        variant="bordered"
                        radius="lg"
                        size="lg"
                        value={password}
                        onValueChange={setPassword}
                        isRequired
                        autoComplete="current-password"
                        startContent={
                            <Icon
                                icon="lucide:lock"
                                className="text-default-400 shrink-0"
                                width={18}
                            />
                        }
                        classNames={UI.authInput}
                    />

                    <div className="w-full flex items-center justify-end -mt-1">
                        <Link
                            href="/forgot-password"
                            className="text-xs font-semibold text-primary-text hover:underline"
                        >
                            ¿Olvidaste tu contraseña?
                        </Link>
                    </div>

                    <Button
                        type="submit"
                        color="primary"
                        radius="lg"
                        size="lg"
                        className="font-bold shadow-soft w-full mt-1 hover:opacity-90 transition-opacity"
                        isLoading={isSubmitting}
                    >
                        Ingresar
                    </Button>
                </Form>
            )}

            {step === "otp" && (
                <Form
                    onSubmit={handleOtpSubmit}
                    className="flex flex-col items-stretch gap-4 w-full"
                    validationBehavior="native"
                >
                    {/* Cuenta seleccionada + acción Cambiar correo alineada */}
                    <div className="w-full flex items-center justify-between gap-2 rounded-xl border border-default-200/80 bg-default-50/80 px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                            <Icon
                                icon="lucide:mail"
                                className="text-primary shrink-0"
                                width={16}
                            />
                            <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                                {email}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setStep("email")}
                            className="text-xs font-bold text-primary-text hover:underline shrink-0"
                        >
                            Cambiar correo
                        </button>
                    </div>

                    <p className="w-full text-xs sm:text-sm text-default-600 leading-relaxed">
                        Si <strong className="text-foreground">{email}</strong> tiene una cuenta, te enviamos un código de 6 dígitos. Ingrésalo para continuar.
                    </p>

                    <Input
                        label="Código de verificación"
                        labelPlacement="outside"
                        placeholder="Ingresa el código de 6 dígitos"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        variant="bordered"
                        radius="lg"
                        size="lg"
                        value={otp}
                        onValueChange={setOtp}
                        isRequired
                        autoComplete="one-time-code"
                        startContent={
                            <Icon
                                icon="lucide:key-round"
                                className="text-default-400 shrink-0"
                                width={18}
                            />
                        }
                        classNames={UI.authInput}
                    />

                    <Button
                        type="submit"
                        color="primary"
                        radius="lg"
                        size="lg"
                        className="font-bold shadow-soft w-full mt-1 hover:opacity-90 transition-opacity"
                        isLoading={isSubmitting}
                    >
                        Verificar e ingresar
                    </Button>

                    {inlineError ? (
                        <div
                            role="alert"
                            className="w-full rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs sm:text-sm text-danger-text"
                        >
                            {inlineError}
                        </div>
                    ) : null}

                    <div className="w-full flex items-center justify-center">
                        <button
                            type="button"
                            disabled={otpCooldown > 0 || isResendingOtp}
                            onClick={() => void handleResendOtp()}
                            className="text-xs font-semibold text-primary-text hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isResendingOtp
                                ? "Reenviando código…"
                                : otpCooldown > 0
                                  ? `Reenviar código en ${otpCooldown}s`
                                  : "¿No llegó el código? Reenviar"}
                        </button>
                    </div>
                    <p className="text-center text-xs text-default-500">
                        Puede tardar un minuto. Revisa también tu carpeta de spam o entra con tu contraseña.
                    </p>

                    {/* Barra inferior simétrica y perfectamente alineada */}
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-default-200/60">
                        <button
                            type="button"
                            onClick={() => setStep("password")}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-text hover:underline transition-colors"
                        >
                            <Icon icon="lucide:lock" width={14} />
                            Usar mi contraseña en su lugar
                        </button>

                        {onSwitchToRegister ? (
                            <button
                                type="button"
                                onClick={onSwitchToRegister}
                                className="text-xs text-default-500 hover:text-foreground transition-colors"
                            >
                                ¿Sin cuenta?{" "}
                                <span className="font-semibold text-primary-text underline underline-offset-2">
                                    Crear cuenta
                                </span>
                            </button>
                        ) : (
                            <Link
                                href="/register"
                                className="text-xs text-default-500 hover:text-foreground transition-colors"
                            >
                                ¿Sin cuenta?{" "}
                                <span className="font-semibold text-primary-text underline underline-offset-2">
                                    Crear cuenta
                                </span>
                            </Link>
                        )}
                    </div>
                </Form>
            )}
        </div>
    );
}
