import { useCallback, useEffect, useState } from "react";
import { getPlatformPaymentInstructions } from "@/lib/payments";

/** Comisión vigente. `percent` es null mientras no se sabe: nunca se muestra una inventada. */
export function usePlatformFee(): { percent: number | null; failed: boolean; retry: () => void } {
    const [percent, setPercent] = useState<number | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        getPlatformPaymentInstructions()
            .then((res) => {
                if (cancelled) return;
                setPercent(res.platform_fee_percent ?? null);
                setFailed(res.platform_fee_percent == null);
            })
            .catch(() => {
                if (!cancelled) setFailed(true);
            });
        return () => {
            cancelled = true;
        };
    }, [attempt]);

    const retry = useCallback(() => {
        setFailed(false);
        setAttempt((n) => n + 1);
    }, []);

    return { percent, failed, retry };
}
