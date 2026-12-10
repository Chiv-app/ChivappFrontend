import type { Page } from "@playwright/test";

export const MOCK_MUSICIAN_CATALOG = [
    {
        id: "11111111-1111-4111-8111-111111111111",
        musician_id: "11111111-1111-4111-8111-111111111111",
        stage_name: "Mariachi Sol de América",
        slug: "mariachi-sol-america",
        profile_type: "group",
        group_size: "6-8",
        bio: "Agrupación profesional de mariachis con más de 10 años animando bodas y serenatas en Perú.",
        genres: ["Mariachi", "Boleros"],
        instruments: ["Trompeta", "Violín", "Guitarrón"],
        songs: ["Si Nos Dejan", "El Rey"],
        repertoire: [],
        price_per_hour: 450,
        price_per_event: 550,
        availability_type: "both",
        location_city: "Lima",
        city: "Lima",
        location_zone: "Miraflores",
        zone: "Miraflores",
        rating_avg: 5.0,
        rating_count: 14,
        profile_image_url: null,
        main_image_url: null,
        gallery_images: [],
        videos: [],
        showreel_video_url: null,
        is_verified: true,
    },
    {
        id: "22222222-2222-4222-8222-222222222222",
        musician_id: "22222222-2222-4222-8222-222222222222",
        stage_name: "Orquesta Ritmo Latino",
        slug: "orquesta-ritmo-latino",
        profile_type: "group",
        group_size: "9+",
        bio: "Salsa, cumbia y pachanga en vivo para eventos corporativos y matrimonios.",
        genres: ["Salsa", "Cumbia", "Orquesta"],
        instruments: ["Timbales", "Saxofón", "Piano"],
        songs: ["Pedro Navaja"],
        repertoire: [],
        price_per_hour: 900,
        price_per_event: 1800,
        availability_type: "per_event",
        location_city: "Arequipa",
        city: "Arequipa",
        location_zone: "Yanahuara",
        zone: "Yanahuara",
        rating_avg: 4.9,
        rating_count: 8,
        profile_image_url: null,
        main_image_url: null,
        gallery_images: [],
        videos: [],
        showreel_video_url: null,
        is_verified: true,
    },
];

export const MOCK_PLATFORM_STATS = {
    musicians_count: 2,
    completed_bookings_count: 24,
    average_rating: 5.0,
};

export function createMockBookingLink(paymentMode: "platform" | "direct" = "platform") {
    return {
        token: `e2e-${paymentMode}-token`,
        status: "active",
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        payment_mode: paymentMode,
        musician_id: MOCK_MUSICIAN_CATALOG[0].id,
        musician_stage_name: MOCK_MUSICIAN_CATALOG[0].stage_name,
        musician_slug: MOCK_MUSICIAN_CATALOG[0].slug,
        musician_image_url: null,
        musician_city: "Lima",
        musician_is_verified: true,
        event_date: "2026-12-28",
        start_time: "20:00",
        end_time: "21:00",
        duration_hours: 1,
        event_type: "Serenata",
        location_city: "Lima",
        location_address: null,
        location_reference: null,
        event_description: "Serenata de aniversario",
        price_agreed: 500,
        platform_fee_rate: 0.05,
        platform_fee_amount: paymentMode === "direct" ? 0 : 25,
        contractor_total_amount: paymentMode === "direct" ? 500 : 525,
        contract_title: "Contrato de Presentación Musical",
        contract_body: "<p>Contrato entre <strong>{{musician_name}}</strong> y <strong>{{contractor_name}}</strong>.</p>",
        booking_id: null,
        booking_status: null,
    };
}

export async function installDefaultApiMocks(page: Page): Promise<void> {
    if (process.env.PLAYWRIGHT_USE_LIVE_API === "1") return;

    // Bloquea scripts de analytics/terceros para determinismo y velocidad.
    await page.route(
        /googletagmanager\.com|google-analytics\.com|clarity\.ms|connect\.facebook\.net/,
        (route) => route.abort(),
    );

    await page.route("**/api/v1/auth/me", (route) =>
        route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ detail: "Not authenticated" }),
        }),
    );

    await page.route("**/api/v1/auth/refresh", (route) =>
        route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ detail: "No refresh token" }),
        }),
    );

    await page.route("**/api/v1/bookings/cancellation-policy", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                full_refund_days: 7,
                partial_refund_days: 2,
                partial_refund_pct: 50,
            }),
        }),
    );

    await page.route("**/api/v1/payments/platform-fee", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                contractor_fee_pct: 5,
                musician_fee_pct: 0,
            }),
        }),
    );

    await page.route("**/api/v1/notifications/me**", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([]),
        }),
    );

    await page.route("**/api/v1/profiles/stats", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(MOCK_PLATFORM_STATS),
        }),
    );

    await page.route("**/api/v1/profiles/musicians**", (route) => {
        const url = route.request().url();
        if (/\/profiles\/musicians\/[^/?]+/.test(url)) {
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    ...MOCK_MUSICIAN_CATALOG[0],
                    reviews: [],
                    members: [],
                    plays_with: [],
                }),
            });
        }
        return route.fulfill({
            status: 200,
            headers: { "X-Total-Count": String(MOCK_MUSICIAN_CATALOG.length) },
            contentType: "application/json",
            body: JSON.stringify(MOCK_MUSICIAN_CATALOG),
        });
    });

    await page.route("**/api/v1/musicians/search", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(MOCK_MUSICIAN_CATALOG),
        }),
    );

    await page.route("**/api/v1/profiles/reviews/latest**", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify([]),
        }),
    );

    await page.route("**/api/analytics/config", (route) =>
        route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ gaId: null, clarityId: null }),
        }),
    );
}
