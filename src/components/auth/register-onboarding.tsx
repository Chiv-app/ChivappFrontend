"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Button,
    Checkbox,
    Divider,
    Form,
    Input,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { PasswordInput } from "@/components/auth/password-input";
import PasswordRequirementsChecklist from "@/components/auth/password-requirements-checklist";
import SocialAuthButtons from "@/components/auth/social-auth-buttons";
import AppLogo from "@/components/layout/app-logo";
import { useAuth } from "@/contexts/auth-context";
import { useAuthModal } from "@/contexts/auth-modal-context";
import { ApiError } from "@/lib/api";
import { isEmailTakenError } from "@/lib/auth-errors";
import { evaluatePasswordRules } from "@/lib/password-rules";
import { getPostLoginPath, resolveAuthRedirect } from "@/lib/profiles";
import { UI } from "@/lib/ui-classes";
import type { RegisterRequest } from "@/types/api";

export const ONBOARDING_ROLE_STORAGE_KEY = "chivapp_onboarding_role";

type OnboardingRole = "contractor" | "musician";
type OnboardingStep = "role" | "account" | "transitioning";

const ROLE_OPTIONS: Array<{
    role: OnboardingRole;
    title: string;
    subtitle: string;
    badge: string;
    icon: string;
    highlights: string[];
}> = [
    {
        role: "contractor",
        title: "Busco músicos para mi evento",
        subtitle: "Cotiza bandas, mariachis, DJs y solistas verificados con contrato digital y pago protegido.",
        badge: "Contratante",
        icon: "material-symbols:celebration-outline",
        highlights: ["Cotizaciones rápidas", "Pago protegido", "Contrato digital"],
    },
    {
        role: "musician",
        title: "Soy músico o agrupación",
        subtitle: "Publica tu perfil profesional, recibe reservas seguras y automatiza cotizaciones por WhatsApp.",
        badge: "Músico / Agrupación",
        icon: "material-symbols:music-note",
        highlights: ["Perfil verificado", "Pagos garantizados", "Asistente IA"],
    },
];

function parseInitialRole(raw: string | null): OnboardingRole | null {
    if (raw === "musician" || raw === "contractor") return raw;
    return null;
}

export default function RegisterOnboarding() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const prefersReducedMotion = useReducedMotion();
    const { user, isLoading, register } = useAuth();
    const { openLogin } = useAuthModal();

    const initialRole = parseInitialRole(searchParams.get("role"));
    const redirectParam = searchParams.get("redirect");
    const prefillEmail = searchParams.get("email") || "";
    const oauthError = searchParams.get("oauth_error") || searchParams.get("error");

    const [role, setRole] = useState<OnboardingRole | null>(initialRole);
    const [step, setStep] = useState<OnboardingStep>(initialRole ? "account" : "role");
    const [email, setEmail] = useState(prefillEmail);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formAlert, setFormAlert] = useState<{ title: string; description: string } | null>(null);
    const [passwordError, setPasswordError] = useState("");

    const passwordEvaluation = evaluatePasswordRules(password, confirmPassword);
    const showChecklist = password.length > 0 || confirmPassword.length > 0 || Boolean(passwordError);

    // Si ya hay sesión iniciada y no estamos en medio de la transición de registro, redirige a su flujo.
    useEffect(() => {
        if (isLoading || !user || step === "transitioning") return;
        router.replace(
            getPostLoginPath(user.role, user.is_verified, user.is_ensemble_member),
        );
    }, [isLoading, user, step, router]);

    function handleSelectRole(selected: OnboardingRole) {
        setRole(selected);
        setFormAlert(null);
        setPasswordError("");
        setStep("account");
    }

    function persistRoleForOAuth() {
        if (!role) return;
        try {
            window.sessionStorage.setItem(ONBOARDING_ROLE_STORAGE_KEY, role);
        } catch {
            // ignore
        }
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!role) {
            setStep("role");
            return;
        }
        setFormAlert(null);
        setPasswordError("");

        if (!passwordEvaluation.isValid) {
            let msg = "La contraseña debe cumplir con todos los requisitos de seguridad.";
            if (!passwordEvaluation.minLength || !passwordEvaluation.maxLength) {
                msg = "La contraseña debe tener entre 8 y 64 caracteres.";
            } else if (!passwordEvaluation.matchesConfirm) {
                msg = "Las contraseñas no coinciden.";
            }
            setPasswordError(msg);
            setFormAlert({ title: "Revisa tu contraseña", description: msg });
            addToast({ title: "Revisa tu contraseña", description: msg, color: "danger" });
            return;
        }

        if (!acceptedTerms) {
            const msg = "Debes aceptar los Términos y Condiciones y la Política de Privacidad.";
            setFormAlert({ title: "Falta aceptar los términos", description: msg });
            addToast({ title: "Falta aceptar los términos", description: msg, color: "warning" });
            return;
        }

        setIsSubmitting(true);

        try {
            const payload: RegisterRequest = {
                email: email.trim(),
                password,
                role,
                accepted_terms: acceptedTerms,
            };

            const registered = await register(payload);
            const destination =
                registered.role === "musician"
                    ? "/musician/onboarding"
                    : registered.role === "contractor"
                      ? resolveAuthRedirect(
                            registered.role,
                            redirectParam && redirectParam !== "/" ? redirectParam : "/contractor/onboarding",
                            registered.is_verified,
                            registered.is_ensemble_member,
                        )
                      : resolveAuthRedirect(
                            registered.role,
                            redirectParam,
                            registered.is_verified,
                            registered.is_ensemble_member,
                        );

            try {
                window.sessionStorage.removeItem(ONBOARDING_ROLE_STORAGE_KEY);
            } catch {
                // ignore
            }

            setStep("transitioning");
            window.setTimeout(() => {
                router.replace(destination);
                router.refresh();
            }, prefersReducedMotion ? 0 : 450);
        } catch (error) {
            const raw =
                error instanceof ApiError
                    ? error.message
                    : "No pudimos crear tu cuenta. Intenta de nuevo.";
            const isEmailTaken = isEmailTakenError(raw);
            const title = isEmailTaken ? "Correo ya registrado" : "No se pudo crear la cuenta";
            const description = isEmailTaken
                ? "Ese correo ya tiene una cuenta en Chivapp. Inicia sesión o recupera tu contraseña."
                : raw;
            setFormAlert({ title, description });
            addToast({ title, description, color: "danger" });
            setIsSubmitting(false);
        }
    }

    const activeOption = ROLE_OPTIONS.find((item) => item.role === role) ?? null;
    const stepIndex = step === "role" ? 1 : step === "account" ? 2 : 3;

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col overflow-x-clip">
            <div className="pointer-events-none fixed inset-x-0 top-0 h-[28rem] bg-gradient-radial-brand -z-10" />

            {/* Top bar limpio, consistente con /musician/onboarding y /contractor/onboarding */}
            <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-md border-b border-default-200/60">
                <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3.5">
                    <Link
                        href="/"
                        aria-label="Volver al inicio de Chivapp"
                        className="hover:opacity-80 transition-opacity shrink-0"
                    >
                        <AppLogo height={28} priority />
                    </Link>

                    <button
                        type="button"
                        onClick={() => openLogin({ redirect: redirectParam })}
                        className="inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-sm font-semibold text-primary-text bg-primary/10 hover:bg-primary/15 border border-primary/20 transition-colors shrink-0"
                    >
                        Iniciar sesión
                    </button>
                </div>
            </header>

            <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-6 pb-12 sm:pt-8">
                {/* Indicador de progreso segmentado igual al onboarding guiado */}
                <div className="grid gap-2 pb-6">
                    <div className="flex items-center justify-between gap-2 min-h-9">
                        {step === "account" ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setFormAlert(null);
                                    setPasswordError("");
                                    setStep("role");
                                }}
                                className="-ml-2 inline-flex items-center gap-1 min-h-10 px-2.5 rounded-xl text-sm font-semibold text-default-600 hover:text-foreground hover:bg-default-100 transition-colors"
                            >
                                <Icon icon="material-symbols:chevron-left" width={20} aria-hidden="true" />
                                Cambiar rol
                            </button>
                        ) : (
                            <span className="text-sm font-semibold text-default-600">
                                {step === "role" ? "Paso 1 de 2 · Tu perfil" : "Listo"}
                            </span>
                        )}
                        <span className="text-xs font-medium text-default-500">
                            {step === "role"
                                ? "Comienza gratis"
                                : step === "account"
                                  ? "Paso 2 de 2 · Tu cuenta"
                                  : "Redirigiendo…"}
                        </span>
                    </div>

                    <div
                        role="progressbar"
                        aria-label="Progreso de registro"
                        aria-valuemin={0}
                        aria-valuemax={2}
                        aria-valuenow={Math.min(2, stepIndex)}
                        className="flex gap-2"
                    >
                        {[1, 2].map((segment) => {
                            const filled = stepIndex >= segment;
                            return (
                                <span
                                    key={segment}
                                    className="h-1.5 flex-1 rounded-full bg-default-200 overflow-hidden"
                                >
                                    <span
                                        className={`block h-full rounded-full bg-primary transition-all duration-300 ${
                                            filled ? "w-full" : "w-0"
                                        }`}
                                    />
                                </span>
                            );
                        })}
                    </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                    {step === "role" ? (
                        <motion.section
                            key="step-role"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className="flex flex-col gap-6"
                        >
                            <div className="space-y-2">
                                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                                    ¿Cómo usarás Chivapp?
                                </h1>
                                <p className="text-base text-default-500">
                                    Elige tu perfil y te llevaremos directo a tu configuración paso a paso.
                                </p>
                            </div>

                            {oauthError ? (
                                <div
                                    role="alert"
                                    className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-text flex items-start gap-2.5"
                                >
                                    <Icon icon="lucide:alert-circle" width={18} className="shrink-0 mt-0.5" />
                                    <span>No se pudo completar el acceso social. Elige tu rol e inténtalo de nuevo.</span>
                                </div>
                            ) : null}

                            <div className="grid gap-3.5">
                                {ROLE_OPTIONS.map((option) => (
                                    <button
                                        key={option.role}
                                        type="button"
                                        onClick={() => handleSelectRole(option.role)}
                                        className="group w-full text-left rounded-3xl border border-default-200/90 bg-content1 p-5 sm:p-6 shadow-soft hover:border-primary hover:shadow-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-all flex items-start gap-4"
                                    >
                                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary-text group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                                            <Icon icon={option.icon} width={26} aria-hidden="true" />
                                        </span>
                                        <span className="flex-1 min-w-0 space-y-2">
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="text-lg font-bold text-foreground leading-snug">
                                                    {option.title}
                                                </span>
                                                <Icon
                                                    icon="material-symbols:arrow-forward"
                                                    width={20}
                                                    className="text-default-400 group-hover:text-primary-text group-hover:translate-x-0.5 transition-all shrink-0"
                                                    aria-hidden="true"
                                                />
                                            </span>
                                            <span className="block text-sm text-default-500 leading-relaxed">
                                                {option.subtitle}
                                            </span>
                                            <span className="flex flex-wrap gap-1.5 pt-1">
                                                {option.highlights.map((tag) => (
                                                    <span
                                                        key={tag}
                                                        className="inline-flex items-center rounded-full bg-default-100 px-2.5 py-0.5 text-xs font-semibold text-default-600"
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                            </span>
                                        </span>
                                    </button>
                                ))}
                            </div>

                            <p className="text-center text-sm text-default-500 pt-2">
                                ¿Ya tienes una cuenta?{" "}
                                <button
                                    type="button"
                                    onClick={() => openLogin({ redirect: redirectParam })}
                                    className="font-bold text-primary-text hover:underline underline-offset-2"
                                >
                                    Inicia sesión aquí
                                </button>
                            </p>
                        </motion.section>
                    ) : step === "account" ? (
                        <motion.section
                            key="step-account"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className="flex flex-col gap-5"
                        >
                            <div className="space-y-2">
                                {activeOption ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-3 py-1 text-xs font-bold text-primary-text">
                                        <Icon icon={activeOption.icon} width={15} aria-hidden="true" />
                                        {activeOption.badge}
                                    </span>
                                ) : null}
                                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                                    Crea tu cuenta
                                </h1>
                                <p className="text-base text-default-500">
                                    {role === "musician"
                                        ? "Enseguida armaremos tu perfil artístico paso a paso."
                                        : "Enseguida completaremos tus datos básicos para cotizar y reservar."}
                                </p>
                            </div>

                            <div className="rounded-3xl border border-default-200/80 bg-content1 p-5 sm:p-7 shadow-soft flex flex-col gap-5">
                                <SocialAuthButtons onBeforeNavigate={persistRoleForOAuth} />

                                <div className="flex items-center gap-3 w-full">
                                    <Divider className="flex-1" />
                                    <span className="text-xs font-semibold text-default-400">
                                        O con tu correo
                                    </span>
                                    <Divider className="flex-1" />
                                </div>

                                {formAlert ? (
                                    <div
                                        role="alert"
                                        className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-text flex items-start gap-2.5"
                                    >
                                        <Icon icon="lucide:alert-circle" width={18} className="shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <p className="font-bold">{formAlert.title}</p>
                                            <p className="mt-0.5">{formAlert.description}</p>
                                        </div>
                                    </div>
                                ) : null}

                                <Form
                                    onSubmit={handleSubmit}
                                    className="flex flex-col gap-4 w-full"
                                    validationBehavior="native"
                                >
                                    <Input
                                        isRequired
                                        type="email"
                                        name="email"
                                        autoComplete="email"
                                        label="Correo electrónico"
                                        labelPlacement="outside"
                                        placeholder="correo@ejemplo.com"
                                        value={email}
                                        onValueChange={(v) => {
                                            setEmail(v);
                                            setFormAlert(null);
                                        }}
                                        variant="bordered"
                                        radius="lg"
                                        size="lg"
                                        startContent={
                                            <Icon
                                                icon="lucide:mail"
                                                className="text-default-400 shrink-0"
                                                width={18}
                                            />
                                        }
                                        classNames={UI.authInput}
                                    />

                                    <PasswordInput
                                        isRequired
                                        name="password"
                                        autoComplete="new-password"
                                        label="Contraseña"
                                        labelPlacement="outside"
                                        placeholder="Mínimo 8 caracteres"
                                        value={password}
                                        onValueChange={(v) => {
                                            setPassword(v);
                                            setPasswordError("");
                                            setFormAlert(null);
                                        }}
                                        isInvalid={Boolean(passwordError)}
                                        errorMessage={passwordError}
                                        variant="bordered"
                                        radius="lg"
                                        size="lg"
                                        startContent={
                                            <Icon
                                                icon="lucide:lock"
                                                className="text-default-400 shrink-0"
                                                width={18}
                                            />
                                        }
                                        classNames={UI.authInput}
                                    />

                                    <PasswordInput
                                        isRequired
                                        name="confirmPassword"
                                        autoComplete="new-password"
                                        label="Confirmar contraseña"
                                        labelPlacement="outside"
                                        placeholder="Repite tu contraseña"
                                        value={confirmPassword}
                                        onValueChange={(v) => {
                                            setConfirmPassword(v);
                                            setPasswordError("");
                                            setFormAlert(null);
                                        }}
                                        isInvalid={Boolean(
                                            (confirmPassword.length > 0 && password !== confirmPassword) ||
                                                (passwordError && password !== confirmPassword),
                                        )}
                                        errorMessage={
                                            confirmPassword.length > 0 && password !== confirmPassword
                                                ? "Las contraseñas no coinciden."
                                                : undefined
                                        }
                                        variant="bordered"
                                        radius="lg"
                                        size="lg"
                                        startContent={
                                            <Icon
                                                icon="lucide:shield-check"
                                                className="text-default-400 shrink-0"
                                                width={18}
                                            />
                                        }
                                        classNames={UI.authInput}
                                    />

                                    {showChecklist ? (
                                        <PasswordRequirementsChecklist
                                            password={password}
                                            confirmPassword={confirmPassword}
                                        />
                                    ) : null}

                                    <Checkbox
                                        isSelected={acceptedTerms}
                                        onValueChange={(v) => {
                                            setAcceptedTerms(v);
                                            setFormAlert(null);
                                        }}
                                        size="sm"
                                        classNames={{
                                            base: "items-start mt-0.5 max-w-full",
                                            label: "text-xs sm:text-sm text-default-600 leading-snug",
                                        }}
                                    >
                                        Acepto los{" "}
                                        <Link
                                            href="/legal/terminos"
                                            target="_blank"
                                            className="font-semibold text-primary-text underline underline-offset-2"
                                        >
                                            Términos y Condiciones
                                        </Link>{" "}
                                        y la{" "}
                                        <Link
                                            href="/legal/privacidad"
                                            target="_blank"
                                            className="font-semibold text-primary-text underline underline-offset-2"
                                        >
                                            Política de Privacidad
                                        </Link>
                                        .
                                    </Checkbox>

                                    <Button
                                        type="submit"
                                        color="primary"
                                        radius="lg"
                                        size="lg"
                                        isLoading={isSubmitting}
                                        endContent={
                                            !isSubmitting ? (
                                                <Icon icon="material-symbols:arrow-forward" width={18} />
                                            ) : null
                                        }
                                        className="font-bold shadow-soft w-full min-h-12 mt-1"
                                    >
                                        Crear cuenta y continuar
                                    </Button>
                                </Form>
                            </div>
                        </motion.section>
                    ) : (
                        <motion.section
                            key="step-transitioning"
                            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.25 }}
                            className="py-16 flex flex-col items-center justify-center text-center gap-4"
                        >
                            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success/15 text-success-text">
                                <Icon icon="material-symbols:check" width={34} aria-hidden="true" />
                            </span>
                            <div className="space-y-1">
                                <h1 className="text-2xl font-extrabold text-foreground">
                                    ¡Cuenta creada!
                                </h1>
                                <p className="text-sm text-default-500">
                                    Preparando tu onboarding personalizado…
                                </p>
                            </div>
                        </motion.section>
                    )}
                </AnimatePresence>
            </main>
        </div>
    );
}
