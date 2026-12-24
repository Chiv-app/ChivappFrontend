"use client";

import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Button,
    Card,
    CardBody,
    Chip,
    Input,
    Link as HeroLink,
    Modal,
    ModalBody,
    ModalContent,
    ModalFooter,
    ModalHeader,
    Select,
    SelectItem,
    Table,
    TableBody,
    TableCell,
    TableColumn,
    TableHeader,
    TableRow,
    Tab,
    Tabs,
    Textarea,
    addToast,
} from "@heroui/react";
import { Icon } from "@iconify/react";
import AdminPageHeader from "@/components/admin/admin-page-header";
import AdminPayoutQueue from "@/components/admin/admin-payout-queue";
import AdminRefundQueue, { RefundTransferModal, type RefundTransferTarget } from "@/components/admin/admin-refund-queue";
import MusicianPayoutAccount from "@/components/admin/musician-payout-account";
import FileUploadField from "@/components/ui/file-upload-field";
import { formatDateTime, formatPeruDate } from "@/lib/date-utils";
import {
    getAdminPaymentInstructions,
    getAdminPayments,
    getAdminPayoutRequests,
    getAdminSettlements,
    getAdminTodo,
    rejectAdminPayoutRequest,
    settleAdminBooking,
    updateAdminPaymentInstructions,
} from "@/lib/admin";
import {
    formatCurrency,
    PAYMENT_STATUS_LABELS,
    PAYMENT_TYPE_LABELS,
} from "@/lib/booking-labels";
import { UI } from "@/lib/ui-classes";
import { resolveUploadUrl } from "@/lib/uploads";
import type {
    AdminPaymentOut,
    AdminPayoutRequestOut,
    AdminSettlementOut,
    AdminTodoKind,
    PlatformPaymentInstructions,
} from "@/types/api";


const STATUS_FILTERS = [
    { key: "all", label: "Todos" },
    { key: "initiated", label: "Sin confirmar" },
    { key: "retained", label: "Retenidos" },
    { key: "released", label: "Pagados al músico" },
    { key: "failed", label: "Fallidos" },
    { key: "rejected", label: "Rechazados" },
    { key: "refunded", label: "Reembolsados" },
];

const STATUS_COLOR: Record<
    string,
    "default" | "primary" | "success" | "warning" | "danger"
> = {
    initiated: "warning",
    retained: "primary",
    released: "success",
    failed: "danger",
    rejected: "danger",
    refunded: "default",
};

const REFUND_STATUS_LABELS: Record<string, string> = {
    none: "Sin devolución",
    awaiting_transfer: "Falta transferirla",
    awaiting_validation: "Falta que el cliente confirme",
    processing: "En proceso",
    completed: "Devolución confirmada",
    rejected: "Comprobante rechazado",
    needs_attention: "Requiere atención",
};

const SETTLEMENT_LABEL: Record<string, string> = {
    payable: "Por pagar",
    awaiting_reviews: "En plazo de reclamo",
    needs_attention: "Requiere atención",
    disputed: "Reclamo abierto",
    awaiting_admin: "Reclamo por resolver",
    refund_review: "Reembolso en revisión",
    refund_pending_transfer: "Reembolso por transferir",
    refund_pending_validation: "Falta que el cliente confirme",
    settled: "Pagado",
};

const PAYOUT_STATUS: Record<string, { label: string; color: "warning" | "success" | "danger" | "default" }> = {
    pending: { label: "Pendiente", color: "warning" },
    processed: { label: "Pagado", color: "success" },
    rejected: { label: "Rechazado", color: "danger" },
    closed: { label: "Cerrado", color: "default" },
};

const TREASURY_TABS = [
    "payables",
    "refunds",
    "settlements",
    "payouts",
    "history",
    "settings",
] as const;

function shortDate(value: string | null | undefined): string {
    return formatPeruDate(value, {
        timeZone: "America/Lima",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

/** Con queja, el reparto lo decide el admin; el resto se paga en «Por pagar». */
function needsSettlement(item: AdminSettlementOut): boolean {
    return (
        item.complaint != null &&
        ["awaiting_admin", "needs_attention", "disputed"].includes(item.settlement_state)
    );
}

const PAGE_SIZE = 100;

export default function AdminPaymentsPage() {
    return (
        <Suspense
            fallback={
                <div className="h-64 rounded-4xl bg-content1 border border-default-200 animate-pulse" />
            }
        >
            <AdminPaymentsContent />
        </Suspense>
    );
}

function AdminPaymentsContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const tabParam = searchParams.get("tab") ?? "";
    const activeTreasuryTab: string = (TREASURY_TABS as readonly string[]).includes(tabParam)
        ? tabParam
        : "payables";
    const focusMusicianId = searchParams.get("musician");
    const focusBookingId = searchParams.get("booking");
    const goToTab = useCallback(
        (tab: string, extra = "") => {
            router.replace(`/admin/payments?tab=${tab}${extra}`, { scroll: false });
        },
        [router],
    );
    const [counts, setCounts] = useState<Partial<Record<AdminTodoKind, number>>>({});
    const [showAllSettlements, setShowAllSettlements] = useState(false);
    const [payments, setPayments] = useState<AdminPaymentOut[]>([]);
    const [settlements, setSettlements] = useState<AdminSettlementOut[]>([]);
    const [payoutRequests, setPayoutRequests] = useState<AdminPayoutRequestOut[]>([]);
    const [instructions, setInstructions] = useState<PlatformPaymentInstructions | null>(
        null,
    );
    const [status, setStatus] = useState("all");
    const [loading, setLoading] = useState(true);
    const [loadingMorePayments, setLoadingMorePayments] = useState(false);
    const [hasMorePayments, setHasMorePayments] = useState(false);
    const [loadingMoreSettlements, setLoadingMoreSettlements] = useState(false);
    const [hasMoreSettlements, setHasMoreSettlements] = useState(false);
    const [loadingMorePayouts, setLoadingMorePayouts] = useState(false);
    const [hasMorePayouts, setHasMorePayouts] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [processingPayoutId, setProcessingPayoutId] = useState<string | null>(null);
    const [payoutActionNotes, setPayoutActionNotes] = useState("");
    const [savingInstructions, setSavingInstructions] = useState(false);
    const [phoneNumber, setPhoneNumber] = useState("");
    const [phoneLabel, setPhoneLabel] = useState("Yape / Plin");
    const [accountName, setAccountName] = useState("");
    const [qrUrl, setQrUrl] = useState<string | null>(null);
    const [instructionsText, setInstructionsText] = useState("");
    const [feePercent, setFeePercent] = useState("2");
    const [settleTarget, setSettleTarget] = useState<AdminSettlementOut | null>(null);
    const [musicianAmount, setMusicianAmount] = useState("");
    const [contractorRefund, setContractorRefund] = useState("0");
    const [settleNotes, setSettleNotes] = useState("");
    const [payoutReference, setPayoutReference] = useState("");
    const [payoutEvidenceUrl, setPayoutEvidenceUrl] = useState<string | null>(null);
    const [settling, setSettling] = useState(false);
    const [refundTarget, setRefundTarget] = useState<RefundTransferTarget | null>(null);
    const [payoutActionConfirm, setPayoutActionConfirm] = useState<{
        id: string;
        musicianName: string;
        amount: number;
    } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        // Solo alimenta los contadores de las pestañas: si falla, cada sección muestra su propio error.
        getAdminTodo()
            .then((todo) => setCounts(todo.counts))
            .catch(() => setCounts({}));
        try {
            const [paymentRes, settlementRes, payoutRes] = await Promise.allSettled([
                getAdminPayments({
                    status: status === "all" ? undefined : status,
                    skip: 0,
                    limit: PAGE_SIZE,
                }),
                getAdminSettlements({ skip: 0, limit: PAGE_SIZE }),
                getAdminPayoutRequests({ skip: 0, limit: PAGE_SIZE }),
            ]);

            const errors: string[] = [];

            if (paymentRes.status === "fulfilled") {
                setPayments(paymentRes.value);
                setHasMorePayments(paymentRes.value.length === PAGE_SIZE);
            } else {
                setHasMorePayments(false);
                errors.push(
                    paymentRes.reason instanceof Error
                        ? `Pagos: ${paymentRes.reason.message}`
                        : "No se pudieron cargar los pagos.",
                );
            }

            if (settlementRes.status === "fulfilled") {
                setSettlements(settlementRes.value);
                setHasMoreSettlements(settlementRes.value.length === PAGE_SIZE);
            } else {
                setHasMoreSettlements(false);
                errors.push(
                    settlementRes.reason instanceof Error
                        ? `Liquidaciones: ${settlementRes.reason.message}`
                        : "No se pudieron cargar las liquidaciones.",
                );
            }

            if (payoutRes.status === "fulfilled") {
                setPayoutRequests(payoutRes.value);
                setHasMorePayouts(payoutRes.value.length === PAGE_SIZE);
            } else {
                setHasMorePayouts(false);
                errors.push(
                    payoutRes.reason instanceof Error
                        ? `Retiros: ${payoutRes.reason.message}`
                        : "No se pudieron cargar los retiros.",
                );
            }

            if (errors.length > 0) {
                const msg = errors.join(" · ");
                setLoadError(msg);
                addToast({
                    title: "Faltó cargar una parte",
                    description: msg,
                    color: "danger",
                });
            }
        } finally {
            setLoading(false);
        }
    }, [status]);

    async function loadMoreSettlements() {
        setLoadingMoreSettlements(true);
        try {
            const data = await getAdminSettlements({
                skip: settlements.length,
                limit: PAGE_SIZE,
            });
            setSettlements((current) => [...current, ...data]);
            setHasMoreSettlements(data.length === PAGE_SIZE);
        } catch (err) {
            addToast({
                title: "No se pudieron cargar más liquidaciones",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setLoadingMoreSettlements(false);
        }
    }

    async function loadMorePayouts() {
        setLoadingMorePayouts(true);
        try {
            const data = await getAdminPayoutRequests({
                skip: payoutRequests.length,
                limit: PAGE_SIZE,
            });
            setPayoutRequests((current) => [...current, ...data]);
            setHasMorePayouts(data.length === PAGE_SIZE);
        } catch (err) {
            addToast({
                title: "No se pudieron cargar más retiros",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setLoadingMorePayouts(false);
        }
    }

    async function loadMorePayments() {
        setLoadingMorePayments(true);
        try {
            const data = await getAdminPayments({
                status: status === "all" ? undefined : status,
                skip: payments.length,
                limit: PAGE_SIZE,
            });
            setPayments((current) => [...current, ...data]);
            setHasMorePayments(data.length === PAGE_SIZE);
        } catch (err) {
            addToast({
                title: "No se pudieron cargar más pagos",
                description: err instanceof Error ? err.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setLoadingMorePayments(false);
        }
    }

    async function handleRejectPayoutRequest(requestId: string, notes: string) {
        setProcessingPayoutId(requestId);
        try {
            await rejectAdminPayoutRequest(requestId, { notes });
            addToast({
                title: "Retiro rechazado",
                description: "El músico verá el motivo en sus ingresos.",
                color: "warning",
            });
            setPayoutActionConfirm(null);
            setPayoutActionNotes("");
            await load();
        } catch (error) {
            addToast({
                title: "No se pudo rechazar la solicitud",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setProcessingPayoutId(null);
        }
    }

    const loadInstructions = useCallback(async () => {
        try {
            const instructionData = await getAdminPaymentInstructions();
            setInstructions(instructionData);
            setPhoneNumber(instructionData.phone_number || "");
            setPhoneLabel(instructionData.phone_label || "Yape / Plin");
            setAccountName(instructionData.account_name || "");
            setQrUrl(instructionData.qr_image_url);
            setInstructionsText(instructionData.instructions || "");
            setFeePercent(String(instructionData.platform_fee_percent ?? 0));
        } catch (error) {
            addToast({
                title: "No se pudo cargar la cuenta de cobro",
                description:
                    error instanceof Error ? error.message : "Intenta actualizar la página.",
                color: "danger",
            });
        }
    }, []);

    useEffect(() => {
        const t = window.setTimeout(() => {
            void load();
        }, 0);
        return () => window.clearTimeout(t);
    }, [load]);

    useEffect(() => {
        const t = window.setTimeout(() => {
            void loadInstructions();
        }, 0);
        return () => window.clearTimeout(t);
    }, [loadInstructions]);

    useEffect(() => {
        if (activeTreasuryTab !== "settlements" || !focusBookingId || settlements.length === 0) return;
        document
            .getElementById(`settlement-${focusBookingId}`)
            ?.scrollIntoView({ block: "center" });
    }, [activeTreasuryTab, focusBookingId, settlements]);

    async function saveInstructions(event: FormEvent) {
        event.preventDefault();
        const phone = phoneNumber.trim();
        if (phone.length < 6) {
            addToast({
                title: "Número incompleto",
                description: "Ingresa el celular Yape/Plin (mín. 6 caracteres) antes de guardar.",
                color: "warning",
            });
            return;
        }

        setSavingInstructions(true);
        try {
            const percent = Number(feePercent);
            if (Number.isNaN(percent) || percent < 0 || percent > 100) {
                addToast({
                    title: "Comisión inválida",
                    description: "Usa un porcentaje entre 0 y 100.",
                    color: "warning",
                });
                setSavingInstructions(false);
                return;
            }
            const updated = await updateAdminPaymentInstructions({
                phone_number: phone,
                phone_label: phoneLabel.trim() || "Yape / Plin",
                account_name: accountName.trim() || null,
                qr_image_url: qrUrl,
                instructions: instructionsText.trim() || null,
                platform_fee_percent: percent,
            });
            setInstructions(updated);
            setPhoneNumber(updated.phone_number || "");
            setPhoneLabel(updated.phone_label || "Yape / Plin");
            setAccountName(updated.account_name || "");
            setQrUrl(updated.qr_image_url);
            setInstructionsText(updated.instructions || "");
            setFeePercent(String(updated.platform_fee_percent ?? 0));
            addToast({
                title: "Cuenta de pago actualizada",
                description: updated.qr_image_url
                    ? "El QR, el número y la comisión ya están activos."
                    : "Guardado. Sube un QR cuando lo tengas para mostrarlo en los pagos.",
                color: "success",
            });
        } catch (error) {
            addToast({
                title: "No se pudo guardar",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setSavingInstructions(false);
        }
    }

    function openSettle(item: AdminSettlementOut) {
        setSettleTarget(item);
        setMusicianAmount("");
        setContractorRefund("");
        setSettleNotes(item.payout_notes || "");
        setPayoutReference(item.payout_reference || "");
        setPayoutEvidenceUrl(item.payout_evidence_url || null);
    }

    async function handleSettle() {
        if (!settleTarget) return;
        const isDirect = Boolean(settleTarget.is_direct);
        if (isDirect && !settleNotes.trim()) {
            addToast({ title: "Escribe cómo se resolvió", color: "warning" });
            return;
        }
        const musician = isDirect ? 0 : Number(musicianAmount);
        const refund = isDirect ? 0 : Number(contractorRefund);
        if (
            !isDirect &&
            (            musicianAmount.trim() === "" ||
            contractorRefund.trim() === "" ||
            Number.isNaN(musician) ||
            Number.isNaN(refund))
        ) {
            addToast({ title: "Escribe los dos montos", color: "warning" });
            return;
        }
        setSettling(true);
        try {
            await settleAdminBooking(settleTarget.booking_id, {
                musician_amount: musician,
                contractor_refund: refund,
                notes: settleNotes.trim() || null,
                payout_reference: payoutReference.trim() || null,
                payout_evidence_url: payoutEvidenceUrl || null,
            });
            addToast({
                title: "Reclamo resuelto",
                description:
                    refund > 0
                        ? "Falta transferir el reembolso al cliente. Está en Reembolsos."
                        : undefined,
                color: "success",
            });
            setSettleTarget(null);
            await load();
        } catch (error) {
            addToast({
                title: "No se pudo resolver el reclamo",
                description: error instanceof Error ? error.message : "Intenta de nuevo.",
                color: "danger",
            });
        } finally {
            setSettling(false);
        }
    }


    function openRefundTransfer(item: AdminSettlementOut) {
        setRefundTarget({
            kind: "complaint_transfer",
            booking_id: item.booking_id,
            payment_id: null,
            amount: Number(item.complaint?.admin_contractor_refund ?? 0),
            contractor_name: item.contractor_name,
        });
    }

    const withComplaint = settlements.filter((item) => item.complaint != null);
    const focusMissing =
        focusBookingId != null &&
        !loading &&
        !settlements.some((item) => item.booking_id === focusBookingId);
    // Un enlace a una reserva concreta la muestra aunque no tenga queja.
    const listAll =
        showAllSettlements ||
        settlements.some((item) => item.booking_id === focusBookingId && !item.complaint);
    const visibleSettlements = listAll ? settlements : withComplaint;
    const payableCount = counts.musician_payout ?? 0;
    const refundCount = (counts.refund_transfer ?? 0) + (counts.refund_approval ?? 0);
    const complaintCount = counts.complaint ?? 0;
    const pendingPayoutRequests = payoutRequests.filter((r) => r.status === "pending");

    return (
        <div className="flex flex-col gap-6">
            <AdminPageHeader
                title="Pagos"
                description="Paga a los músicos, transfiere reembolsos, resuelve reclamos y consulta el historial."
            />

            {loadError ? (
                <Card className="border border-danger/30 bg-danger/5">
                    <CardBody className="flex flex-row flex-wrap items-center justify-between gap-3 p-4">
                        <div className="flex items-center gap-2 text-danger text-sm">
                            <Icon icon="material-symbols:error" width={20} />
                            <span>{loadError}</span>
                        </div>
                        <Button size="sm" color="danger" variant="flat" onPress={load}>
                            Reintentar
                        </Button>
                    </CardBody>
                </Card>
            ) : null}

            <Tabs
                aria-label="Secciones de pagos"
                selectedKey={activeTreasuryTab}
                onSelectionChange={(key) => {
                    if (String(key) !== activeTreasuryTab) goToTab(String(key));
                }}
                color="primary"
                variant="underlined"
                classNames={{
                    base: "w-full",
                    tabList: "w-full gap-1 overflow-x-auto border-b border-default-200 sm:gap-3",
                    tab: "w-auto shrink-0 font-semibold min-h-11",
                }}
            >
                <Tab
                    key="payables"
                    title={
                        <div className="flex items-center gap-2">
                            <span>Por pagar</span>
                            {payableCount > 0 ? (
                                <Chip size="sm" color="warning" variant="flat">
                                    {payableCount}
                                </Chip>
                            ) : null}
                        </div>
                    }
                />
                <Tab
                    key="refunds"
                    title={
                        <div className="flex items-center gap-2">
                            <span>Reembolsos</span>
                            {refundCount > 0 ? (
                                <Chip size="sm" color="warning" variant="flat">
                                    {refundCount}
                                </Chip>
                            ) : null}
                        </div>
                    }
                />
                <Tab
                    key="settlements"
                    title={
                        <div className="flex items-center gap-2">
                            <span>Reclamos y liquidaciones</span>
                            {complaintCount > 0 ? (
                                <Chip size="sm" color="warning" variant="flat">
                                    {complaintCount}
                                </Chip>
                            ) : null}
                        </div>
                    }
                />
                <Tab
                    key="payouts"
                    title={
                        <div className="flex items-center gap-2">
                            <span>Retiros</span>
                            {pendingPayoutRequests.length > 0 ? (
                                <Chip size="sm" color="warning" variant="flat">
                                    {pendingPayoutRequests.length}
                                </Chip>
                            ) : null}
                        </div>
                    }
                />
                <Tab key="history" title="Historial de cobros" />
                <Tab key="settings" title="Cuenta de cobro y comisión" />
            </Tabs>

            {activeTreasuryTab === "payables" ? (
                <AdminPayoutQueue
                    focusMusicianId={focusMusicianId}
                    onChanged={load}
                    onOpenComplaint={(bookingId) => goToTab("settlements", `&booking=${bookingId}`)}
                />
            ) : null}

            {activeTreasuryTab === "refunds" ? <AdminRefundQueue onChanged={load} /> : null}

            {activeTreasuryTab === "settings" ? (
            <Card className="border border-default-200 shadow-soft">
                <CardBody className="gap-4 p-6">
                    <div className="flex items-center gap-2">
                        <Icon icon="material-symbols:qr-code-2" width={22} />
                        <h2 className="text-lg font-bold">Cuenta de cobro (plataforma)</h2>
                    </div>
                    <form
                        onSubmit={saveInstructions}
                        noValidate
                        className="flex flex-col gap-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Número Yape / Plin"
                                value={phoneNumber}
                                onValueChange={setPhoneNumber}
                                variant="bordered"
                                isRequired
                                description="Obligatorio para que los clientes puedan copiarlo."
                            />
                            <Input
                                label="Etiqueta"
                                value={phoneLabel}
                                onValueChange={setPhoneLabel}
                                variant="bordered"
                            />
                            <Input
                                label="Titular"
                                value={accountName}
                                onValueChange={setAccountName}
                                variant="bordered"
                            />
                            <Input
                                label="Comisión de plataforma (%)"
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                value={feePercent}
                                onValueChange={setFeePercent}
                                variant="bordered"
                                description="Se suma al precio del músico. La paga el cliente; el músico recibe su precio completo."
                            />
                        </div>
                        <Textarea
                            label="Instrucciones"
                            value={instructionsText}
                            onValueChange={setInstructionsText}
                            variant="bordered"
                            minRows={2}
                        />
                        <FileUploadField
                            label="Imagen QR"
                            value={qrUrl}
                            onChange={(url) => setQrUrl(url)}
                            accept="image/jpeg,image/png,image/webp"
                            helperText="Opcional. Sube el QR y pulsa «Guardar cuenta de pago» para publicarlo."
                        />
                        <Button
                            type="submit"
                            color="primary"
                            radius="lg"
                            className="w-fit font-semibold"
                            isLoading={savingInstructions}
                        >
                            Guardar cuenta de pago
                        </Button>
                        {instructions?.updated_at ? (
                            <p className="text-xs text-default-400">
                                Última actualización:{" "}
                                {formatDateTime(instructions.updated_at)}
                            </p>
                        ) : null}
                    </form>
                </CardBody>
            </Card>
            ) : null}

            {activeTreasuryTab === "payouts" ? (
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-bold">Retiros</h2>
                        <p className="text-sm text-default-500">
                            Lo que los músicos pidieron y lo que ya les pagaste, con su número de operación.
                        </p>
                    </div>
                    <Chip color={pendingPayoutRequests.length > 0 ? "warning" : "default"} variant="flat">
                        {pendingPayoutRequests.length} pendientes
                    </Chip>
                </div>

                {payoutRequests.length === 0 ? (
                    <Card className="border border-default-200">
                        <CardBody className="p-6 text-center text-default-500 text-sm">
                            {loading
                                ? "Cargando…"
                                : loadError
                                  ? "No se pudieron cargar los retiros."
                                  : "Todavía no hay retiros."}
                        </CardBody>
                    </Card>
                ) : (
                    <div className="flex flex-col gap-3">
                        {payoutRequests.map((req) => (
                            <Card key={req.id} className="border border-default-200 shadow-soft">
                                <CardBody className="gap-3 p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-semibold">
                                                    {req.musician_name || "Músico"}
                                                </p>
                                                <Chip
                                                    size="sm"
                                                    variant="flat"
                                                    color={PAYOUT_STATUS[req.status]?.color ?? "default"}
                                                >
                                                    {PAYOUT_STATUS[req.status]?.label ?? "Cerrado"}
                                                </Chip>
                                            </div>
                                            {req.musician_email ? (
                                                <p className="text-xs text-default-500 mt-0.5">
                                                    {req.musician_email}
                                                </p>
                                            ) : null}
                                            <p className="text-xs text-default-500 mt-1">
                                                {formatDateTime(req.created_at)}
                                                {req.processed_at
                                                    ? ` · ${PAYOUT_STATUS[req.status]?.label ?? "Cerrado"}: ${formatDateTime(req.processed_at)}`
                                                    : ""}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xl font-bold">
                                                {formatCurrency(Number(req.amount))}
                                            </p>
                                            {req.payout_reference &&
                                            !req.payout_reference.startsWith("payout_request:") ? (
                                                <p className="text-xs text-default-500">
                                                    Operación {req.payout_reference}
                                                </p>
                                            ) : null}
                                        </div>
                                    </div>

                                    {req.status === "pending" ? (
                                        <MusicianPayoutAccount payout={req.musician_payout_info} />
                                    ) : req.destination ? (
                                        <p className="text-sm">
                                            <span className="text-default-500">Destino: </span>
                                            {req.destination}
                                        </p>
                                    ) : null}
                                    {req.payout_evidence_url ? (
                                        <HeroLink
                                            href={
                                                resolveUploadUrl(req.payout_evidence_url) ||
                                                req.payout_evidence_url
                                            }
                                            isExternal
                                            showAnchorIcon
                                            size="sm"
                                        >
                                            Ver comprobante
                                        </HeroLink>
                                    ) : null}
                                    {req.rejection_reason ? (
                                        <p className="text-sm">
                                            <span className="text-default-500">Motivo: </span>
                                            {req.rejection_reason}
                                        </p>
                                    ) : null}

                                    {req.notes ? (
                                        <details className="text-xs text-default-600">
                                            <summary className="flex min-h-11 cursor-pointer items-center">
                                                Registro interno
                                            </summary>
                                            <p className="break-all rounded-lg bg-default-100/70 px-3 py-2">
                                                {req.notes}
                                            </p>
                                        </details>
                                    ) : null}

                                    {req.status === "pending" ? (
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <Button
                                                color="primary"
                                                radius="lg"
                                                className="min-h-11 font-semibold"
                                                onPress={() =>
                                                    goToTab("payables", `&musician=${req.musician_id}`)
                                                }
                                            >
                                                Pagar en «Por pagar»
                                            </Button>
                                            <Button
                                                color="danger"
                                                variant="flat"
                                                radius="lg"
                                                className="min-h-11"
                                                onPress={() => {
                                                    setPayoutActionNotes("");
                                                    setPayoutActionConfirm({
                                                        id: req.id,
                                                        musicianName: req.musician_name || "Músico",
                                                        amount: Number(req.amount),
                                                    });
                                                }}
                                            >
                                                Rechazar
                                            </Button>
                                        </div>
                                    ) : null}
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                )}

                {hasMorePayouts && !loading ? (
                    <div className="flex justify-center pt-2">
                        <Button
                            variant="flat"
                            color="primary"
                            radius="lg"
                            isLoading={loadingMorePayouts}
                            onPress={loadMorePayouts}
                        >
                            Cargar más retiros ({payoutRequests.length} mostradas)
                        </Button>
                    </div>
                ) : null}
            </div>
            ) : null}

            {activeTreasuryTab === "settlements" ? (
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-bold">Reclamos y liquidaciones</h2>
                        <p className="text-sm text-default-500">
                            Aquí decides cómo se reparte el dinero de un show con reclamo. Los shows
                            sin reclamo se pagan en «Por pagar».
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Qué mostrar">
                        <Button
                            className="min-h-11"
                            radius="full"
                            color={listAll ? "default" : "primary"}
                            variant={listAll ? "flat" : "solid"}
                            aria-pressed={!listAll}
                            onPress={() => {
                                setShowAllSettlements(false);
                                goToTab("settlements");
                            }}
                        >
                            Con reclamo ({withComplaint.length})
                        </Button>
                        <Button
                            className="min-h-11"
                            radius="full"
                            color={listAll ? "primary" : "default"}
                            variant={listAll ? "solid" : "flat"}
                            aria-pressed={listAll}
                            onPress={() => setShowAllSettlements(true)}
                        >
                            Todas ({settlements.length})
                        </Button>
                    </div>
                </div>

                {focusMissing ? (
                    <p className="rounded-2xl border border-warning/30 bg-warning/5 p-4 text-sm">
                        Esa reserva no está entre las liquidaciones cargadas.{" "}
                        <Link
                            href={`/admin/bookings/${focusBookingId}`}
                            className="font-semibold text-primary-text underline"
                        >
                            Ver la reserva
                        </Link>
                    </p>
                ) : null}

                {visibleSettlements.length === 0 ? (
                    <Card className="border border-default-200">
                        <CardBody className="p-8 text-center text-default-500 text-sm">
                            {loading
                                ? "Cargando…"
                                : listAll
                                  ? "Todavía no hay liquidaciones."
                                  : "No hay reclamos."}
                        </CardBody>
                    </Card>
                ) : (
                    <div className="flex flex-col gap-3">
                        {visibleSettlements.map((item) => (
                            <Card
                                key={item.booking_id}
                                id={`settlement-${item.booking_id}`}
                                className={`border shadow-soft ${
                                    item.booking_id === focusBookingId
                                        ? "border-primary"
                                        : "border-default-200"
                                }`}
                            >
                                <CardBody className="gap-3 p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-semibold">
                                                    {item.event_type}
                                                </p>
                                                <Chip
                                                    size="sm"
                                                    variant="flat"
                                                    color={
                                                        item.settlement_state === "payable"
                                                            ? "primary"
                                                            : item.settlement_state ===
                                                                  "awaiting_admin" ||
                                                                item.settlement_state ===
                                                                  "awaiting_reviews" ||
                                                                item.settlement_state ===
                                                                  "refund_review" ||
                                                                item.settlement_state ===
                                                                  "refund_pending_transfer"
                                                              ? "warning"
                                                              : item.settlement_state ===
                                                                    "disputed" ||
                                                                  item.settlement_state ===
                                                                    "needs_attention"
                                                                ? "danger"
                                                                : item.settlement_state ===
                                                                    "refund_pending_validation"
                                                                  ? "secondary"
                                                                  : item.settlement_state ===
                                                                      "settled"
                                                                    ? "success"
                                                                    : "default"
                                                    }
                                                >
                                                    {item.settlement_state === "disputed" && !item.complaint
                                                        ? "Mercado Pago revisa el cobro"
                                                        : SETTLEMENT_LABEL[item.settlement_state] ||
                                                          "En revisión"}
                                                </Chip>
                                            </div>
                                            <p className="text-sm text-default-500 mt-1">
                                                {shortDate(item.event_date)}
                                                {item.location_city
                                                    ? ` · ${item.location_city}`
                                                    : ""}
                                            </p>
                                            <p className="text-xs text-default-500 mt-1">
                                                Músico: {item.musician_name || "—"} · Cliente:{" "}
                                                {item.contractor_name || "—"}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            {item.is_direct ? (
                                                <p className="text-sm font-semibold">Pago directo al músico</p>
                                            ) : (
                                                <>
                                                    <p className="text-xl font-bold">
                                                        {formatCurrency(item.retained_total)}
                                                    </p>
                                                    <p className="text-xs text-default-500">
                                                        para el músico, sin comisión
                                                    </p>
                                                </>
                                            )}
                                            {(item.retained_gross ?? 0) > 0 ? (
                                                <p className="text-xs text-default-500 mt-1">
                                                    Pagó el cliente{" "}
                                                    {formatCurrency(item.retained_gross ?? 0)}
                                                    {(item.platform_fee_on_retained ?? 0) > 0
                                                        ? ` · comisión ${formatCurrency(item.platform_fee_on_retained ?? 0)}`
                                                        : ""}
                                                </p>
                                            ) : null}
                                            {item.complaint?.admin_contractor_refund ? (
                                                <p className="text-xs text-success mt-1">
                                                    Reembolso:{" "}
                                                    {formatCurrency(
                                                        Number(
                                                            item.complaint.admin_contractor_refund,
                                                        ),
                                                    )}
                                                </p>
                                            ) : null}
                                        </div>
                                    </div>

                                    <MusicianPayoutAccount payout={item.musician_payout_info} />

                                    {item.payout_reference ? (
                                        <div className="rounded-xl border border-success/30 bg-success/5 p-3 text-xs text-default-700 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 font-medium text-success-700">
                                                <Icon icon="material-symbols:check-circle" className="text-base shrink-0" />
                                                <span>Pago al músico registrado: <strong>{item.payout_reference}</strong></span>
                                            </div>
                                            {item.payout_evidence_url ? (
                                                <a
                                                    href={resolveUploadUrl(item.payout_evidence_url) || item.payout_evidence_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="underline text-primary font-medium"
                                                >
                                                    Ver comprobante
                                                </a>
                                            ) : null}
                                        </div>
                                    ) : null}


                                    {item.complaint ? (
                                        <div className="rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
                                            <p className="font-semibold text-danger">Reclamo</p>
                                            <p className="text-default-600 mt-1">
                                                {item.complaint.reason}
                                            </p>
                                            {item.complaint.musician_response ? (
                                                <p className="text-default-600 mt-2">
                                                    <span className="font-semibold">
                                                        Músico:{" "}
                                                    </span>
                                                    {item.complaint.musician_response}
                                                </p>
                                            ) : (
                                                <p className="text-warning-text mt-2">
                                                    El músico aún no responde. Puedes resolverla igual.
                                                </p>
                                            )}
                                            {item.complaint.status === "settled" && item.is_direct ? (
                                                <p className="mt-2 text-default-600">Caso cerrado sin dinero de por medio.</p>
                                            ) : item.complaint.status === "settled" ? (
                                                <p className="text-default-600 mt-2">
                                                    Músico:{" "}
                                                    {formatCurrency(
                                                        Number(
                                                            item.complaint.admin_musician_amount ??
                                                                0,
                                                        ),
                                                    )}
                                                    {" · "}
                                                    Cliente:{" "}
                                                    {formatCurrency(
                                                        Number(
                                                            item.complaint
                                                                .admin_contractor_refund ?? 0,
                                                        ),
                                                    )}
                                                    {item.complaint.refund_status
                                                        ? ` · ${REFUND_STATUS_LABELS[item.complaint.refund_status] || "Devolución en revisión"}`
                                                        : ""}
                                                </p>
                                            ) : null}
                                        </div>
                                    ) : null}

                                    {needsSettlement(item) ? (
                                        <Button
                                            color="primary"
                                            radius="lg"
                                            className="min-h-11 font-semibold w-fit"
                                            onPress={() => openSettle(item)}
                                        >
                                            Resolver reclamo
                                        </Button>
                                    ) : null}
                                    {item.settlement_state === "payable" ? (
                                        <Button
                                            variant="flat"
                                            radius="lg"
                                            className="min-h-11 font-semibold w-fit"
                                            onPress={() =>
                                                goToTab(
                                                    "payables",
                                                    item.musician_id ? `&musician=${item.musician_id}` : "",
                                                )
                                            }
                                        >
                                            Ir a «Por pagar»
                                        </Button>
                                    ) : null}
                                    {item.settlement_state === "refund_review" ? (
                                        <Button
                                            variant="flat"
                                            radius="lg"
                                            className="min-h-11 font-semibold w-fit"
                                            onPress={() => goToTab("refunds")}
                                        >
                                            Ver en Reembolsos
                                        </Button>
                                    ) : null}

                                    {item.settlement_state === "refund_pending_transfer" ? (
                                        <Button
                                            color="primary"
                                            radius="lg"
                                            className="min-h-11 font-semibold w-fit"
                                            onPress={() => openRefundTransfer(item)}
                                        >
                                            Registrar reembolso
                                        </Button>
                                    ) : null}

                                    {item.settlement_state === "refund_pending_validation" ? (
                                        <p className="text-sm text-secondary-text">
                                            Comprobante enviado. Falta que el cliente confirme
                                            que recibió el dinero.
                                            {item.complaint?.refund_evidence_url ? (
                                                <>
                                                    {" "}
                                                    <a
                                                        href={
                                                            resolveUploadUrl(
                                                                item.complaint.refund_evidence_url,
                                                            ) || "#"
                                                        }
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="underline text-primary"
                                                    >
                                                        Ver evidencia
                                                    </a>
                                                </>
                                            ) : null}
                                        </p>
                                    ) : null}
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                )}

                {hasMoreSettlements && !loading ? (
                    <div className="flex justify-center pt-2">
                        <Button
                            variant="flat"
                            color="primary"
                            radius="lg"
                            isLoading={loadingMoreSettlements}
                            onPress={loadMoreSettlements}
                        >
                            Cargar más liquidaciones ({settlements.length} mostradas)
                        </Button>
                    </div>
                ) : null}
            </div>
            ) : null}

            {activeTreasuryTab === "history" ? (
            <>
            <div className="flex flex-col sm:flex-row gap-3">
                <Select
                    label="Estado del cobro"
                    selectedKeys={new Set([status])}
                    onSelectionChange={(keys) => {
                        if (keys === "all") return;
                        setStatus(Array.from(keys)[0]?.toString() ?? "all");
                    }}
                    variant="bordered"
                    className="sm:w-64"
                >
                    {STATUS_FILTERS.map((item) => (
                        <SelectItem key={item.key}>{item.label}</SelectItem>
                    ))}
                </Select>
                <Button color="primary" radius="lg" className="sm:self-end" onPress={load}>
                    Actualizar
                </Button>
            </div>

            <div className={UI.tablePanel}>
                <Table
                    aria-label="Historial de cobros"
                    removeWrapper
                    classNames={{ base: "min-w-[720px]" }}
                >
                    <TableHeader>
                        <TableColumn>Pago</TableColumn>
                        <TableColumn>Evento</TableColumn>
                        <TableColumn>Músico y cliente</TableColumn>
                        <TableColumn>Monto</TableColumn>
                        <TableColumn>Estado</TableColumn>
                        <TableColumn>Comprobante</TableColumn>
                    </TableHeader>
                    <TableBody
                        emptyContent={loading ? "Cargando…" : loadError ? "No se pudieron cargar los pagos." : "Sin pagos"}
                        isLoading={loading}
                        items={payments}
                    >
                        {(payment) => (
                            <TableRow key={payment.id}>
                                <TableCell>
                                    <div>
                                        <p className="font-medium">
                                            {PAYMENT_TYPE_LABELS[
                                                payment.payment_type || ""
                                            ] || "Pago"}
                                        </p>
                                        <p className="text-xs text-default-500">
                                            {formatDateTime(payment.created_at)}
                                        </p>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div>
                                        <p className="text-sm">
                                            {payment.event_type || "—"}
                                        </p>
                                        <p className="text-xs text-default-500">
                                            {shortDate(payment.event_date)}
                                        </p>
                                    </div>
                                </TableCell>
                                <TableCell className="text-xs space-y-1">
                                    <p>Músico: {payment.musician_name || "—"}</p>
                                    <p>Cliente: {payment.contractor_name || "—"}</p>
                                </TableCell>
                                <TableCell className="font-semibold">
                                    {formatCurrency(Number(payment.amount))}
                                </TableCell>
                                <TableCell>
                                    <div className="flex flex-col items-start gap-1.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Chip
                                                size="sm"
                                                variant="flat"
                                                color={STATUS_COLOR[payment.status] ?? "default"}
                                            >
                                                {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
                                            </Chip>
                                            {payment.needs_refund ? (
                                                <Chip size="sm" variant="flat" color="danger">
                                                    Requiere devolución
                                                </Chip>
                                            ) : null}
                                        </div>
                                        {payment.needs_refund_reason ? (
                                            <p className="text-xs text-danger-text max-w-xs">
                                                {{
                                                    invalid_amount_or_currency:
                                                        "Monto o moneda cobrada no coincide con lo acordado",
                                                    event_passed:
                                                        "El pago ingresó cuando la fecha del evento ya había pasado",
                                                    schedule_overlap:
                                                        "Conflicto de horario: otro cliente confirmó primero",
                                                    duplicate_or_unpayable:
                                                        "Pago duplicado o recibido en una reserva cancelada/no pagable",
                                                }[payment.needs_refund_reason] ?? "Pago que no corresponde a una reserva activa"}
                                            </p>
                                        ) : null}
                                        {(payment.needs_refund || payment.status === "needs_refund") ? (
                                            <Button
                                                color="danger"
                                                variant="flat"
                                                className="min-h-11"
                                                onPress={() =>
                                                    setRefundTarget({
                                                        kind: "payment_return",
                                                        booking_id: payment.booking_id,
                                                        payment_id: payment.id,
                                                        amount: Number(payment.amount),
                                                        contractor_name: payment.contractor_name,
                                                    })
                                                }
                                            >
                                                Registrar reembolso
                                            </Button>
                                        ) : null}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    {payment.evidence_url &&
                                    resolveUploadUrl(payment.evidence_url) ? (
                                        <HeroLink
                                            href={resolveUploadUrl(payment.evidence_url)!}
                                            isExternal
                                            showAnchorIcon
                                            size="sm"
                                        >
                                            Ver
                                        </HeroLink>
                                    ) : (
                                        <span className="text-xs text-default-500">—</span>
                                    )}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {hasMorePayments && !loading ? (
                <div className="flex justify-center">
                    <Button
                        variant="flat"
                        color="primary"
                        radius="lg"
                        isLoading={loadingMorePayments}
                        onPress={loadMorePayments}
                    >
                        Cargar más pagos ({payments.length} mostrados)
                    </Button>
                </div>
            ) : null}
            </>
            ) : null}

            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={!!settleTarget}
                onOpenChange={(open) => {
                    if (!open) setSettleTarget(null);
                }}
                size="lg"
                placement="center"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-1">
                                Resolver reclamo
                                <span className="text-sm font-normal text-default-500">
                                    {settleTarget?.is_direct ? (
                                        "El cliente pagó directo al músico: Chivapp no tiene dinero que repartir. Escribe cómo se resolvió y se cierra el caso."
                                    ) : (
                                        <>
                                    Reparte {formatCurrency(settleTarget?.retained_total ?? 0)} entre
                                    el músico y el cliente. La comisión no se reparte.
                                    {(settleTarget?.retained_gross ?? 0) > 0
                                        ? ` El cliente pagó ${formatCurrency(settleTarget?.retained_gross ?? 0)}` +
                                          ((settleTarget?.platform_fee_on_retained ?? 0) > 0
                                              ? ` (comisión ${formatCurrency(settleTarget?.platform_fee_on_retained ?? 0)})`
                                              : "") +
                                          "."
                                        : ""}
                                        </>
                                    )}
                                </span>
                            </ModalHeader>
                            <ModalBody className="gap-4">
                                <div>
                                    <p className="text-xs font-semibold text-default-500 uppercase tracking-wider mb-1.5">
                                        Cuenta del músico
                                    </p>
                                    <MusicianPayoutAccount payout={settleTarget?.musician_payout_info} />
                                </div>

                                {settleTarget?.complaint ? (
                                    <div className="rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm">
                                        <p className="font-semibold">Reclamo del cliente</p>
                                        <p className="mt-1">{settleTarget.complaint.reason}</p>
                                        {settleTarget.complaint.musician_response ? (
                                            <p className="mt-2">
                                                <span className="font-semibold">Músico: </span>
                                                {settleTarget.complaint.musician_response}
                                            </p>
                                        ) : null}
                                    </div>
                                ) : null}
                                {(settleTarget?.musician_chargeback_debt ?? 0) > 0 ? (
                                    <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
                                        <p className="font-semibold">
                                            El músico debe un cobro que Mercado Pago revirtió:{" "}
                                            {formatCurrency(settleTarget?.musician_chargeback_debt ?? 0)}
                                        </p>
                                        <p className="mt-1">
                                            Se descuenta de lo que le asignes. Transfiere solo:{" "}
                                            <strong>
                                                {formatCurrency(
                                                    Math.max(
                                                        Number(musicianAmount || 0) -
                                                            (settleTarget?.musician_chargeback_debt ?? 0),
                                                        0,
                                                    ),
                                                )}
                                            </strong>
                                            .
                                        </p>
                                    </div>
                                ) : null}
                                {settleTarget?.is_direct ? null : (
                                    <>
                                <Input
                                    label="Monto al músico (S/)"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={musicianAmount}
                                    onValueChange={setMusicianAmount}
                                    variant="bordered"
                                    isRequired
                                />
                                <Input
                                    label="Reembolso al cliente (S/)"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={contractorRefund}
                                    onValueChange={setContractorRefund}
                                    variant="bordered"
                                    isRequired
                                    description="Lo transfieres tú después, desde Reembolsos."
                                />
                                <Input
                                    label="Número de operación del pago al músico (opcional)"
                                    placeholder="Ej. 00451239"
                                    value={payoutReference}
                                    onValueChange={setPayoutReference}
                                    variant="bordered"
                                    description="El músico lo verá en su historial."
                                />
                                <FileUploadField
                                    label="Comprobante del pago al músico (opcional)"
                                    value={payoutEvidenceUrl}
                                    onChange={setPayoutEvidenceUrl}
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    privateUpload
                                />
                                    </>
                                )}
                                <Textarea
                                    label={settleTarget?.is_direct ? "Cómo se resolvió" : "Notas internas (opcional)"}
                                    value={settleNotes}
                                    onValueChange={setSettleNotes}
                                    variant="bordered"
                                    minRows={2}
                                />
                            </ModalBody>

                            <ModalFooter>
                                <Button variant="light" onPress={onClose} isDisabled={settling}>
                                    Cancelar
                                </Button>
                                <Button
                                    color="success"
                                    className="font-semibold"
                                    isLoading={settling}
                                    onPress={handleSettle}
                                >
                                    Resolver reclamo
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>

            <RefundTransferModal
                target={refundTarget}
                onClose={() => setRefundTarget(null)}
                onSent={load}
            />

            <Modal closeButton={<ModalCloseButton aria-label="Cerrar" />}
                isOpen={payoutActionConfirm != null}
                onOpenChange={(open) => {
                    if (!open) {
                        setPayoutActionConfirm(null);
                        setPayoutActionNotes("");
                    }
                }}
                size="md"
                placement="center"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader>¿Rechazar este retiro?</ModalHeader>
                            <ModalBody className="gap-3">
                                <p className="text-sm text-default-600">
                                    Retiro de {formatCurrency(payoutActionConfirm?.amount ?? 0)} de{" "}
                                    {payoutActionConfirm?.musicianName}. Su dinero sigue disponible y
                                    podrá pedirlo otra vez.
                                </p>
                                <Textarea
                                    label="Motivo"
                                    placeholder="Ej. El número de cuenta no existe"
                                    value={payoutActionNotes}
                                    onValueChange={setPayoutActionNotes}
                                    variant="bordered"
                                    minRows={2}
                                    maxLength={500}
                                    isRequired
                                    description="El músico lo leerá tal como lo escribas."
                                />
                            </ModalBody>
                            <ModalFooter>
                                <Button
                                    variant="light"
                                    className="min-h-11"
                                    onPress={onClose}
                                    isDisabled={processingPayoutId != null}
                                >
                                    Volver
                                </Button>
                                <Button
                                    color="danger"
                                    className="min-h-11 font-semibold"
                                    isLoading={processingPayoutId != null}
                                    isDisabled={payoutActionNotes.trim().length < 5}
                                    onPress={() => {
                                        if (!payoutActionConfirm) return;
                                        void handleRejectPayoutRequest(
                                            payoutActionConfirm.id,
                                            payoutActionNotes.trim(),
                                        );
                                    }}
                                >
                                    Rechazar retiro
                                </Button>
                            </ModalFooter>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}
