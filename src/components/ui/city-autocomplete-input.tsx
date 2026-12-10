"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "@iconify/react";

function cn(...classes: (string | false | null | undefined)[]) {
    return classes.filter(Boolean).join(" ");
}

export type CitySuggestion = {
    name: string;
    country: string;
};

/**
 * Ciudades sugeridas (Perú + principales ciudades de Latinoamérica, España y EE. UU.).
 * El usuario también puede escribir cualquier otra ciudad del mundo libremente.
 */
export const CURATED_CITIES: readonly CitySuggestion[] = [
    // Perú
    { name: "Lima", country: "Perú" },
    { name: "Arequipa", country: "Perú" },
    { name: "Cusco", country: "Perú" },
    { name: "Trujillo", country: "Perú" },
    { name: "Chiclayo", country: "Perú" },
    { name: "Piura", country: "Perú" },
    { name: "Huancayo", country: "Perú" },
    { name: "Iquitos", country: "Perú" },
    { name: "Tacna", country: "Perú" },
    { name: "Ica", country: "Perú" },
    { name: "Juliaca", country: "Perú" },
    { name: "Puno", country: "Perú" },
    { name: "Cajamarca", country: "Perú" },
    { name: "Ayacucho", country: "Perú" },
    { name: "Chimbote", country: "Perú" },
    { name: "Pucallpa", country: "Perú" },
    { name: "Tarapoto", country: "Perú" },
    { name: "Huánuco", country: "Perú" },
    { name: "Huaraz", country: "Perú" },
    { name: "Tumbes", country: "Perú" },
    { name: "Sullana", country: "Perú" },
    { name: "Moquegua", country: "Perú" },
    { name: "Abancay", country: "Perú" },
    { name: "Puerto Maldonado", country: "Perú" },
    { name: "Chachapoyas", country: "Perú" },
    { name: "Cerro de Pasco", country: "Perú" },
    // Latinoamérica y mercados hispanos
    { name: "Ciudad de México", country: "México" },
    { name: "Guadalajara", country: "México" },
    { name: "Monterrey", country: "México" },
    { name: "Bogotá", country: "Colombia" },
    { name: "Medellín", country: "Colombia" },
    { name: "Cali", country: "Colombia" },
    { name: "Cartagena", country: "Colombia" },
    { name: "Santiago", country: "Chile" },
    { name: "Valparaíso", country: "Chile" },
    { name: "Buenos Aires", country: "Argentina" },
    { name: "Córdoba", country: "Argentina" },
    { name: "Mendoza", country: "Argentina" },
    { name: "Quito", country: "Ecuador" },
    { name: "Guayaquil", country: "Ecuador" },
    { name: "La Paz", country: "Bolivia" },
    { name: "Santa Cruz de la Sierra", country: "Bolivia" },
    { name: "Montevideo", country: "Uruguay" },
    { name: "Asunción", country: "Paraguay" },
    { name: "San José", country: "Costa Rica" },
    { name: "Ciudad de Panamá", country: "Panamá" },
    { name: "Santo Domingo", country: "República Dominicana" },
    { name: "Madrid", country: "España" },
    { name: "Barcelona", country: "España" },
    { name: "Miami", country: "Estados Unidos" },
    { name: "Los Ángeles", country: "Estados Unidos" },
    { name: "Nueva York", country: "Estados Unidos" },
];

function normalizeSearch(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

export interface CityAutocompleteInputProps {
    id?: string;
    value: string;
    onChange: (value: string) => void;
    onSelect?: (city: string) => void;
    placeholder?: string;
    ariaLabel?: string;
    disabled?: boolean;
    exclude?: readonly string[];
    maxLength?: number;
    className?: string;
    inputClassName?: string;
}

export function CityAutocompleteInput({
    id,
    value,
    onChange,
    onSelect,
    placeholder = "Busca o escribe tu ciudad (ej. Lima, Bogotá, Madrid...)",
    ariaLabel = "Ciudad",
    disabled = false,
    exclude = [],
    maxLength = 60,
    className,
    inputClassName,
}: CityAutocompleteInputProps) {
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const listboxId = useId();

    const excludedSet = useMemo(() => new Set(exclude.map((c) => normalizeSearch(c))), [exclude]);

    const suggestions = useMemo(() => {
        const query = normalizeSearch(value);
        const available = CURATED_CITIES.filter((c) => !excludedSet.has(normalizeSearch(c.name)));
        if (!query) return available.slice(0, 8);
        const startsWith: CitySuggestion[] = [];
        const contains: CitySuggestion[] = [];
        for (const item of available) {
            const normName = normalizeSearch(item.name);
            const normCountry = normalizeSearch(item.country);
            if (normName.startsWith(query)) {
                startsWith.push(item);
            } else if (normName.includes(query) || normCountry.includes(query)) {
                contains.push(item);
            }
        }
        return [...startsWith, ...contains].slice(0, 8);
    }, [value, excludedSet]);

    const trimmed = value.trim();
    const hasExactMatch = useMemo(
        () => suggestions.some((s) => normalizeSearch(s.name) === normalizeSearch(trimmed)),
        [suggestions, trimmed],
    );
    const showCustomOption = trimmed.length >= 2 && !hasExactMatch && !excludedSet.has(normalizeSearch(trimmed));

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
                setActiveIndex(-1);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const selectCity = (city: string) => {
        const clean = city.trim();
        if (!clean) return;
        onChange(clean);
        onSelect?.(clean);
        setOpen(false);
        setActiveIndex(-1);
    };

    const totalItems = suggestions.length + (showCustomOption ? 1 : 0);

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            if (totalItems > 0) setActiveIndex((prev) => (prev + 1) % totalItems);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (totalItems > 0) setActiveIndex((prev) => (prev <= 0 ? totalItems - 1 : prev - 1));
        } else if (event.key === "Enter") {
            if (open && activeIndex >= 0 && activeIndex < suggestions.length) {
                event.preventDefault();
                selectCity(suggestions[activeIndex].name);
            } else if (open && showCustomOption && activeIndex === suggestions.length) {
                event.preventDefault();
                selectCity(trimmed);
            } else if (onSelect && trimmed.length >= 2) {
                event.preventDefault();
                selectCity(trimmed);
            } else {
                setOpen(false);
            }
        } else if (event.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
        }
    };

    return (
        <div ref={containerRef} className={cn("relative", className)}>
            <Icon
                icon="mdi:map-marker-outline"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-default-400"
            />
            <input
                id={id}
                type="text"
                role="combobox"
                aria-label={ariaLabel}
                aria-expanded={open}
                aria-controls={listboxId}
                aria-autocomplete="list"
                autoComplete="off"
                disabled={disabled}
                maxLength={maxLength}
                value={value}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                    onChange(e.target.value);
                    setOpen(true);
                    setActiveIndex(-1);
                }}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                className={cn(
                    "h-10 min-h-10 w-full rounded-xl border-2 border-default-300/90 dark:border-default-200 bg-content1 pl-9 pr-9 text-sm font-medium text-foreground placeholder:text-slate-400/85 dark:placeholder:text-slate-500 placeholder:font-normal shadow-xs outline-none transition-all hover:border-default-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50",
                    inputClassName,
                )}
            />
            {value && !disabled && (
                <button
                    type="button"
                    aria-label="Limpiar ciudad"
                    onClick={() => {
                        onChange("");
                        setOpen(true);
                        setActiveIndex(-1);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-default-500 transition-colors hover:bg-default-100 hover:text-foreground"
                >
                    <Icon icon="mdi:close" className="text-sm" />
                </button>
            )}

            {open && totalItems > 0 && !disabled && (
                <ul
                    id={listboxId}
                    role="listbox"
                    aria-label="Ciudades sugeridas"
                    className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-default-200 bg-content1 p-1.5 shadow-elevated ring-1 ring-black/5 dark:ring-white/10"
                >
                    {suggestions.map((item, idx) => {
                        const isActive = idx === activeIndex;
                        const isSelected = normalizeSearch(value) === normalizeSearch(item.name);
                        return (
                            <li
                                key={`${item.name}-${item.country}`}
                                role="option"
                                aria-selected={isSelected}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    selectCity(item.name);
                                }}
                                onMouseEnter={() => setActiveIndex(idx)}
                                className={cn(
                                    "flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors",
                                    isActive
                                        ? "bg-primary/15 text-foreground"
                                        : "hover:bg-default-100 text-foreground",
                                    isSelected && "font-semibold text-primary-text",
                                )}
                            >
                                <span className="inline-flex min-w-0 items-center gap-2 truncate">
                                    <Icon icon="mdi:map-marker-outline" className="shrink-0 text-sm text-default-500" />
                                    <span className="truncate">{item.name}</span>
                                </span>
                                <span className="shrink-0 text-xs text-default-500">{item.country}</span>
                            </li>
                        );
                    })}
                    {showCustomOption && (
                        <li
                            role="option"
                            aria-selected={false}
                            onMouseDown={(e) => {
                                e.preventDefault();
                                selectCity(trimmed);
                            }}
                            onMouseEnter={() => setActiveIndex(suggestions.length)}
                            className={cn(
                                "flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors border-t border-default-200 mt-1 pt-2 font-medium",
                                activeIndex === suggestions.length
                                    ? "bg-primary/15 text-primary-text"
                                    : "text-primary-text hover:bg-default-100",
                            )}
                        >
                            <Icon icon="mdi:plus-circle-outline" className="shrink-0 text-base" />
                            <span className="truncate">Usar &laquo;{trimmed}&raquo;</span>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
