"use client";

import { useState } from "react";
import { Button, Input } from "@heroui/react";
import { addHoursToTime, formatClock, hoursBetween } from "@/lib/event-duration";

const QUICK_HOURS = [1, 2, 3, 4];

type Props = {
    startTime: string;
    endTime: string;
    onChange: (endTime: string) => void;
    error?: string | null;
};

/** Duración en un toque. La hora de fin sale sola y se puede escribir otra. */
export default function EventDurationField({ startTime, endTime, onChange, error }: Props) {
    const hours = hoursBetween(startTime, endTime);
    const isQuick = hours != null && QUICK_HOURS.includes(hours);
    const [other, setOther] = useState(false);
    const showOther = other || (hours != null && !isQuick);

    return (
        <div role="group" aria-label="Duración" className="flex flex-col gap-2">
            <span className="text-sm text-foreground">Duración</span>
            <div className="grid max-w-sm grid-cols-5 gap-2">
                {QUICK_HOURS.map((value) => {
                    const selected = !showOther && hours === value;
                    return (
                        <Button
                            key={value}
                            type="button"
                            variant={selected ? "solid" : "bordered"}
                            color={selected ? "primary" : "default"}
                            radius="full"
                            className="min-w-0 px-2"
                            aria-pressed={selected}
                            isDisabled={!startTime}
                            onPress={() => {
                                setOther(false);
                                onChange(addHoursToTime(startTime, value));
                            }}
                        >
                            {value} h
                        </Button>
                    );
                })}
                <Button
                    type="button"
                    variant={showOther ? "solid" : "bordered"}
                    color={showOther ? "primary" : "default"}
                    radius="full"
                    aria-pressed={showOther}
                    className="min-w-0 px-2"
                    isDisabled={!startTime}
                    onPress={() => setOther(true)}
                >
                    Otra
                </Button>
            </div>
            {showOther ? (
                <Input
                    className="max-w-48"
                    label="Hora de fin"
                    labelPlacement="outside"
                    type="time"
                    value={endTime}
                    onValueChange={onChange}
                    isInvalid={Boolean(error)}
                    errorMessage={error}
                    variant="bordered"
                    radius="lg"
                />
            ) : null}
            <p className="text-sm text-default-500" aria-live="polite">
                {!startTime
                    ? "Primero elige la hora de inicio."
                    : hours != null
                      ? `Termina a las ${formatClock(endTime)}${endTime < startTime ? " del día siguiente" : ""}`
                      : "Elige cuánto dura para bloquear bien tu agenda."}
            </p>
        </div>
    );
}
