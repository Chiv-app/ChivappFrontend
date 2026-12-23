"use client";

import { useState } from "react";
import { Button, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import { InlineNotice } from "./shared";

export const MAX_BLOCKED = 1000;

/** Mismo formato que guarda el servidor: solo dígitos y sin el 51 de los celulares peruanos. */
export function blockedPhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length === 11 && digits.startsWith("519")) return digits.slice(2);
  return digits.length >= 7 && digits.length <= 15 ? digits : "";
}

export type BlockedContacts = {
  phones: string[];
  labels: Record<string, string>;
};

/** Suma contactos sin repetir números; el nombre nuevo reemplaza al anterior. */
export function addBlocked(
  current: BlockedContacts,
  contacts: { phone: string; name?: string }[],
): BlockedContacts {
  const phones = [...current.phones];
  const labels = { ...current.labels };
  for (const c of contacts) {
    const phone = blockedPhone(c.phone);
    if (!phone) continue;
    if (!phones.includes(phone)) phones.push(phone);
    if (c.name?.trim()) labels[phone] = c.name.trim().slice(0, 80);
  }
  return { phones, labels };
}

export function removeBlocked(
  current: BlockedContacts,
  phone: string,
): BlockedContacts {
  const labels = { ...current.labels };
  delete labels[phone];
  return { phones: current.phones.filter((p) => p !== phone), labels };
}

/** Lista de números a los que el asistente no responde: agregar con nombre, buscar y quitar. */
export default function BlockedList({
  blocked,
  onSave,
}: {
  blocked: BlockedContacts;
  /** Devuelve true si se guardó. */
  onSave: (next: BlockedContacts) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const clean = blockedPhone(phone);
    if (!clean) {
      setError("Escribe un número válido, por ejemplo 999 888 777.");
      return;
    }
    if (blocked.phones.includes(clean) && !name.trim()) {
      setError("Ese número ya está bloqueado.");
      return;
    }
    if (
      blocked.phones.length >= MAX_BLOCKED &&
      !blocked.phones.includes(clean)
    ) {
      setError(`Llegaste al máximo de ${MAX_BLOCKED} números.`);
      return;
    }
    setError(null);
    setBusy("add");
    try {
      if (await onSave(addBlocked(blocked, [{ phone: clean, name }]))) {
        setName("");
        setPhone("");
      }
    } finally {
      setBusy(null);
    }
  };

  const remove = async (target: string) => {
    setBusy(target);
    try {
      await onSave(removeBlocked(blocked, target));
    } finally {
      setBusy(null);
    }
  };

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const visible = blocked.phones.filter(
    (p) =>
      !q ||
      (digits && p.includes(digits)) ||
      (blocked.labels[p] || "").toLowerCase().includes(q),
  );

  return (
    <div className="flex flex-col gap-3">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        className="flex flex-col gap-2 sm:grid sm:grid-cols-2"
      >
        <Input
          label="Número"
          size="sm"
          variant="bordered"
          type="tel"
          inputMode="tel"
          placeholder="999 888 777"
          value={phone}
          onValueChange={setPhone}
        />
        <Input
          label="Nombre (opcional)"
          size="sm"
          variant="bordered"
          maxLength={80}
          placeholder="Ej. Mamá"
          value={name}
          onValueChange={setName}
        />
        <Button
          type="submit"
          color="primary"
          className="min-h-11 font-semibold sm:col-span-2"
          isLoading={busy === "add"}
          isDisabled={!phone.trim() || (busy !== null && busy !== "add")}
        >
          Bloquear número
        </Button>
      </form>
      {error && <InlineNotice>{error}</InlineNotice>}

      {blocked.phones.length > 5 && (
        <Input
          aria-label="Buscar en bloqueados"
          placeholder="Buscar por nombre o número"
          variant="bordered"
          classNames={{ inputWrapper: "min-h-11" }}
          startContent={
            <Icon icon="lucide:search" width={16} className="text-default-500" />
          }
          value={query}
          onValueChange={setQuery}
        />
      )}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-default-200 p-5 text-center text-sm text-default-500">
          {blocked.phones.length === 0
            ? "No bloqueaste a nadie: tu asistente responde a todos."
            : "Ningún bloqueado coincide con tu búsqueda."}
        </p>
      ) : (
        <ul
          aria-label="Números bloqueados"
          className="flex max-h-72 flex-col divide-y divide-default-200/70 overflow-y-auto rounded-2xl border border-default-200/80 bg-content1"
        >
          {visible.map((p) => (
            <li
              key={p}
              className="flex items-center justify-between gap-2 py-1.5 pl-3.5 pr-1.5"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-foreground">
                  {blocked.labels[p] || p}
                </span>
                {blocked.labels[p] && (
                  <span className="block text-xs tabular-nums text-default-500">
                    {p}
                  </span>
                )}
              </span>
              <Button
                variant="light"
                color="danger"
                className="min-h-11 shrink-0"
                aria-label={`Quitar de bloqueados a ${blocked.labels[p] || p}`}
                isLoading={busy === p}
                isDisabled={busy !== null && busy !== p}
                onPress={() => void remove(p)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
