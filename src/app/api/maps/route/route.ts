import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GOOGLE_ROUTES_ENDPOINT =
  "https://routes.googleapis.com/directions/v2:computeRoutes";

function readServerKey(): string {
  const env = process.env as Record<string, string | undefined>;
  return (
    env.GOOGLE_MAPS_API_KEY ||
    env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    ""
  ).trim();
}

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export async function POST(request: Request) {
  const apiKey = readServerKey();
  if (!apiKey) {
    return NextResponse.json({ available: false }, { status: 200 });
  }

  let body: {
    originLat?: number;
    originLng?: number;
    destLat?: number;
    destLng?: number;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    !isValidCoord(body.originLat, body.originLng) ||
    !isValidCoord(body.destLat, body.destLng)
  ) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  try {
    const resp = await fetch(GOOGLE_ROUTES_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
      },
      body: JSON.stringify({
        origin: {
          location: {
            latLng: { latitude: body.originLat, longitude: body.originLng },
          },
        },
        destination: {
          location: {
            latLng: { latitude: body.destLat, longitude: body.destLng },
          },
        },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_UNAWARE",
      }),
      signal: AbortSignal.timeout(5500),
    });

    if (!resp.ok) {
      return NextResponse.json({ available: false }, { status: 200 });
    }

    const data = (await resp.json()) as {
      routes?: Array<{ distanceMeters?: number; duration?: string }>;
    };
    const first = data.routes?.[0];
    if (!first || typeof first.distanceMeters !== "number") {
      return NextResponse.json({ available: false }, { status: 200 });
    }

    const distanceKm = Number((first.distanceMeters / 1000).toFixed(1));
    const durStr = String(first.duration || "");
    const seconds =
      durStr.endsWith("s") && /^\d+$/.test(durStr.slice(0, -1))
        ? Number(durStr.slice(0, -1))
        : 0;
    const durationMinutes =
      seconds > 0
        ? Math.max(1, Math.round(seconds / 60))
        : Math.max(1, Math.round(distanceKm * 2.5));

    return NextResponse.json({
      available: true,
      distanceKm,
      durationMinutes,
    });
  } catch {
    return NextResponse.json({ available: false }, { status: 200 });
  }
}
