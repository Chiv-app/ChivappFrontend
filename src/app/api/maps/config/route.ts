import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function readRuntimeEnv(key: string): string {
  const env = process.env as Record<string, string | undefined>;
  return (env[key] || "").trim();
}

export async function GET() {
  const apiKey =
    readRuntimeEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY") ||
    readRuntimeEnv("GOOGLE_MAPS_API_KEY");
  const mapId =
    readRuntimeEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID") ||
    readRuntimeEnv("GOOGLE_MAPS_MAP_ID") ||
    "DEMO_MAP_ID";

  return NextResponse.json(
    { apiKey, mapId },
    {
      headers: {
        "Cache-Control": "public, max-age=300",
      },
    },
  );
}
