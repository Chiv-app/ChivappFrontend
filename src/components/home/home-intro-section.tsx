"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon } from "@iconify/react";
import MusicianCard from "@/components/layout/musician-card";
import EmptyMusiciansState from "@/components/musicians/empty-musicians-state";
import { getMusicians } from "@/lib/musicians";
import type { MusicianCard as MusicianCardModel } from "@/types/ui/musician";
import { motion } from "framer-motion";

const HOME_MUSICIANS_LIMIT = 5;

type Props = {
    musicians: MusicianCardModel[];
    hasMoreMusicians?: boolean;
};

const QUICK_CATEGORIES = [
    { label: "Ver todos", href: "/musicians" },
    { label: "Mariachis", href: "/musicians?genre=Mariachi" },
    { label: "Salsa y Cumbia", href: "/musicians?genre=Salsa" },
    { label: "Orquestas", href: "/musicians?genre=Orquesta" },
    { label: "DJs", href: "/musicians?genre=DJ" },
    { label: "Bandas de rock", href: "/musicians?genre=Rock" },
    { label: "Jazz y acústico", href: "/musicians?genre=Jazz" },
];

export default function HomeIntroSection({
    musicians: initialMusicians,
    hasMoreMusicians: initialHasMore = false,
}: Props) {
    const [musicians, setMusicians] = useState<MusicianCardModel[]>(initialMusicians);
    const [hasMoreMusicians, setHasMoreMusicians] = useState(initialHasMore);
    const [isRecovering, setIsRecovering] = useState(initialMusicians.length === 0);

    useEffect(() => {
        if (initialMusicians.length > 0) return;
        let cancelled = false;

        async function loadWithRetry() {
            try {
                const list = await getMusicians({ limit: HOME_MUSICIANS_LIMIT + 1 });
                if (!cancelled) {
                    setMusicians(list.slice(0, HOME_MUSICIANS_LIMIT));
                    setHasMoreMusicians(list.length > HOME_MUSICIANS_LIMIT);
                    setIsRecovering(false);
                }
            } catch {
                // Reintento breve por si el backend estaba despertando (cold start).
                await new Promise((r) => window.setTimeout(r, 1500));
                if (cancelled) return;
                try {
                    const list = await getMusicians({ limit: HOME_MUSICIANS_LIMIT + 1 });
                    if (!cancelled) {
                        setMusicians(list.slice(0, HOME_MUSICIANS_LIMIT));
                        setHasMoreMusicians(list.length > HOME_MUSICIANS_LIMIT);
                    }
                } catch {
                    // Mantener estado vacío si ambos intentos fallan.
                } finally {
                    if (!cancelled) setIsRecovering(false);
                }
            }
        }

        void loadWithRetry();
        return () => {
            cancelled = true;
        };
    }, [initialMusicians.length]);
    return (
        <section
            id="musicians"
            className="w-full px-3 sm:px-6 pb-32"
        >
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                className="mb-10 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-6 px-2"
            >
                <div>
                    <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-2 text-foreground">
                        Artistas destacados
                    </h2>
                    <p className="text-default-500 text-lg">
                        Descubre el talento mejor valorado por la comunidad.
                    </p>
                </div>

                <nav
                    aria-label="Categorías rápidas de músicos"
                    className="flex flex-wrap gap-2"
                >
                    {QUICK_CATEGORIES.map((category) => (
                        <Link
                            key={category.label}
                            href={category.href}
                            className="px-5 py-2.5 rounded-full bg-content1 border border-default-200/70 text-sm font-semibold text-foreground hover:bg-default-100 transition-colors shadow-soft inline-flex items-center min-h-11"
                        >
                            {category.label}
                        </Link>
                    ))}
                </nav>
            </motion.div>

            {isRecovering ? (
                <div
                    aria-busy="true"
                    aria-label="Cargando artistas destacados"
                    className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6"
                >
                    {[0, 1, 2, 3].map((idx) => (
                        <div
                            key={idx}
                            className="h-80 rounded-3xl bg-content1 border border-default-200/70 animate-pulse"
                        />
                    ))}
                </div>
            ) : musicians.length === 0 ? (
                <EmptyMusiciansState />
            ) : (
                <motion.div
                    initial={{ opacity: 0 }}
                    whileInView={{ opacity: 1 }}
                    viewport={{ once: true }}
                    transition={{ staggerChildren: 0.1 }}
                    className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6 items-start"
                >
                    {musicians.map((m, i) => (
                        <motion.div
                            key={m.id}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: i * 0.05 }}
                            className="min-w-0 w-full"
                        >
                            <MusicianCard
                                musician={m}
                                index={i}
                                size="large"
                                priority={i < 2}
                            />
                        </motion.div>
                    ))}
                </motion.div>
            )}

            {hasMoreMusicians ? (
                <div className="flex justify-center mt-12 sm:mt-16">
                    <Link
                        href="/musicians"
                        className="inline-flex items-center gap-2 rounded-full border border-default-200/70 bg-content1/80 backdrop-blur-md px-8 py-4 font-bold text-foreground shadow-soft hover:shadow-elevated hover:-translate-y-1 transition-all"
                    >
                        Explorar todos los artistas
                        <Icon
                            icon="material-symbols:arrow-forward"
                            width={20}
                            aria-hidden="true"
                        />
                    </Link>
                </div>
            ) : null}
        </section>
    );
}
