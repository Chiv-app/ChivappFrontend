"use client";

import { useState } from "react";
import { Button, Card, CardBody, Chip, Input } from "@heroui/react";
import { Icon } from "@iconify/react";
import type {
  MusicianWhatsAppChannelOut,
  MusicianWhatsAppChannelUpdate,
} from "@/lib/assistant";
import BlockedList, { type BlockedContacts } from "./blocked-list";
import { SettingSwitch } from "./pricing-section";
import { InlineNotice, SectionCard, formatShortDate } from "./shared";

/** Aviso de que Meta retiró el acceso, con el botón para volver a conectar. */
export function ReconnectBanner({
  channel,
  connecting,
  onConnect,
}: {
  channel: MusicianWhatsAppChannelOut;
  connecting: boolean;
  onConnect: () => void;
}) {
  if (!channel.needs_reconnect) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-4 py-3"
    >
      <div className="min-w-0 flex-1 basis-60 text-sm text-danger-700">
        <p className="font-bold">Tu WhatsApp se desconectó</p>
        <p>
          {channel.last_error_message ||
            "Tu asistente no puede responder hasta que vuelvas a conectarlo."}
          {channel.last_error_at
            ? ` Desde el ${formatShortDate(channel.last_error_at)}.`
            : ""}{" "}
          Los mensajes que llegaron siguen en Conversaciones.
        </p>
      </div>
      {channel.embedded_signup_available ? (
        <Button
          color="danger"
          radius="full"
          className="min-h-11 font-bold"
          isLoading={connecting}
          onPress={onConnect}
        >
          Reconectar
        </Button>
      ) : (
        <p className="text-sm text-danger-700">
          Escríbenos desde «Ayuda» para volver a conectarlo.
        </p>
      )}
    </div>
  );
}

export default function WhatsAppTab({
  channel,
  connecting,
  onConnect,
  onDisconnect,
  onChannelChange,
  blocked,
  onSaveBlocked,
  onOpenBlocked,
  onUploadFileClick,
}: {
  channel: MusicianWhatsAppChannelOut;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  /** Devuelve true si se guardó. */
  onChannelChange: (patch: MusicianWhatsAppChannelUpdate) => Promise<boolean>;
  blocked: BlockedContacts;
  onSaveBlocked: (next: BlockedContacts) => Promise<boolean>;
  onOpenBlocked: () => void;
  onUploadFileClick: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [phoneNumberId, setPhoneNumberId] = useState(
    channel.phone_number_id || "",
  );
  const [wabaId, setWabaId] = useState(channel.waba_id || "");
  const [displayPhone, setDisplayPhone] = useState(channel.display_phone || "");
  const [accessToken, setAccessToken] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  const change = async (patch: MusicianWhatsAppChannelUpdate) => {
    setBusy(true);
    try {
      await onChannelChange(patch);
    } finally {
      setBusy(false);
    }
  };

  const saveManual = async () => {
    setSavingManual(true);
    try {
      const saved = await onChannelChange({
        phone_number_id: phoneNumberId.trim() || null,
        waba_id: wabaId.trim() || null,
        display_phone: displayPhone.trim() || null,
        access_token: accessToken.trim() || undefined,
      });
      if (saved) setAccessToken("");
    } finally {
      setSavingManual(false);
    }
  };

  const connected = Boolean(channel.phone_number_id);

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <Card className="border border-default-200 shadow-xs">
          <CardBody className="flex flex-col gap-4 p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Icon
                    icon="mdi:whatsapp"
                    className="text-emerald-600"
                    width={20}
                    aria-hidden="true"
                  />
                  Tu WhatsApp Business
                </h2>
                <p className="mt-1 text-xs text-default-500 sm:text-sm">
                  El asistente responde desde tu propio número y conoce todos
                  tus perfiles publicados en Chivapp.
                </p>
              </div>
              <Chip
                size="sm"
                variant="flat"
                className="shrink-0"
                color={
                  channel.needs_reconnect
                    ? "danger"
                    : connected
                      ? "success"
                      : "warning"
                }
              >
                {channel.needs_reconnect
                  ? "Hay que reconectar"
                  : connected
                    ? "Conectado"
                    : "Sin conectar"}
              </Chip>
            </div>

            {connected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default-200 bg-default-50 p-3.5">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-bold text-foreground">
                      {channel.display_phone || "Número conectado"}
                    </p>
                    <p className="text-xs text-default-600">
                      Responde cuando un cliente te escribe a este número. Nunca
                      inicia la conversación.
                    </p>
                  </div>
                  <Button
                    color="danger"
                    variant="flat"
                    radius="full"
                    className="min-h-11 shrink-0"
                    isDisabled={connecting}
                    onPress={onDisconnect}
                  >
                    Desconectar
                  </Button>
                </div>
                {!channel.needs_reconnect && channel.last_error_message && (
                  <InlineNotice tone="warning">
                    <strong>Último problema de envío:</strong>{" "}
                    {channel.last_error_message}
                  </InlineNotice>
                )}
                    <div className="rounded-2xl border border-default-200/80 bg-default-50/60 p-4 flex flex-col gap-2.5">
                      <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Icon
                          icon="lucide:sparkles"
                          className="text-primary"
                          width={15}
                          aria-hidden="true"
                        />
                        Funciones activas en tu WhatsApp
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-default-600">
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Entiende a tus clientes:</strong>{" "}
                            mensajes de texto, audios, ubicación y fotos con descripción
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Junta mensajes seguidos:</strong>{" "}
                            espera unos segundos y responde todo de una vez
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Atención visible:</strong>{" "}
                            marca los mensajes como leídos y muestra «escribiendo…»
                          </span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Icon
                            icon="lucide:check-circle-2"
                            className="text-success shrink-0 mt-0.5"
                            width={14}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="text-foreground">Comparte lo necesario:</strong>{" "}
                            fotos, ubicación y el enlace de pago
                          </span>
                        </div>
                      </div>
                    </div>
              </>
            ) : channel.embedded_signup_available ? (
                  <div className="rounded-xl border border-default-200 bg-default-50 p-3.5 flex flex-col gap-2">
                    <p className="text-xs text-default-600">
                      Conecta el número de tu app WhatsApp Business sin perder
                      tus chats: seguirás escribiendo desde tu celular y el
                      asistente contestará a quienes te pregunten por tu tarifa.
                      Si respondes tú en una conversación, el asistente se pausa
                      en ella.
                    </p>
                    <ul className="list-disc pl-5 text-xs text-default-600 flex flex-col gap-1">
                      <li>
                        Usa la app <strong>WhatsApp Business</strong> (no el
                        WhatsApp personal), versión actualizada.
                      </li>
                      <li>
                        Meta te pedirá entrar con Facebook y elegir o crear tu
                        negocio.
                      </li>
                      <li>
                        Al conectar, se cierran los dispositivos vinculados (los
                        puedes volver a vincular), y los mensajes temporales,
                        &quot;ver una vez&quot; y las listas de difusión pasan a
                        funcionar de forma limitada.
                      </li>
                      <li>
                        Abre tu app de WhatsApp Business al menos cada dos
                        semanas, o Meta desconectará el asistente.
                      </li>
                      <li>
                        Los primeros 1.000 mensajes del asistente cada mes son
                        gratis. Si lo superas, Meta te cobra a ti con la
                        tarjeta que registres en tu cuenta de WhatsApp
                        Business.
                      </li>
                    </ul>
                <Button
                  color="success"
                  className="min-h-11 self-start font-semibold text-white"
                  isLoading={connecting}
                  onPress={onConnect}
                  startContent={
                    connecting ? undefined : (
                      <Icon icon="mdi:whatsapp" width={18} />
                    )
                  }
                >
                  Conectar WhatsApp
                </Button>
              </div>
            ) : (
              <p className="text-sm text-default-500">
                Estamos activando la conexión con WhatsApp. Te avisaremos cuando
                puedas conectar tu número.
              </p>
            )}

                {/* Solo para pruebas internas: en producción la variable no existe y los músicos no lo ven. */}
                {process.env.NEXT_PUBLIC_WHATSAPP_MANUAL_CONNECT === "true" && (
                <details className="group">
                  <summary className="cursor-pointer text-xs font-semibold text-default-500 select-none">
                    Conexión manual (solo pruebas internas)
                  </summary>
                  <div className="flex flex-col gap-4 pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Phone Number ID (Meta)"
                    labelPlacement="outside"
                    placeholder="Ej. 105928374651928"
                    value={phoneNumberId}
                    onValueChange={setPhoneNumberId}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                  <Input
                    label="WhatsApp Business Account ID (WABA)"
                    labelPlacement="outside"
                    placeholder="Ej. 109283746519283"
                    value={wabaId}
                    onValueChange={setWabaId}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Número visible (Display Phone)"
                    labelPlacement="outside"
                    placeholder="Ej. +51 987 654 321"
                    type="tel"
                    inputMode="tel"
                    value={displayPhone}
                    onValueChange={setDisplayPhone}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                  <Input
                    label={
                      channel.has_access_token
                        ? "Access Token permanente (ya guardado)"
                        : "Access Token de Meta Cloud API"
                    }
                    labelPlacement="outside"
                    type="password"
                    placeholder="EAAB..."
                    value={accessToken}
                    onValueChange={setAccessToken}
                    variant="bordered"
                    radius="lg"
                    size="sm"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    color="primary"
                    isLoading={savingManual}
                    onPress={() => void saveManual()}
                  >
                    Guardar conexión de WhatsApp
                  </Button>
                </div>
                  </div>
                </details>
                )}
          </CardBody>
        </Card>

        <SectionCard
          title="Cuándo responde"
          icon="lucide:toggle-right"
          subtitle="Se guarda al instante."
        >
          <SettingSwitch
            title="Responder automáticamente en WhatsApp"
            hint="Apágalo un rato si quieres atender tú todos los chats."
            selected={channel.is_active}
            disabled={busy}
            onChange={(is_active) => void change({ is_active })}
          />
          <SettingSwitch
            title="Pausar la IA cuando yo escribo desde mi celular"
            hint="Calla 10 minutos en ese chat. Si te pasó la conversación, no vuelve hasta que pulses «Reactivar IA»."
            selected={channel.auto_pause_on_human_reply}
            disabled={busy}
            onChange={(auto_pause_on_human_reply) =>
              void change({ auto_pause_on_human_reply })
            }
          />
        </SectionCard>
      </div>

      <SectionCard
        title={`Números bloqueados (${blocked.phones.length})`}
        icon="lucide:shield-ban"
        subtitle="Tu asistente responde a todos los que te escriben, menos a los números de esta lista. También puedes bloquear desde cada chat."
      >
        <BlockedList blocked={blocked} onSave={onSaveBlocked} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="flat"
            className="min-h-11"
            startContent={<Icon icon="lucide:messages-square" width={16} />}
            onPress={onOpenBlocked}
          >
            Elegir de mis chats
          </Button>
          <Button
            variant="flat"
            className="min-h-11"
            startContent={<Icon icon="lucide:upload" width={16} />}
            onPress={onUploadFileClick}
          >
            Importar contactos
          </Button>
        </div>
        <div className="border-t border-default-200 pt-4">
          <SettingSwitch
            title="No responder a mis integrantes"
            hint="Omite también los números de tu sección Integrantes, sin agregarlos a la lista."
            selected={channel.ignore_ensemble_members}
            disabled={busy}
            onChange={(ignore_ensemble_members) =>
              void change({ ignore_ensemble_members })
            }
          />
        </div>
      </SectionCard>
    </div>
  );
}
