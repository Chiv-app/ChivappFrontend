"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Card, CardBody, Chip, Progress } from "@heroui/react";
import { Icon } from "@iconify/react";
import { getMusicianProfile } from "@/lib/profiles";
import type { MusicianProfileOut } from "@/types/api";

type ProMilestone = {
    key: string;
    label: string;
    done: boolean;
    href: string;
};

export default function ProfessionalProfileBar() {
    const [profile, setProfile] = useState<MusicianProfileOut | null>(null);

    useEffect(() => {
        let cancelled = false;
        getMusicianProfile()
            .then((data) => {
                if (!cancelled) setProfile(data);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    if (!profile || profile.is_ensemble_only || profile.status !== "published") {
        return null;
    }

    const milestones: ProMilestone[] = [
        {
            key: "photo",
            label: "Foto de perfil",
            done: Boolean(profile.profile_image_url),
            href: "/musician/onboarding?mode=pro&step=foto",
        },
        {
            key: "bio",
            label: "Biografía",
            done: Boolean(profile.bio && profile.bio.trim().length >= 40),
            href: "/musician/onboarding?mode=pro&step=bio",
        },
        {
            key: "video",
            label: "Video de muestra",
            done: Boolean(profile.videos && profile.videos.length > 0),
            href: "/musician/profile?section=media",
        },
        {
            key: "repertoire",
            label: "Repertorio",
            done: Boolean(
                (profile.repertoire && profile.repertoire.length > 0) ||
                    (profile.songs && profile.songs.length > 0),
            ),
            href: "/musician/profile?section=repertoire",
        },
        {
            key: "identity",
            label: "Documento (etiqueta «Verificado»)",
            done: Boolean(profile.id_document_url),
            href: "/musician/onboarding?mode=pro&step=dni",
        },
    ];

    const completedCount = milestones.filter((m) => m.done).length;
    const totalCount = milestones.length;
    if (completedCount >= totalCount) {
        return null;
    }

    const percent = Math.round(((completedCount + 2) / (totalCount + 2)) * 100);
    const missing = milestones.filter((m) => !m.done);

    return (
        <Card className="border border-primary/25 bg-primary/5 shadow-soft rounded-3xl">
            <CardBody className="p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <Icon
                            icon="lucide:sparkles"
                            width={18}
                            className="text-primary-text shrink-0"
                        />
                        <p className="text-sm font-bold text-foreground">
                            Nivel de Perfil Profesional: {percent} %
                        </p>
                    </div>
                    <Button
                        as={Link}
                        href={missing[0]?.href ?? "/musician/onboarding?mode=pro"}
                        size="sm"
                        color="primary"
                        variant="flat"
                        radius="full"
                        className="font-semibold shrink-0 whitespace-nowrap"
                    >
                        Completar perfil
                    </Button>
                </div>

                <Progress
                    aria-label="Progreso de perfil profesional"
                    value={percent}
                    color="primary"
                    size="sm"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-default-600 mr-1">
                        Sube al Top agregando:
                    </span>
                    {missing.map((item) => (
                        <Link key={item.key} href={item.href}>
                            <Chip
                                size="sm"
                                variant="flat"
                                color="default"
                                className="text-xs hover:bg-primary/15 transition-colors cursor-pointer"
                                startContent={<Icon icon="lucide:plus" width={12} />}
                            >
                                {item.label}
                            </Chip>
                        </Link>
                    ))}
                </div>
            </CardBody>
        </Card>
    );
}
