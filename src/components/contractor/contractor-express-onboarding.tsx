"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, CardBody, Chip, Input, Spinner, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import AppLogo from "@/components/layout/app-logo";
import { useAuth } from "@/contexts/auth-context";
import { ApiError } from "@/lib/api";
import {
    getContractorProfile,
    invalidateProfileVerificationCache,
    resolveAuthRedirect,
    updateContractorProfile,
} from "@/lib/profiles";
import { UI } from "@/lib/ui-classes";

type ContractorExpressOnboardingProps = {
    embedded?: boolean;
    redirectTo?: string | null;
};

export default function ContractorExpressOnboarding({
    embedded = false,
    redirectTo = null,
}: ContractorExpressOnboardingProps) {
    const router = useRouter();
    const { user, isLoading: authLoading, refresh } = useAuth();

    const [loading, setLoading] = useState(true);
    const [fullname, setFullname] = useState("");
    const [phone, setPhone] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    useEffect(() => {
        if (authLoading) return;
        let cancelled = false;
        getContractorProfile()
            .then((profile) => {
                if (cancelled) return;
                setFullname(profile.fullname || user?.fullname || "");
                setPhone(profile.phone || user?.phone || "");
            })
            .catch(() => {
                if (!cancelled) {
                    setFullname(user?.fullname || "");
                    setPhone(user?.phone || "");
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [authLoading, user?.fullname, user?.phone]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setFormError(null);

        const cleanName = fullname.trim();
        const cleanPhone = phone.trim();
        const digitsCount = cleanPhone.replace(/\D/g, "").length;

        if (cleanName.length < 2) {
            setFormError("Escribe tu nombre completo (mínimo 2 caracteres).");
            return;
        }
        if (digitsCount < 7) {
            setFormError("Ingresa un número de celular o WhatsApp válido.");
            return;
        }

        setSubmitting(true);
        try {
            await updateContractorProfile({
                fullname: cleanName,
                phone: cleanPhone,
            });
            invalidateProfileVerificationCache("contractor");
            await refresh().catch(() => undefined);

            addToast({
                title: "¡Cuenta lista!",
                description: "Ya puedes cotizar y reservar músicos en Chivapp.",
                color: "success",
            });

            const destination = resolveAuthRedirect(
                "contractor",
                redirectTo && redirectTo !== "/contractor/onboarding" ? redirectTo : "/",
                true,
                false,
            );
            router.replace(destination);
            router.refresh();
        } catch (error) {
            const msg =
                error instanceof ApiError && error.message
                    ? error.message
                    : "No pudimos guardar tus datos. Intenta nuevamente.";
            setFormError(msg);
            addToast({
                title: "No se pudo guardar",
                description: msg,
                color: "danger",
            });
            setSubmitting(false);
        }
    }

    if (loading || authLoading) {
        return (
            <div className="min-h-[40vh] flex items-center justify-center">
                <Spinner size="lg" color="primary" />
            </div>
        );
    }

    return (
        <div
            className={
                embedded
                    ? "w-full flex flex-col gap-5"
                    : "min-h-[100dvh] w-full max-w-xl mx-auto px-4 py-8 sm:py-12 flex flex-col gap-6"
            }
        >
            {!embedded ? (
                <header className="flex items-center justify-between gap-3">
                    <AppLogo height={40} priority color="dynamic" />
                    <Chip size="sm" variant="flat" color="primary" className="font-semibold text-primary-text">
                        Último paso
                    </Chip>
                </header>
            ) : null}

            <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-3 py-1 text-xs font-bold text-primary-text">
                    <Icon icon="material-symbols:celebration-outline" width={15} aria-hidden="true" />
                    Contratante
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                    Completa tu perfil
                </h1>
                <p className="text-sm sm:text-base text-default-500">
                    Solo necesitamos tu nombre y WhatsApp para que los músicos puedan coordinar contigo.
                </p>
            </div>

            <Card className="border border-default-200/80 bg-content1 shadow-soft rounded-3xl">
                <CardBody className="p-5 sm:p-7">
                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                        {user?.email ? (
                            <div className="rounded-2xl border border-default-200/80 bg-default-50/70 px-3.5 py-2.5 flex items-center gap-2.5 text-sm">
                                <Icon
                                    icon="lucide:mail-check"
                                    width={17}
                                    className="text-success-text shrink-0"
                                    aria-hidden="true"
                                />
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-default-500">
                                        Correo vinculado
                                    </p>
                                    <p className="font-semibold text-foreground truncate">
                                        {user.email}
                                    </p>
                                </div>
                            </div>
                        ) : null}

                        <Input
                            isRequired
                            name="fullname"
                            autoComplete="name"
                            label="Nombre completo"
                            labelPlacement="outside"
                            placeholder="Ej. Lucía Paredes"
                            value={fullname}
                            onValueChange={(v) => {
                                setFullname(v);
                                setFormError(null);
                            }}
                            variant="bordered"
                            radius="lg"
                            size="lg"
                            startContent={
                                <Icon
                                    icon="lucide:user"
                                    className="text-default-400 shrink-0"
                                    width={18}
                                />
                            }
                            classNames={UI.authInput}
                        />

                        <Input
                            isRequired
                            type="tel"
                            inputMode="tel"
                            name="phone"
                            autoComplete="tel"
                            label="Celular / WhatsApp"
                            labelPlacement="outside"
                            placeholder="Ej. +51 987 654 321"
                            value={phone}
                            onValueChange={(v) => {
                                setPhone(v);
                                setFormError(null);
                            }}
                            variant="bordered"
                            radius="lg"
                            size="lg"
                            startContent={
                                <Icon
                                    icon="lucide:phone"
                                    className="text-default-400 shrink-0"
                                    width={18}
                                />
                            }
                            description="Solo se comparte con los músicos que elijas contratar."
                            classNames={UI.authInput}
                        />

                        {formError ? (
                            <p
                                role="alert"
                                className="text-xs font-semibold text-danger-text bg-danger/10 border border-danger/25 rounded-xl px-3.5 py-2.5 flex items-start gap-2"
                            >
                                <Icon icon="lucide:alert-circle" width={16} className="shrink-0 mt-0.5" />
                                <span>{formError}</span>
                            </p>
                        ) : null}

                        <Button
                            type="submit"
                            color="primary"
                            radius="full"
                            size="lg"
                            isLoading={submitting}
                            endContent={
                                submitting ? null : (
                                    <Icon icon="material-symbols:arrow-forward" width={18} />
                                )
                            }
                            className="font-bold shadow-soft w-full min-h-12 mt-1"
                        >
                            Guardar y explorar músicos
                        </Button>
                    </form>
                </CardBody>
            </Card>
        </div>
    );
}
