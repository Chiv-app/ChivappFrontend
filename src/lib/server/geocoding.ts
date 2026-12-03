import type { MapLocation } from "@/lib/geocoding";

const GOOGLE_GEOCODE_BASE = "https://maps.googleapis.com/maps/api/geocode/json";
const GOOGLE_PLACES_TEXT_SEARCH = "https://places.googleapis.com/v1/places:searchText";
const FETCH_TIMEOUT_MS = 5500;

function readGoogleMapsServerKey(): string {
    const env = process.env as Record<string, string | undefined>;
    return (
        env.GOOGLE_MAPS_API_KEY ||
        env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
        ""
    ).trim();
}

type GoogleAddressComponent = {
    long_name: string;
    short_name: string;
    types: string[];
};

type GoogleGeocodeResult = {
    formatted_address?: string;
    address_components?: GoogleAddressComponent[];
    geometry?: {
        location?: {
            lat?: number;
            lng?: number;
        };
    };
};

type GoogleGeocodeResponse = {
    status?: string;
    results?: GoogleGeocodeResult[];
};

function extractCityFromGoogle(result: GoogleGeocodeResult): string | null {
    const comps = result.address_components ?? [];
    const byType = (t: string) =>
        comps.find((c) => c.types.includes(t))?.long_name?.trim() || null;
    return (
        byType("locality") ??
        byType("administrative_area_level_3") ??
        byType("administrative_area_level_2") ??
        byType("sublocality_level_1") ??
        byType("administrative_area_level_1") ??
        null
    );
}

function toMapLocationFromGoogle(result: GoogleGeocodeResult): MapLocation | null {
    const lat = result.geometry?.location?.lat;
    const lng = result.geometry?.location?.lng;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const formatted = (result.formatted_address || "")
        .replace(/,\s*Per[uú]$/i, "")
        .trim();
    return {
        address:
            formatted ||
            `Ubicación marcada (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        city: extractCityFromGoogle(result),
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
    };
}

function expandPeruvianAbbreviations(input: string): string {
    return input
        .replace(/\bav\.?(?=\s)/gi, "Avenida")
        .replace(/\bjr\.?(?=\s)/gi, "Jirón")
        .replace(/\bca\.?(?=\s)/gi, "Calle")
        .replace(/\bp(?:s)?je\.?(?=\s)/gi, "Pasaje")
        .replace(/\bprol(?:g)?\.?(?=\s)/gi, "Prolongación")
        .replace(/\bmcal\.?(?=\s)/gi, "Mariscal")
        .replace(/\bgral\.?(?=\s)/gi, "General")
        .replace(/\balm\.?(?=\s)/gi, "Almirante")
        .replace(/\bc(?:r)?nel\.?(?=\s)/gi, "Coronel")
        .replace(/\bcmdte\.?(?=\s)/gi, "Comandante")
        .replace(/\b(?:n°|nro\.?|núm\.?|num\.?|s\/n)\s*/gi, "")
        .replace(/\s+/g, " ")
        .trim();
}

function stripAddressNoise(input: string): string {
    return input
        .replace(/\([^)]*\)/g, " ")
        .replace(
            /\b(?:dpto\.?|dep\.?|departamento|int\.?|interior|piso|of\.?|oficina|mz\.?|manzana|lt\.?|lote|etapa|sector|bloque|cdra\.?|cuadra)\s*[a-z0-9\-]+/gi,
            " ",
        )
        .replace(
            /\b(?:urb\.?|urbanizaci[oó]n|asoc\.?|asociaci[oó]n|aa\.?\s*hh\.?|residencial)\s+/gi,
            " ",
        )
        .replace(/\s*,\s*,+/g, ", ")
        .replace(/\s+,/g, ",")
        .replace(/\s+/g, " ")
        .replace(/^[,\s]+|[,\s]+$/g, "")
        .trim();
}

export function buildPeruvianSearchQueries(rawQuery: string): string[] {
    const base = rawQuery.trim();
    if (!base) return [];

    const expanded = expandPeruvianAbbreviations(base);
    const cleaned = stripAddressNoise(expanded);
    const withoutHouseNumbers = cleaned
        .replace(/\b\d{1,5}(?:-[a-z0-9]+)?\b/gi, " ")
        .replace(/\s*,\s*,+/g, ", ")
        .replace(/\s+,/g, ",")
        .replace(/\s+/g, " ")
        .replace(/^[,\s]+|[,\s]+$/g, "")
        .trim();

    const segments = cleaned
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 3);

    const candidates: string[] = [base, expanded, cleaned, withoutHouseNumbers];
    if (segments.length >= 2) candidates.push(segments.slice(-2).join(", "));
    if (segments.length >= 1) candidates.push(segments[segments.length - 1]);

    const seen = new Set<string>();
    const unique: string[] = [];
    for (const candidate of candidates) {
        const norm = candidate.trim();
        const key = norm.toLowerCase();
        if (norm.length >= 3 && !seen.has(key)) {
            seen.add(key);
            unique.push(norm);
        }
    }
    return unique;
}

type GooglePlaceItem = {
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    addressComponents?: Array<{
        longText?: string;
        shortText?: string;
        types?: string[];
    }>;
};

type GooglePlacesTextResponse = {
    places?: GooglePlaceItem[];
};

function toMapLocationFromPlace(place: GooglePlaceItem): MapLocation | null {
    const lat = place.location?.latitude;
    const lng = place.location?.longitude;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const comps = place.addressComponents ?? [];
    const byType = (t: string) =>
        comps.find((c) => (c.types ?? []).includes(t))?.longText?.trim() || null;
    const city =
        byType("locality") ??
        byType("administrative_area_level_3") ??
        byType("administrative_area_level_2") ??
        byType("sublocality_level_1") ??
        byType("administrative_area_level_1") ??
        null;

    const name = (place.displayName?.text || "").trim();
    const formatted = (place.formattedAddress || "")
        .replace(/,\s*Per[uú]$/i, "")
        .trim();
    const address =
        name && formatted && !formatted.toLowerCase().startsWith(name.toLowerCase())
            ? `${name}, ${formatted}`
            : formatted || name || `Ubicación marcada (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

    return {
        address,
        city,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
    };
}

async function fetchGooglePlacesTextSearch(q: string): Promise<MapLocation[]> {
    const apiKey = readGoogleMapsServerKey();
    if (!apiKey) return [];
    const response = await fetch(GOOGLE_PLACES_TEXT_SEARCH, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
                "places.displayName,places.formattedAddress,places.location,places.addressComponents",
        },
        body: JSON.stringify({
            textQuery: q,
            regionCode: "PE",
            languageCode: "es",
            pageSize: 6,
        }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    const data = (await response.json()) as GooglePlacesTextResponse;
    if (!Array.isArray(data.places)) return [];
    return data.places
        .map(toMapLocationFromPlace)
        .filter((x): x is MapLocation => x !== null);
}

async function fetchGoogleGeocodeSearch(q: string): Promise<MapLocation[]> {
    const apiKey = readGoogleMapsServerKey();
    if (!apiKey) return [];
    const params = new URLSearchParams({
        address: q,
        region: "pe",
        language: "es",
        key: apiKey,
    });
    const response = await fetch(`${GOOGLE_GEOCODE_BASE}?${params.toString()}`, {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    const data = (await response.json()) as GoogleGeocodeResponse;
    if (!Array.isArray(data.results)) return [];
    return data.results
        .slice(0, 6)
        .map(toMapLocationFromGoogle)
        .filter((x): x is MapLocation => x !== null);
}

function isValidLatLng(lat: number, lng: number): boolean {
    return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(lat === 0 && lng === 0)
    );
}

function dmsToDecimal(
    deg: string,
    min: string,
    sec: string,
    dir: string,
): number | null {
    const d = Number(deg);
    const m = Number(min || "0");
    const s = Number(sec || "0");
    if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(s)) {
        return null;
    }
    let val = Math.abs(d) + m / 60 + s / 3600;
    const upper = dir.toUpperCase();
    if (upper === "S" || upper === "W" || upper === "O") {
        val = -val;
    }
    return val;
}

export type ParsedLocationSignal = {
    coords: { lat: number; lng: number } | null;
    labelHint: string | null;
    queryHint: string | null;
    shortUrl: string | null;
};

const SHORT_MAP_URL_REGEX =
    /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|waze\.com\/ul)\/[^\s<>")]+/i;
const ANY_URL_REGEX = /https?:\/\/[^\s<>")]+/gi;

export function parseLocationSignalsFromText(
    rawInput: string,
): ParsedLocationSignal {
    const raw = rawInput.trim();
    if (!raw) {
        return { coords: null, labelHint: null, queryHint: null, shortUrl: null };
    }

    let decoded = raw;
    try {
        decoded = decodeURIComponent(raw);
    } catch {
        // Keep raw if malformed URI encoding
    }

    const textWithoutUrls = raw
        .replace(ANY_URL_REGEX, " ")
        .replace(/^[📍📌🗺️\s:-]+/gm, "")
        .replace(
            /\b(?:ubicaci[oó]n(?:\s+actual|\s+en\s+tiempo\s+real)?|ver\s+en\s+google\s+maps|compartido\s+desde\s+whatsapp)\b[:\s-]*/gi,
            "",
        )
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(
            (line) =>
                line.length >= 3 && !/^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/.test(line),
        )
        .join(", ")
        .trim();

    let labelHint: string | null = textWithoutUrls || null;
    let queryHint: string | null = null;

    const shortMatch = raw.match(SHORT_MAP_URL_REGEX);
    const shortUrl = shortMatch ? shortMatch[0] : null;

    const bangMatches = Array.from(
        decoded.matchAll(/!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/g),
    );
    if (bangMatches.length > 0) {
        const last = bangMatches[bangMatches.length - 1];
        const lat = Number(last[1]);
        const lng = Number(last[2]);
        if (isValidLatLng(lat, lng)) {
            const placeMatch = decoded.match(/\/maps\/place\/([^/@?]+)/i);
            if (placeMatch && !labelHint) {
                const candidate = placeMatch[1].replace(/\+/g, " ").trim();
                if (
                    candidate.length >= 3 &&
                    !/^-?\d/.test(candidate) &&
                    !candidate.includes("°")
                ) {
                    labelHint = candidate;
                }
            }
            return { coords: { lat, lng }, labelHint, queryHint, shortUrl };
        }
    }

    const paramCoordMatch = decoded.match(
        /(?:[?&](?:q|query|ll|center|daddr|destination|saddr|viewpoint)=|\/maps\/search\/|\/maps\/dir\/\/)(-?\d{1,2}\.\d{3,})\s*,\s*\+?(-?\d{1,3}\.\d{3,})/i,
    );
    if (paramCoordMatch) {
        const lat = Number(paramCoordMatch[1]);
        const lng = Number(paramCoordMatch[2]);
        if (isValidLatLng(lat, lng)) {
            return { coords: { lat, lng }, labelHint, queryHint, shortUrl };
        }
    }

    const atMatch = decoded.match(
        /@(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
    );
    if (atMatch) {
        const lat = Number(atMatch[1]);
        const lng = Number(atMatch[2]);
        if (isValidLatLng(lat, lng)) {
            const placeMatch = decoded.match(/\/maps\/place\/([^/@?]+)/i);
            if (placeMatch && !labelHint) {
                const candidate = placeMatch[1].replace(/\+/g, " ").trim();
                if (
                    candidate.length >= 3 &&
                    !/^-?\d/.test(candidate) &&
                    !candidate.includes("°")
                ) {
                    labelHint = candidate;
                }
            }
            return { coords: { lat, lng }, labelHint, queryHint, shortUrl };
        }
    }

    const dmsMatch = decoded.match(
        /(\d{1,2})\s*°\s*(\d{1,2})?\s*['′]?\s*(\d{1,2}(?:\.\d+)?)?\s*["″]?\s*([NSns])[,\s]+(\d{1,3})\s*°\s*(\d{1,2})?\s*['′]?\s*(\d{1,2}(?:\.\d+)?)?\s*["″]?\s*([EWewOo])/,
    );
    if (dmsMatch) {
        const lat = dmsToDecimal(
            dmsMatch[1],
            dmsMatch[2],
            dmsMatch[3],
            dmsMatch[4],
        );
        const lng = dmsToDecimal(
            dmsMatch[5],
            dmsMatch[6],
            dmsMatch[7],
            dmsMatch[8],
        );
        if (lat != null && lng != null && isValidLatLng(lat, lng)) {
            return { coords: { lat, lng }, labelHint, queryHint, shortUrl };
        }
    }

    const rawCoordMatch = decoded.match(
        /(?:^|[^\d.])(-?\d{1,2}\.\d{4,})\s*,\s*\+?(-?\d{1,3}\.\d{4,})(?!\d)/,
    );
    if (rawCoordMatch) {
        const lat = Number(rawCoordMatch[1]);
        const lng = Number(rawCoordMatch[2]);
        if (isValidLatLng(lat, lng)) {
            return { coords: { lat, lng }, labelHint, queryHint, shortUrl };
        }
    }

    const queryParamMatch = decoded.match(
        /[?&](?:q|query|daddr|destination)=([^&#]+)/i,
    );
    if (queryParamMatch) {
        const qVal = queryParamMatch[1].replace(/\+/g, " ").trim();
        if (qVal.length >= 3 && !/^https?:/i.test(qVal)) {
            queryHint = qVal;
        }
    } else {
        const placeMatch = decoded.match(/\/maps\/(?:place|search)\/([^/@?]+)/i);
        if (placeMatch) {
            const qVal = placeMatch[1].replace(/\+/g, " ").trim();
            if (qVal.length >= 3) {
                queryHint = qVal;
            }
        }
    }

    return { coords: null, labelHint, queryHint, shortUrl };
}

const ALLOWED_SHORT_HOSTS = new Set([
    "maps.app.goo.gl",
    "goo.gl",
    "www.google.com",
    "google.com",
    "maps.google.com",
    "g.co",
    "waze.com",
    "www.waze.com",
]);

async function expandShortMapUrl(shortUrl: string): Promise<string | null> {
    try {
        const parsed = new URL(shortUrl);
        if (!ALLOWED_SHORT_HOSTS.has(parsed.hostname.toLowerCase())) {
            return null;
        }
        const response = await fetch(shortUrl, {
            method: "GET",
            redirect: "follow",
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                "Accept-Language": "es-PE,es;q=0.9",
            },
            signal: AbortSignal.timeout(5000),
        });

        const finalUrl = response.url || "";
        const bodySnippet = await response.text().catch(() => "");
        return `${finalUrl}\n${bodySnippet.slice(0, 8000)}`;
    } catch {
        return null;
    }
}

export async function resolveSharedLocationInput(
    rawInput: string,
): Promise<MapLocation | null> {
    let signal = parseLocationSignalsFromText(rawInput);

    if (!signal.coords && signal.shortUrl) {
        const expandedText = await expandShortMapUrl(signal.shortUrl);
        if (expandedText) {
            const expandedSignal = parseLocationSignalsFromText(expandedText);
            signal = {
                coords: expandedSignal.coords,
                labelHint: signal.labelHint || expandedSignal.labelHint,
                queryHint: signal.queryHint || expandedSignal.queryHint,
                shortUrl: signal.shortUrl,
            };
        }
    }

    if (signal.coords) {
        const { lat, lng } = signal.coords;
        const reversed = await reverseGeocode(lat, lng).catch(() => null);
        const hintClean = signal.labelHint?.trim() || "";

        let finalAddress = reversed?.address || "";
        if (hintClean && hintClean.length >= 4) {
            if (
                finalAddress &&
                !finalAddress.toLowerCase().includes(hintClean.toLowerCase())
            ) {
                finalAddress = `${hintClean} (${finalAddress})`;
            } else if (!finalAddress) {
                finalAddress = hintClean;
            }
        }
        if (!finalAddress) {
            finalAddress = `Ubicación marcada (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        }

        return {
            address: finalAddress,
            city: reversed?.city ?? null,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
        };
    }

    const searchTarget = signal.queryHint || signal.labelHint;
    if (searchTarget && searchTarget.length >= 3) {
        const matches = await searchPlaces(searchTarget);
        if (matches.length > 0) {
            const top = matches[0];
            return {
                address:
                    signal.labelHint && signal.labelHint.length >= 5
                        ? signal.labelHint
                        : top.address,
                city: top.city,
                lat: top.lat,
                lng: top.lng,
            };
        }
    }

    return null;
}

export async function searchPlaces(query: string): Promise<MapLocation[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    if (
        /https?:\/\//i.test(trimmed) ||
        /!3d-?\d/.test(trimmed) ||
        /^(-?\d{1,2}\.\d{4,})\s*,\s*\+?(-?\d{1,3}\.\d{4,})$/.test(trimmed) ||
        /\d{1,2}\s*°/.test(trimmed)
    ) {
        const resolved = await resolveSharedLocationInput(trimmed);
        if (resolved) {
            return [resolved];
        }
    }

    // 1. Places API (New) Text Search: encuentra locales, salones, hoteles, quintas y direcciones exactas en Perú.
    try {
        const placeMatches = await fetchGooglePlacesTextSearch(trimmed);
        if (placeMatches.length > 0) {
            return placeMatches;
        }
    } catch {
        // Fallback a Geocoding API abajo
    }

    const candidates = buildPeruvianSearchQueries(trimmed);
    for (const candidate of candidates.slice(0, 2)) {
        try {
            const locations = await fetchGoogleGeocodeSearch(candidate);
            if (locations.length > 0) {
                return locations;
            }
        } catch {
            // Intentar siguiente candidato
        }
    }

    return [];
}

export async function reverseGeocode(
    lat: number,
    lng: number,
): Promise<MapLocation | null> {
    const normLat = Number(lat.toFixed(6));
    const normLng = Number(lng.toFixed(6));
    const apiKey = readGoogleMapsServerKey();

    if (apiKey) {
        try {
            const params = new URLSearchParams({
                latlng: `${normLat},${normLng}`,
                language: "es",
                key: apiKey,
            });
            const response = await fetch(
                `${GOOGLE_GEOCODE_BASE}?${params.toString()}`,
                {
                    next: { revalidate: 3600 },
                    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
                },
            );
            if (response.ok) {
                const data = (await response.json()) as GoogleGeocodeResponse;
                const first = data.results?.[0];
                if (first) {
                    const mapped = toMapLocationFromGoogle(first);
                    if (mapped) {
                        mapped.lat = normLat;
                        mapped.lng = normLng;
                        return mapped;
                    }
                }
            }
        } catch {
            // Fallback a coordenadas
        }
    }

    return {
        address: `Ubicación marcada (${normLat.toFixed(5)}, ${normLng.toFixed(5)})`,
        city: null,
        lat: normLat,
        lng: normLng,
    };
}
