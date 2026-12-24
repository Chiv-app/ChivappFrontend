"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Button,
    Checkbox,
    Chip,
    Divider,
    Form,
    Input,
    Spinner,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { PasswordInput } from "@/components/auth/password-input";
import PasswordRequirementsChecklist from "@/components/auth/password-requirements-checklist";
import SocialAuthButtons from "@/components/auth/social-auth-buttons";
import ContractorExpressOnboarding from "@/components/contractor/contractor-express-onboarding";
import AppLogo from "@/components/layout/app-logo";
import MusicianExpressOnboarding from "@/components/musician/musician-express-onboarding";
import { useAuth } from "@/contexts/auth-context";
import { useAuthModal } from "@/contexts/auth-modal-context";
import {
    consumeOnboardingReturnState,
    peekOnboardingReturnState,
    setActiveProfileId,
} from "@/lib/active-profile";
import { ApiError } from "@/lib/api";
import { switchOnboardingRole } from "@/lib/auth";
import { isEmailTakenError } from "@/lib/auth-errors";
import { evaluatePasswordRules } from "@/lib/password-rules";
import { getPostLoginPath, invalidateProfileVerificationCache } from "@/lib/profiles";
import { UI } from "@/lib/ui-classes";
import type { RegisterRequest } from "@/types/api";

export const ONBOARDING_ROLE_STORAGE_KEY = "chivapp_onboarding_role";
export const ONBOARDING_REDIRECT_STORAGE_KEY = "chivapp_onboarding_redirect";

type OnboardingRole = "contractor" | "musician";
type OnboardingStep = "role" | "account" | "profile";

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
        subtitle: "Cotiza bandas, mariachis, DJs y solistas con contrato digital y pago protegido.",
        badge: "Cliente",
        icon: "material-symbols:celebration-outline",
        highlights: ["Cotizaciones rápidas", "Pago protegido", "Contrato digital"],
    },
    {
        role: "musician",
        title: "Soy músico o agrupación",
        subtitle: "Publica tu perfil profesional, recibe reservas seguras y automatiza cotizaciones por WhatsApp.",
        badge: "Músico / Agrupación",
        icon: "material-symbols:music-note",
        highlights: ["Perfil público", "Pagos garantizados", "Asistente IA"],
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
    const { user, isLoading, register, refresh } = useAuth();
    const { openLogin } = useAuthModal();

    const initialRole = parseInitialRole(searchParams.get("role"));
    const stepParam = searchParams.get("step");
    const redirectParam = searchParams.get("redirect");
    const prefillEmail = searchParams.get("email") || "";
    const oauthError = searchParams.get("oauth_error") || searchParams.get("error");

    const [role, setRole] = useState<OnboardingRole | null>(initialRole);
    const [userStep, setUserStep] = useState<OnboardingStep>(
        stepParam === "profile" ? "profile" : initialRole ? "account" : "role",
    );
    const [email, setEmail] = useState(prefillEmail);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSwitchingRole, setIsSwitchingRole] = useState(false);
    const [formAlert, setFormAlert] = useState<{ title: string; description: string } | null>(null);
    const [passwordError, setPasswordError] = useState("");
    /** Aviso del servidor cuando el correo ya tiene reservas y hay que confirmar que es suyo. */
    const [codeNotice, setCodeNotice] = useState<string | null>(null);
    const [emailCode, setEmailCode] = useState("");

    const passwordEvaluation = evaluatePasswordRules(password, confirmPassword);
    const showChecklist = password.length > 0 || confirmPassword.length > 0 || Boolean(passwordError);

    const needsMusicianSetup = Boolean(
        user && user.role === "musician" && !user.is_verified && !user.is_ensemble_member,
    );
    const needsContractorSetup = Boolean(
        user &&
            user.role === "contractor" &&
            (!user.fullname?.trim() || !user.phone?.trim()),
    );
    const step: OnboardingStep =
        !isLoading && !user && userStep === "profile"
            ? role
                ? "account"
                : "role"
            : user && (userStep === "profile" || needsMusicianSetup || needsContractorSetup)
              ? "profile"
              : userStep;

    // Si ya hay sesión completa y no requiere paso de perfil, redirige a su flujo.
    useEffect(() => {
        if (isLoading || !user || isSubmitting) return;
        if (step === "profile" || needsMusicianSetup || needsContractorSetup) return;
        router.replace(
            getPostLoginPath(user.role, user.is_verified, user.is_ensemble_member),
        );
    }, [isLoading, user, isSubmitting, step, needsMusicianSetup, needsContractorSetup, router]);

    function handleSelectRole(selected: OnboardingRole) {
        setRole(selected);
        setFormAlert(null);
        setPasswordError("");
        setUserStep("account");
    }

    function persistRoleForOAuth() {
        if (!role) return;
        try {
            window.sessionStorage.setItem(ONBOARDING_ROLE_STORAGE_KEY, role);
            if (redirectParam) {
                window.sessionStorage.setItem(ONBOARDING_REDIRECT_STORAGE_KEY, redirectParam);
            } else {
                window.sessionStorage.removeItem(ONBOARDING_REDIRECT_STORAGE_KEY);
            }
        } catch {
            // ignore
        }
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        await submitAccount(emailCode.trim());
    }

    async function submitAccount(code: string) {
        if (!role) {
            setUserStep("role");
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
                ...(code ? { otp: code } : {}),
            };

            const registered = await register(payload);

            try {
                window.sessionStorage.removeItem(ONBOARDING_ROLE_STORAGE_KEY);
                window.sessionStorage.removeItem(ONBOARDING_REDIRECT_STORAGE_KEY);
            } catch {
                // ignore
            }

            if (registered.role === "musician" || registered.role === "contractor") {
                setRole(registered.role);
                setUserStep("profile");
                const params = new URLSearchParams();
                params.set("step", "profile");
                params.set("role", registered.role);
                if (redirectParam) params.set("redirect", redirectParam);
                router.replace(`/register?${params.toString()}`, { scroll: false });
            } else {
                router.replace(
                    getPostLoginPath(
                        registered.role,
                        registered.is_verified,
                        registered.is_ensemble_member,
                    ),
                );
            }
            setIsSubmitting(false);
        } catch (error) {
            if (error instanceof ApiError && error.code === "email_code_required") {
                setCodeNotice(error.message);
                setEmailCode("");
                setIsSubmitting(false);
                return;
            }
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

    function handleExitOnboarding() {
        const ret = peekOnboardingReturnState();
        if (ret.hasReturnState) {
            const { previousProfileId, returnPath } = consumeOnboardingReturnState();
            setActiveProfileId(previousProfileId);
            invalidateProfileVerificationCache("musician");
            router.replace(returnPath || "/musician");
            return;
        }
        try {
            window.sessionStorage.setItem("chivapp_onboarding_deferred", "1");
        } catch {
            // ignore
        }
        router.replace("/");
    }

    async function handleSwitchRoleInStep3(targetRole: OnboardingRole) {
        if (isSwitchingRole) return;
        setIsSwitchingRole(true);
        try {
            await switchOnboardingRole(targetRole);
            invalidateProfileVerificationCache();
            setActiveProfileId(null);
            await refresh();
            setRole(targetRole);
            const params = new URLSearchParams();
            params.set("step", "profile");
            params.set("role", targetRole);
            if (redirectParam) params.set("redirect", redirectParam);
            router.replace(`/register?${params.toString()}`, { scroll: false });
            addToast({
                title:
                    targetRole === "contractor"
                        ? "Cambiado a cuenta de cliente"
                        : "Cambiado a cuenta de Músico / Agrupación",
                color: "success",
            });
        } catch (err) {
            const msg =
                err instanceof ApiError
                    ? err.message
                    : "No pudimos cambiar el tipo de cuenta.";
            addToast({ title: "No se pudo cambiar el rol", description: msg, color: "danger" });
        } finally {
            setIsSwitchingRole(false);
        }
    }

    const effectiveRole: OnboardingRole | null =
        user?.role === "musician" || user?.role === "contractor"
            ? user.role
            : role;
    const activeOption = ROLE_OPTIONS.find((item) => item.role === effectiveRole) ?? null;
    const stepIndex = step === "role" ? 1 : step === "account" ? 2 : 3;
    const isWideMusicianProfile = step === "profile" && effectiveRole === "musician";
    const containerWidthClass = isWideMusicianProfile ? "max-w-5xl" : "max-w-xl";

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col overflow-x-clip">
            <div className="pointer-events-none fixed inset-x-0 top-0 h-[28rem] bg-gradient-radial-brand -z-10" />

            {/* Top bar flotante en píldora consistente con el navbar principal */}
            <header className="fixed z-50 inset-x-3 sm:inset-x-6 top-3 sm:top-4 h-16 rounded-full bg-content1/85 backdrop-blur-xl shadow-[0_4px_30px_rgb(0,0,0,0.1)] border border-default-200/50">
                <div className="h-full max-w-full mx-auto flex items-center justify-between gap-3 px-3 sm:px-6">
                    <Link
                        href="/"
                        aria-label="Volver al inicio de Chivapp"
                        className="hover:opacity-80 transition-opacity shrink-0"
                    >
                        <AppLogo height={40} priority color="dynamic" />
                    </Link>

                    {step === "profile" ? (
                        <div className="flex items-center gap-2 shrink-0">
                            <Chip size="sm" variant="flat" color="primary" className="hidden sm:inline-flex font-semibold text-primary-text">
                                Último paso · Tu perfil
                            </Chip>
                            <button
                                type="button"
                                onClick={handleExitOnboarding}
                                className="inline-flex items-center justify-center gap-1 min-h-9 px-3.5 rounded-full text-xs sm:text-sm font-semibold text-default-600 hover:text-foreground bg-default-100 hover:bg-default-200/80 transition-colors cursor-pointer"
                            >
                                <Icon icon="lucide:x" width={15} aria-hidden="true" />
                                Salir
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => openLogin({ redirect: redirectParam })}
                            className="inline-flex items-center justify-center min-h-10 px-4 rounded-full text-sm font-semibold text-primary-text bg-primary/12 hover:bg-primary/20 border border-primary/25 transition-colors shrink-0"
                        >
                            Iniciar sesión
                        </button>
                    )}
                </div>
            </header>

            <main
                className={`mx-auto w-full ${containerWidthClass} flex-1 px-4 pt-[calc(var(--app-navbar-height)+1.75rem)] pb-[calc(4rem+var(--cookie-h,0px))] transition-all`}
            >
                {/* Indicador de progreso continuo de 3 pasos siempre centrado en max-w-xl */}
                <div className="mx-auto w-full max-w-xl grid gap-2 pb-7">
                    <div className="flex items-center justify-between gap-2 min-h-9">
                        {step === "account" ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setFormAlert(null);
                                    setPasswordError("");
                                    setUserStep("role");
                                }}
                                className="-ml-2 inline-flex items-center gap-1 min-h-10 px-2.5 rounded-xl text-sm font-semibold text-default-600 hover:text-foreground hover:bg-default-100 transition-colors"
                            >
                                <Icon icon="material-symbols:chevron-left" width={20} aria-hidden="true" />
                                Cambiar rol
                            </button>
                        ) : (
                            <span className="text-sm font-semibold text-default-600">
                                {step === "role"
                                    ? "Paso 1 de 3 · Tu rol"
                                    : "Paso 3 de 3 · Tu perfil"}
                            </span>
                        )}
                        <span className="text-xs font-medium text-default-500">
                            {step === "role"
                                ? "Comienza gratis"
                                : step === "account"
                                  ? "Paso 2 de 3 · Tu cuenta"
                                  : effectiveRole === "musician"
                                    ? "Activación en 30 segundos"
                                    : "Casi listo"}
                        </span>
                    </div>

                    <div
                        role="progressbar"
                        aria-label="Progreso de registro"
                        aria-valuemin={0}
                        aria-valuemax={3}
                        aria-valuenow={stepIndex}
                        className="flex gap-2"
                    >
                        {[1, 2, 3].map((segment) => {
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

                    {step === "profile" &&
                    effectiveRole &&
                    !user?.is_ensemble_member &&
                    (effectiveRole === "musician"
                        ? !user?.is_verified
                        : !user?.fullname?.trim() || !user?.phone?.trim()) ? (
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-default-600">
                            <span>
                                {effectiveRole === "musician"
                                    ? "¿En realidad buscas músicos para tu evento?"
                                    : "¿En realidad eres músico o agrupación?"}
                            </span>
                            <button
                                type="button"
                                disabled={isSwitchingRole}
                                onClick={() =>
                                    void handleSwitchRoleInStep3(
                                        effectiveRole === "musician" ? "contractor" : "musician",
                                    )
                                }
                                className="inline-flex items-center gap-1 font-bold text-primary-text hover:underline underline-offset-2 disabled:opacity-50 cursor-pointer"
                            >
                                <Icon icon="lucide:repeat" width={13} aria-hidden="true" />
                                {isSwitchingRole
                                    ? "Cambiando…"
                                    : effectiveRole === "musician"
                                      ? "Cambiar a Cliente"
                                      : "Cambiar a Músico"}
                            </button>
                        </div>
                    ) : null}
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
                                    Elige tu perfil y completa tu alta en un solo flujo rápido.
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
                                    {effectiveRole === "musician"
                                        ? "En el siguiente paso activarás tu perfil artístico en 30 segundos."
                                        : "En el siguiente paso completarás tu nombre y WhatsApp para empezar."}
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
                                            setCodeNotice(null);
                                            setEmailCode("");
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

                                    {codeNotice ? (
                                        <div className="w-full flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                                            <p role="status" className="text-sm text-foreground">
                                                {codeNotice}
                                            </p>
                                            <Input
                                                isRequired
                                                autoFocus
                                                name="emailCode"
                                                label="Código de tu correo"
                                                labelPlacement="outside"
                                                placeholder="6 dígitos"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                maxLength={6}
                                                value={emailCode}
                                                onValueChange={(v) => {
                                                    setEmailCode(v);
                                                    setFormAlert(null);
                                                }}
                                                variant="bordered"
                                                radius="lg"
                                                size="lg"
                                                classNames={UI.authInput}
                                            />
                                            <button
                                                type="button"
                                                disabled={isSubmitting}
                                                onClick={() => void submitAccount("")}
                                                className="self-start min-h-10 text-sm font-semibold text-primary-text hover:underline underline-offset-2 disabled:opacity-50"
                                            >
                                                Enviar otro código
                                            </button>
                                        </div>
                                    ) : null}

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
                            key="step-profile"
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className="w-full"
                        >
                            {isLoading ? (
                                <div className="min-h-[40vh] flex items-center justify-center">
                                    <Spinner size="lg" color="primary" />
                                </div>
                            ) : effectiveRole === "musician" ? (
                                <MusicianExpressOnboarding embedded />
                            ) : (
                                <ContractorExpressOnboarding
                                    embedded
                                    redirectTo={redirectParam}
                                />
                            )}
                        </motion.section>
                    )}
                </AnimatePresence>
            </main>
        </div>
    );
}
