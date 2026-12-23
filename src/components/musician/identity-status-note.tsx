import { Icon } from "@iconify/react";
import type { IdentityStatus } from "@/types/api";

const NOTES: Record<IdentityStatus, { icon: string; title: string; text: string; tone: string }> = {
    none: {
        icon: "mdi:shield-plus-outline",
        title: "Consigue la etiqueta «Verificado»",
        text: "Es opcional: tu perfil funciona igual sin el documento, pero la etiqueta da más confianza a tus clientes.",
        tone: "border-default-200 bg-default-50 text-default-700",
    },
    pending: {
        icon: "mdi:clock-check-outline",
        title: "Estamos revisando tu documento",
        text: "Mientras tanto tu perfil funciona con normalidad. Te avisaremos cuando terminemos.",
        tone: "border-warning/40 bg-warning/10 text-warning-text",
    },
    approved: {
        icon: "mdi:check-decagram",
        title: "Identidad verificada",
        text: "Tu perfil muestra la etiqueta «Verificado». Si cambias tu documento o tu nombre legal, lo revisaremos otra vez.",
        tone: "border-success/35 bg-success/10 text-success-text",
    },
    rejected: {
        icon: "mdi:alert-circle-outline",
        title: "No pudimos verificar tu documento",
        text: "Sube otra foto. Tu perfil sigue publicado.",
        tone: "border-danger/35 bg-danger/10 text-danger-text",
    },
};

/** Explica en qué va la revisión del documento, que no afecta a la publicación del perfil. */
export default function IdentityStatusNote({
    status,
    reason,
}: {
    status: IdentityStatus;
    reason?: string | null;
}) {
    const note = NOTES[status];
    return (
        <div role="status" className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${note.tone}`}>
            <Icon icon={note.icon} width={22} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
                <p className="text-sm font-semibold">{note.title}</p>
                {status === "rejected" && reason ? (
                    <p className="mt-0.5 break-words text-sm">Motivo: {reason}</p>
                ) : null}
                <p className="mt-0.5 text-sm opacity-90">{note.text}</p>
            </div>
        </div>
    );
}
