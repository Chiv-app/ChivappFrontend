"use client";

import type { ReactNode } from "react";

export type ProfileSettingsBadge = "suggested" | "pending" | null;

export type ProfileSettingsNavItem = {
    id: string;
    label: string;
    badge?: ProfileSettingsBadge;
};

export type ProfileSettingsGroup = {
    id: string;
    label: string;
    items: ProfileSettingsNavItem[];
};

export type ProfileStatusPill = {
    label: string;
    color: "success" | "warning" | "primary" | "danger" | "default";
};

const STATUS_STYLES: Record<ProfileStatusPill["color"], { pill: string; dot: string }> = {
    success: {
        pill: "border-success/30 bg-success/10 text-success-text",
        dot: "bg-success",
    },
    warning: {
        pill: "border-warning/35 bg-warning/10 text-warning-text",
        dot: "bg-warning",
    },
    primary: {
        pill: "border-primary/30 bg-primary/10 text-primary-text",
        dot: "bg-primary",
    },
    danger: {
        pill: "border-danger/30 bg-danger/10 text-danger-text",
        dot: "bg-danger",
    },
    default: {
        pill: "border-default-200 bg-default-100 text-default-600",
        dot: "bg-default-400",
    },
};

export function syncSectionUrl(sectionId: string) {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("section", sectionId);
    url.searchParams.delete("tab");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

export function readInitialSection(validIds: string[], fallback: string, legacySettingsTarget = "integrations"): string {
    if (typeof window === "undefined") return fallback;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("section");
    if (requested && validIds.includes(requested)) return requested;
    if (params.get("tab") === "settings" && validIds.includes(legacySettingsTarget)) {
        return legacySettingsTarget;
    }
    return fallback;
}

export default function ProfileSettingsShell({
    title = "Mi perfil",
    subtitle,
    statusBadge,
    headerAction,
    groups,
    activeSection,
    onSelectSection,
    sectionTitle,
    sectionDescription,
    sectionHeaderExtra,
    preview,
    footer,
    children,
}: {
    title?: string;
    subtitle?: string;
    statusBadge?: ProfileStatusPill;
    headerAction?: ReactNode;
    groups: ProfileSettingsGroup[];
    activeSection: string;
    onSelectSection: (sectionId: string) => void;
    sectionTitle: string;
    sectionDescription?: string;
    sectionHeaderExtra?: ReactNode;
    preview?: ReactNode;
    footer?: ReactNode;
    children: ReactNode;
}) {
    const flatItems = groups.flatMap((g) => g.items);

    const handleSelect = (sectionId: string, targetEl?: HTMLElement | null) => {
        onSelectSection(sectionId);
        targetEl?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };

    return (
        <div className="w-full min-w-0 max-w-full flex flex-col gap-5 sm:gap-6 pb-10">
            {/* Cabecera compacta unificada */}
            <header className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-3 sm:gap-4 min-w-0">
                <div className="min-w-0 space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                        {title}
                    </h1>
                    {subtitle ? (
                        <p className="text-sm text-default-500">{subtitle}</p>
                    ) : null}
                </div>

                {(statusBadge || headerAction) ? (
                    <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
                        {statusBadge ? (
                            <span
                                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLES[statusBadge.color].pill}`}
                            >
                                <span
                                    className={`size-2 rounded-full ${STATUS_STYLES[statusBadge.color].dot}`}
                                    aria-hidden="true"
                                />
                                {statusBadge.label}
                            </span>
                        ) : null}
                        {headerAction}
                    </div>
                ) : null}
            </header>

            {/* Navegación móvil en una sola fila desplazable */}
            <nav
                aria-label="Secciones de configuración del perfil"
                className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {flatItems.map((item) => {
                    const isActive = item.id === activeSection;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-current={isActive ? "page" : undefined}
                            onClick={(e) => handleSelect(item.id, e.currentTarget)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                isActive
                                    ? "border-primary/40 bg-primary/15 text-primary-text"
                                    : "border-default-200/80 bg-content1 text-default-600 hover:text-foreground"
                            }`}
                        >
                            <span>{item.label}</span>
                            {item.badge ? (
                                <span
                                    className="size-1.5 rounded-full bg-warning shrink-0"
                                    aria-label={item.badge === "suggested" ? "Sugerido" : "Pendiente"}
                                />
                            ) : null}
                        </button>
                    );
                })}
            </nav>

            {/* Layout Desktop: sidebar agrupada izquierda + panel central enfocado */}
            <div className="grid grid-cols-1 lg:grid-cols-[14.5rem_minmax(0,1fr)] gap-6 xl:gap-8 items-start">
                <aside
                    aria-label="Menú de configuración del perfil"
                    className="hidden lg:flex flex-col gap-5 sticky top-[calc(var(--app-navbar-height)+1.25rem)]"
                >
                    {groups.map((group) => (
                        <div key={group.id} className="flex flex-col gap-0.5">
                            <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-default-400">
                                {group.label}
                            </p>
                            {group.items.map((item) => {
                                const isActive = item.id === activeSection;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        aria-current={isActive ? "page" : undefined}
                                        onClick={() => handleSelect(item.id)}
                                        className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                                            isActive
                                                ? "bg-primary/15 text-primary-text font-semibold"
                                                : "text-default-600 hover:text-foreground hover:bg-default-100/70 font-medium"
                                        }`}
                                    >
                                        <span className="truncate">{item.label}</span>
                                        {item.badge === "suggested" ? (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning-text shrink-0">
                                                <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                                                Sugerido
                                            </span>
                                        ) : item.badge === "pending" ? (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning-text shrink-0">
                                                <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
                                                Pendiente
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </aside>

                <section className="min-w-0 rounded-3xl border border-default-200/80 bg-content1 shadow-soft overflow-hidden">
                    <div className="p-5 sm:p-7 flex flex-col gap-6">
                        <div className="space-y-1">
                            <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                                {sectionTitle}
                            </h2>
                            {sectionDescription ? (
                                <p className="text-sm text-default-500">{sectionDescription}</p>
                            ) : null}
                            {sectionHeaderExtra}
                        </div>

                        {preview ? (
                            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_21rem] gap-7 items-start">
                                <div className="min-w-0 flex flex-col gap-5">{children}</div>
                                <aside
                                    aria-label="Vista previa de cómo te verán"
                                    className="hidden xl:flex xl:sticky xl:top-6 flex-col gap-2"
                                >
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-default-400">
                                        Así te verán
                                    </p>
                                    {preview}
                                </aside>
                            </div>
                        ) : (
                            <div className="min-w-0 flex flex-col gap-5">{children}</div>
                        )}
                    </div>

                    {footer ? (
                        <div className="border-t border-default-200/70 bg-default-50/40 px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3">
                            {footer}
                        </div>
                    ) : null}
                </section>
            </div>
        </div>
    );
}
