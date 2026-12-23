"use client";

import { Button, Chip, addToast } from "@heroui/react";
import { Icon } from "@iconify/react";
import type { MusicianPayoutInfoOut } from "@/types/api";

/** Cuenta a la que se transfiere al músico, con botones para copiar cada dato. */
export default function MusicianPayoutAccount({
    payout,
}: {
    payout?: MusicianPayoutInfoOut | null;
}) {
    if (!payout || !payout.payout_method) {
        return (
            <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-xs text-warning-text flex items-center gap-2">
                <Icon icon="material-symbols:warning" className="text-base shrink-0" />
                <span>Este músico todavía no agrega su cuenta de cobro.</span>
            </div>
        );
    }

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        addToast({ title: `${label}: copiado`, color: "success" });
    };

    if (payout.payout_method === "bank_transfer") {
        return (
            <div className="rounded-xl border border-default-200 bg-content2/40 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <Icon icon="material-symbols:account-balance" className="text-primary text-sm" />
                        {payout.payout_bank_name || "Transferencia bancaria"}
                    </span>
                    <Chip size="sm" variant="flat" color="primary">Banco / CCI</Chip>
                </div>
                {payout.payout_account_number && (
                    <div className="flex items-center justify-between bg-content1 px-2.5 py-1 rounded-lg border border-default-200">
                        <span className="text-default-700 font-mono text-xs">Cta: {payout.payout_account_number}</span>
                        <Button
                            size="sm"
                            variant="light"
                            isIconOnly
                            aria-label="Copiar número de cuenta"
                            className="h-11 w-11 min-w-11 -my-1.5 -mr-2 text-default-500"
                            onPress={() => copyToClipboard(payout.payout_account_number!, "Número de cuenta")}
                        >
                            <Icon icon="material-symbols:content-copy" className="text-xs" />
                        </Button>
                    </div>
                )}
                {payout.payout_cci && (
                    <div className="flex items-center justify-between bg-content1 px-2.5 py-1 rounded-lg border border-default-200">
                        <span className="text-default-700 font-mono text-xs">CCI: {payout.payout_cci}</span>
                        <Button
                            size="sm"
                            variant="light"
                            isIconOnly
                            aria-label="Copiar CCI"
                            className="h-11 w-11 min-w-11 -my-1.5 -mr-2 text-default-500"
                            onPress={() => copyToClipboard(payout.payout_cci!, "CCI")}
                        >
                            <Icon icon="material-symbols:content-copy" className="text-xs" />
                        </Button>
                    </div>
                )}
                {(payout.payout_beneficiary_name || payout.payout_beneficiary_document) && (
                    <p className="text-default-500 pt-0.5">
                        Titular: <span className="text-foreground font-medium">{payout.payout_beneficiary_name || "—"}</span>
                        {payout.payout_beneficiary_document ? ` (${payout.payout_beneficiary_document})` : ""}
                    </p>
                )}
            </div>
        );
    }

    if (payout.payout_method === "yape_plin") {
        return (
            <div className="rounded-xl border border-default-200 bg-content2/40 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <Icon icon="material-symbols:smartphone" className="text-secondary text-sm" />
                        Yape / Plin
                    </span>
                    <Chip size="sm" variant="flat" color="secondary">Billetera móvil</Chip>
                </div>
                {payout.payout_phone && (
                    <div className="flex items-center justify-between bg-content1 px-2.5 py-1.5 rounded-lg border border-default-200">
                        <span className="text-foreground font-mono font-bold text-sm">{payout.payout_phone}</span>
                        <Button
                            size="sm"
                            variant="light"
                            isIconOnly
                            aria-label="Copiar teléfono"
                            className="h-11 w-11 min-w-11 -my-1.5 -mr-2 text-default-500"
                            onPress={() => copyToClipboard(payout.payout_phone!, "Teléfono")}
                        >
                            <Icon icon="material-symbols:content-copy" className="text-xs" />
                        </Button>
                    </div>
                )}
                {(payout.payout_beneficiary_name || payout.payout_beneficiary_document) && (
                    <p className="text-default-500 pt-0.5">
                        Titular: <span className="text-foreground font-medium">{payout.payout_beneficiary_name || "—"}</span>
                        {payout.payout_beneficiary_document ? ` (${payout.payout_beneficiary_document})` : ""}
                    </p>
                )}
            </div>
        );
    }

    if (payout.payout_method === "mercadopago") {
        return (
            <div className="rounded-xl border border-default-200 bg-content2/40 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <Icon icon="material-symbols:credit-card" className="text-primary text-sm" />
                        Mercado Pago
                    </span>
                    <Chip size="sm" variant="flat" color="primary">Cuenta digital</Chip>
                </div>
                {payout.payout_mp_email && (
                    <div className="flex items-center justify-between bg-content1 px-2.5 py-1 rounded-lg border border-default-200">
                        <span className="text-default-700 font-mono text-xs">{payout.payout_mp_email}</span>
                        <Button
                            size="sm"
                            variant="light"
                            isIconOnly
                            aria-label="Copiar correo de Mercado Pago"
                            className="h-11 w-11 min-w-11 -my-1.5 -mr-2 text-default-500"
                            onPress={() => copyToClipboard(payout.payout_mp_email!, "Email Mercado Pago")}
                        >
                            <Icon icon="material-symbols:content-copy" className="text-xs" />
                        </Button>
                    </div>
                )}
                {payout.payout_beneficiary_name && (
                    <p className="text-default-500 pt-0.5">
                        Titular: <span className="text-foreground font-medium">{payout.payout_beneficiary_name}</span>
                    </p>
                )}
            </div>
        );
    }

    return null;
}
