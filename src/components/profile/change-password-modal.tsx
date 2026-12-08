"use client";

import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Button,
    Divider,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    addToast,
    Form,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import { PasswordInput } from "@/components/auth/password-input";
import PasswordRequirementsChecklist from "@/components/auth/password-requirements-checklist";
import { useAuth } from "@/contexts/auth-context";
import { ApiError } from "@/lib/api";
import { changePassword, logoutAllDevices } from "@/lib/auth";
import { evaluatePasswordRules } from "@/lib/password-rules";
import { UI } from "@/lib/ui-classes";

type Props = {
    isOpen: boolean;
    onClose: () => void;
};

export default function ChangePasswordModal({ isOpen, onClose }: Props) {
    const router = useRouter();
    const { user, refresh } = useAuth();
    const hasExistingPassword = user?.has_password ?? true;

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
    const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const evaluation = evaluatePasswordRules(newPassword, confirmPassword);
    const canSubmit =
        evaluation.isValid &&
        (!hasExistingPassword || currentPassword.length > 0) &&
        !isSubmitting;

    const resetForm = () => {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setConfirmLogoutAll(false);
        setErrorMsg(null);
    };

    const handleLogoutAllDevices = async () => {
        setIsLoggingOutAll(true);
        try {
            await logoutAllDevices();
            addToast({
                title: "Sesiones cerradas",
                description:
                    "Se cerraron todas tus sesiones activas en otros dispositivos y en este navegador.",
                color: "success",
            });
            await refresh();
            handleClose();
            router.push("/login");
        } catch (err) {
            const message =
                err instanceof ApiError
                    ? err.message
                    : "No se pudieron cerrar las sesiones activas.";
            addToast({
                title: "Error de seguridad",
                description: message,
                color: "danger",
            });
        } finally {
            setIsLoggingOutAll(false);
        }
    };

    const handleClose = () => {
        resetForm();
        onClose();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;

        setIsSubmitting(true);
        setErrorMsg(null);

        try {
            const res = await changePassword({
                current_password: hasExistingPassword ? currentPassword : "",
                new_password: newPassword,
            });

            addToast({
                title: "Contraseña actualizada",
                description: res.message || "Tu contraseña se ha cambiado correctamente.",
                color: "success",
            });

            await refresh();
            handleClose();
        } catch (err) {
            const message =
                err instanceof ApiError ? err.message : "Error al actualizar la contraseña";
            setErrorMsg(message);
            addToast({
                title: "No se pudo cambiar la contraseña",
                description: message,
                color: "danger",
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open) handleClose();
            }}
            size="lg" scrollBehavior="inside" placement="bottom-center"
            backdrop="blur"
            classNames={{
                base: "border border-default-200/80 bg-content1 shadow-2xl rounded-3xl",
                header: "border-b border-default-200/50 pb-3 pt-5 px-6",
                body: "py-4 px-6 gap-4",
                footer: "border-t border-default-200/50 pt-3 pb-5 px-6",
            }}
        >
            <ModalContent>
                <Form onSubmit={handleSubmit} className="contents w-full" validationBehavior="native">
                    <ModalHeader className="flex items-center gap-2 text-foreground font-semibold">
                        <Icon icon="solar:lock-password-bold-duotone" className="text-xl text-primary" />
                        <span>{hasExistingPassword ? "Cambiar contraseña" : "Crear contraseña"}</span>
                    </ModalHeader>

                    <ModalBody className="py-4 gap-4">
                        {errorMsg && (
                            <div className="flex items-start gap-2 rounded-xl bg-danger/10 border border-danger/30 p-3 text-xs text-danger-text">
                                <Icon icon="material-symbols:error-rounded" className="text-base shrink-0 mt-0.5" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {hasExistingPassword ? (
                            <PasswordInput
                                label="Contraseña actual"
                                placeholder="Ingresa tu contraseña actual"
                                variant="bordered"
                                value={currentPassword}
                                onValueChange={(val) => {
                                    setCurrentPassword(val);
                                    setErrorMsg(null);
                                }}
                                isRequired
                                autoComplete="current-password"
                                classNames={UI.authInput}
                            />
                        ) : (
                            <p className="text-xs text-default-500">
                                Tu cuenta fue creada mediante acceso social. Define una contraseña para acceder con correo y clave.
                            </p>
                        )}

                        <PasswordInput
                            label="Nueva contraseña"
                            placeholder="Ingresa la nueva contraseña"
                            variant="bordered"
                            value={newPassword}
                            onValueChange={(val) => {
                                setNewPassword(val);
                                setErrorMsg(null);
                            }}
                            isRequired
                            autoComplete="new-password"
                            classNames={UI.authInput}
                        />

                        <PasswordInput
                            label="Confirmar nueva contraseña"
                            placeholder="Repite la nueva contraseña"
                            variant="bordered"
                            value={confirmPassword}
                            onValueChange={(val) => {
                                setConfirmPassword(val);
                                setErrorMsg(null);
                            }}
                            isRequired
                            autoComplete="new-password"
                            classNames={UI.authInput}
                        />

                        <PasswordRequirementsChecklist
                            password={newPassword}
                            confirmPassword={confirmPassword}
                            showMatch={true}
                            showStrengthBar={true}
                        />

                        <Divider className="my-1" />

                        <div className="rounded-2xl border border-danger/25 bg-danger/5 p-3.5 flex flex-col gap-2.5">
                            <div className="flex items-start gap-2.5">
                                <Icon
                                    icon="material-symbols:devices-off-outline"
                                    width={20}
                                    className="text-danger shrink-0 mt-0.5"
                                />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-foreground">
                                        Sesiones activas en todos los dispositivos
                                    </p>
                                    <p className="text-[11px] text-default-500 mt-0.5 leading-relaxed">
                                        Si perdiste un teléfono o iniciaste sesión en otro equipo, puedes revocar todas las sesiones abiertas a la vez.
                                    </p>
                                </div>
                            </div>
                            {confirmLogoutAll ? (
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="flat"
                                        onPress={() => setConfirmLogoutAll(false)}
                                        isDisabled={isLoggingOutAll}
                                    >
                                        Cancelar
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        color="danger"
                                        isLoading={isLoggingOutAll}
                                        onPress={() => void handleLogoutAllDevices()}
                                    >
                                        Confirmar cierre global
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex justify-end">
                                    <Button
                                        type="button"
                                        size="sm"
                                        color="danger"
                                        variant="flat"
                                        onPress={() => setConfirmLogoutAll(true)}
                                    >
                                        Cerrar sesión en todos los dispositivos
                                    </Button>
                                </div>
                            )}
                        </div>
                    </ModalBody>

                    <ModalFooter className="flex justify-end gap-2">
                        <Button variant="flat" color="default" onPress={handleClose} isDisabled={isSubmitting}>
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            color="primary"
                            isLoading={isSubmitting}
                            isDisabled={!canSubmit}
                            className="font-medium"
                        >
                            Guardar contraseña
                        </Button>
                    </ModalFooter>
                </Form>
            </ModalContent>
        </Modal>
    );
}


