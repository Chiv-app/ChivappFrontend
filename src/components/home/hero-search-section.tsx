"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Icon } from "@iconify/react";
import { useRouter } from "next/navigation";
import { todayPeruIso } from "@/lib/date-utils";
import type { PlatformStatsOut } from "@/types/api";

const HERO_HEADLINES: Array<{
    prefix: string;
    highlight: string;
    suffix: string;
}> = [
    {
        prefix: "Contrata ",
        highlight: "músicos y bandas en vivo",
        suffix: " en Perú",
    },
    {
        prefix: "",
        highlight: "Mariachis, orquestas y DJs",
        suffix: " para bodas y fiestas",
    },
    {
        prefix: "",
        highlight: "Servicios musicales verificados",
        suffix: " para tu evento",
    },
    {
        prefix: "Reserva ",
        highlight: "agrupaciones musicales",
        suffix: " con pago protegido",
    },
    {
        prefix: "Cotiza ",
        highlight: "serenatas y shows en vivo",
        suffix: " en minutos",
    },
];

const HERO_CITIES = ["Lima", "Arequipa", "Cusco", "Trujillo", "Piura", "Chiclayo"];
const HERO_STYLES = ["Mariachi", "Orquesta", "Salsa", "Cumbia", "DJ", "Rock", "Jazz", "Música criolla"];

type Props = {
    stats?: PlatformStatsOut | null;
};

export default function HeroSearchSection({ stats = null }: Props) {
    const router = useRouter();
    const prefersReducedMotion = useReducedMotion();

    const [headlineIndex, setHeadlineIndex] = useState(0);
    const [isHeadlinePaused, setIsHeadlinePaused] = useState(false);
    const [location, setLocation] = useState("");
    const [style, setStyle] = useState("");
    const [eventDate, setEventDate] = useState("");

    useEffect(() => {
        if (prefersReducedMotion || isHeadlinePaused) return;
        const interval = window.setInterval(() => {
            setHeadlineIndex((prev) => (prev + 1) % HERO_HEADLINES.length);
        }, 3800);
        return () => window.clearInterval(interval);
    }, [prefersReducedMotion, isHeadlinePaused]);

    const currentHeadline = HERO_HEADLINES[headlineIndex];

    function handleSearch(e?: React.FormEvent) {
        e?.preventDefault();
        const params = new URLSearchParams();
        if (location.trim()) params.append("location", location.trim());
        if (style.trim()) params.append("q", style.trim());
        if (eventDate.trim()) params.append("available_date", eventDate.trim());
        const qs = params.toString();
        router.push(qs ? `/musicians?${qs}` : "/musicians");
    }

    const showStats =
        stats !== null &&
        (stats.musicians_count > 0 || stats.completed_bookings_count > 0 || (stats.average_rating ?? 0) > 0);

    return (
        <section className="relative w-full pt-28 sm:pt-36 pb-14 flex flex-col justify-center items-center px-4 text-center overflow-hidden">
            {/* Background Glow */}
            <div className="absolute inset-0 top-0 pointer-events-none -z-10" aria-hidden="true">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[600px] bg-primary/15 rounded-full blur-[120px] opacity-70" />
            </div>

            <div className="relative z-20 max-w-5xl mx-auto flex flex-col items-center w-full">
                <p className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3.5 py-1 text-xs font-semibold text-primary-text mb-4">
                    Músicos, agrupaciones y DJs verificados en Perú
                </p>

                <h1
                    onMouseEnter={() => setIsHeadlinePaused(true)}
                    onMouseLeave={() => setIsHeadlinePaused(false)}
                    onFocus={() => setIsHeadlinePaused(true)}
                    onBlur={() => setIsHeadlinePaused(false)}
                    className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.1] mb-3 text-balance text-foreground min-h-[3.4em] sm:min-h-[2.3em] flex items-center justify-center"
                >
                    <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                            key={headlineIndex}
                            initial={
                                prefersReducedMotion
                                    ? false
                                    : { opacity: 0, y: 12 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            exit={
                                prefersReducedMotion
                                    ? undefined
                                    : { opacity: 0, y: -12 }
                            }
                            transition={{
                                duration: 0.35,
                                ease: [0.16, 1, 0.3, 1],
                            }}
                            className="inline-block"
                        >
                            {currentHeadline.prefix}
                            <span className="text-primary-text">
                                {currentHeadline.highlight}
                            </span>
                            {currentHeadline.suffix}
                        </motion.span>
                    </AnimatePresence>
                </h1>

                <div className="min-h-[44px] flex items-center justify-center gap-2 mb-3 px-4">
                    <p className="text-lg sm:text-xl md:text-2xl font-semibold text-primary-text text-balance">
                        La banda sonora de tus mejores momentos.
                    </p>
                </div>

                <p className="text-base sm:text-lg md:text-xl text-default-600 max-w-2xl mb-10 text-pretty px-4">
                    Explora mariachis, solistas, bandas, orquestas, DJs y agrupaciones musicales. Pide tu cotización al instante y reserva con pagos protegidos.
                </p>

                {/* Search Form Pill */}
                <form
                    onSubmit={handleSearch}
                    role="search"
                    aria-label="Buscar músicos por ubicación, estilo y fecha"
                    className="flex flex-col sm:flex-row items-stretch sm:items-center w-full max-w-5xl bg-content1 border border-default-200/80 sm:rounded-full rounded-3xl p-2.5 shadow-elevated backdrop-blur-xl"
                >
                    <label
                        htmlFor="hero-location"
                        className="flex-1 flex items-center w-full px-4 sm:px-5 border-b sm:border-b-0 sm:border-r border-default-200 hover:bg-default-100/70 sm:rounded-l-full rounded-t-2xl sm:rounded-tr-none transition-colors py-2.5 cursor-text focus-within:bg-default-100 focus-within:outline-2 focus-within:outline-focus"
                    >
                        <Icon
                            icon="material-symbols:location-on-outline"
                            className="text-2xl mr-3 text-primary-text shrink-0"
                            aria-hidden="true"
                        />
                        <span className="text-left w-full overflow-hidden flex flex-col">
                            <span className="text-xs font-semibold text-foreground">
                                Ubicación
                            </span>
                            <input
                                id="hero-location"
                                name="location"
                                type="text"
                                list="hero-city-suggestions"
                                autoComplete="address-level2"
                                enterKeyHint="search"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                placeholder="Ej. Lima, Arequipa, Cusco"
                                className="bg-transparent border-none text-base sm:text-sm text-foreground w-full p-0 m-0 focus-visible:outline-none"
                            />
                            <datalist id="hero-city-suggestions">
                                {HERO_CITIES.map((c) => (
                                    <option key={c} value={c} />
                                ))}
                            </datalist>
                        </span>
                    </label>

                    <label
                        htmlFor="hero-style"
                        className="flex-1 flex items-center w-full px-4 sm:px-5 border-b sm:border-b-0 sm:border-r border-default-200 hover:bg-default-100/70 transition-colors py-2.5 cursor-text focus-within:bg-default-100 focus-within:outline-2 focus-within:outline-focus"
                    >
                        <Icon
                            icon="material-symbols:library-music-outline"
                            className="text-2xl mr-3 text-primary-text shrink-0"
                            aria-hidden="true"
                        />
                        <span className="text-left w-full overflow-hidden flex flex-col">
                            <span className="text-xs font-semibold text-foreground">
                                Estilo o agrupación
                            </span>
                            <input
                                id="hero-style"
                                name="q"
                                type="search"
                                list="hero-style-suggestions"
                                enterKeyHint="search"
                                value={style}
                                onChange={(e) => setStyle(e.target.value)}
                                placeholder="Ej. Mariachi, Rock, Salsa, DJ"
                                className="bg-transparent border-none text-base sm:text-sm text-foreground w-full p-0 m-0 focus-visible:outline-none"
                            />
                            <datalist id="hero-style-suggestions">
                                {HERO_STYLES.map((s) => (
                                    <option key={s} value={s} />
                                ))}
                            </datalist>
                        </span>
                    </label>

                    <label
                        htmlFor="hero-date"
                        className="flex-1 flex items-center w-full px-4 sm:px-5 hover:bg-default-100/70 transition-colors py-2.5 rounded-b-2xl sm:rounded-none cursor-text focus-within:bg-default-100 focus-within:outline-2 focus-within:outline-focus"
                    >
                        <Icon
                            icon="material-symbols:calendar-month-outline-rounded"
                            className="text-2xl mr-3 text-primary-text shrink-0"
                            aria-hidden="true"
                        />
                        <span className="text-left w-full overflow-hidden flex flex-col">
                            <span className="text-xs font-semibold text-foreground">
                                Fecha (opcional)
                            </span>
                            <input
                                id="hero-date"
                                name="available_date"
                                type="date"
                                min={todayPeruIso()}
                                data-empty={eventDate === "" ? "true" : undefined}
                                value={eventDate}
                                onChange={(e) => setEventDate(e.target.value)}
                                className="bg-transparent border-none text-base sm:text-sm text-foreground w-full p-0 m-0 focus-visible:outline-none"
                            />
                        </span>
                    </label>

                    <button
                        type="submit"
                        className="w-full sm:w-auto sm:min-w-14 h-12 sm:h-14 mt-2 sm:mt-0 px-6 sm:px-5 rounded-2xl sm:rounded-full bg-primary text-primary-foreground font-bold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform shrink-0 shadow-lg cursor-pointer"
                        aria-label="Buscar músicos"
                    >
                        <Icon
                            icon="material-symbols:search-rounded"
                            width={24}
                            height={24}
                            aria-hidden="true"
                        />
                        <span className="sm:hidden">Buscar músicos</span>
                    </button>
                </form>

                {showStats && stats && (
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs sm:text-sm text-default-600">
                        {stats.musicians_count > 0 && (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <strong className="font-bold text-foreground">{stats.musicians_count}</strong>{" "}
                                {stats.musicians_count === 1 ? "artista verificado" : "artistas verificados"}
                            </span>
                        )}
                        {stats.completed_bookings_count > 0 && (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <strong className="font-bold text-foreground">{stats.completed_bookings_count}</strong>{" "}
                                {stats.completed_bookings_count === 1 ? "evento completado" : "eventos completados"}
                            </span>
                        )}
                        {stats.average_rating !== null && stats.average_rating > 0 && (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <strong className="font-bold text-foreground">
                                    ★ {stats.average_rating.toFixed(1)}
                                </strong>{" "}
                                calificación promedio
                            </span>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
