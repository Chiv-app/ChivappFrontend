import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SAFE_GA_ID = /^G-[A-Z0-9]{4,20}$/i;
const SAFE_CLARITY_ID = /^[a-zA-Z0-9_-]{4,32}$/;

function readRuntimeEnv(key: string): string {
    const env = process.env as Record<string, string | undefined>;
    return (env[key] || "").trim();
}

export async function GET() {
    const rawGaId = readRuntimeEnv("NEXT_PUBLIC_GA_ID") || readRuntimeEnv("GA_ID");
    const rawClarityId =
        readRuntimeEnv("NEXT_PUBLIC_CLARITY_PROJECT_ID") || readRuntimeEnv("CLARITY_PROJECT_ID");

    const gaId = SAFE_GA_ID.test(rawGaId) ? rawGaId : "";
    const clarityId = SAFE_CLARITY_ID.test(rawClarityId) ? rawClarityId : "";

    return NextResponse.json(
        { gaId, clarityId },
        {
            headers: {
                "Cache-Control": "public, max-age=300",
            },
        },
    );
}
