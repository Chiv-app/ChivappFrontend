import { Button } from "@heroui/react";
import { Icon } from "@iconify/react";

/** Ocupa el lugar del contenido cuando no se pudo cargar: así nunca se ven ceros o listas vacías que no son ciertos. */
export default function LoadFailed({
    title,
    message,
    onRetry,
}: {
    title: string;
    message?: string | null;
    onRetry: () => void;
}) {
    return (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-8 text-center">
            <Icon icon="material-symbols:cloud-off-outline-rounded" width={36} className="text-danger-text" aria-hidden="true" />
            <p className="font-semibold text-foreground">{title}</p>
            {message ? <p className="max-w-md text-sm text-default-600">{message}</p> : null}
            <Button color="danger" variant="flat" radius="full" className="min-h-11 font-semibold" onPress={onRetry}>
                Reintentar
            </Button>
        </div>
    );
}
