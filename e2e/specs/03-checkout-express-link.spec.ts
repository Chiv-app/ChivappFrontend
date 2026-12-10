import { expect, test } from "../fixtures/chivapp.fixture";
import { expectNoHorizontalOverflow } from "../helpers/ux-assertions";

test.describe("Enlace de pago compartido (/p/[token])", () => {
    test("un enlace inexistente o expirado muestra estado claro sin crash ni desborde", async ({
        page,
        checkoutLinkPage,
    }) => {
        await page.route("**/api/v1/booking-links/e2e-expired-token", (route) =>
            route.fulfill({
                status: 404,
                contentType: "application/json",
                body: JSON.stringify({ detail: "Enlace no encontrado o expirado" }),
            }),
        );

        await checkoutLinkPage.goto("e2e-expired-token");
        await expect(
            page.getByText(/no encontr|expir|inválid|disponible/i).first(),
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);
    });

    test("con PLAYWRIGHT_CHECKOUT_TOKEN en entorno live valida el checkout completo", async ({
        page,
        checkoutLinkPage,
    }) => {
        const liveToken = process.env.PLAYWRIGHT_CHECKOUT_TOKEN;
        test.skip(
            !liveToken,
            "Define PLAYWRIGHT_CHECKOUT_TOKEN y PLAYWRIGHT_USE_LIVE_API=1 para probar un enlace real",
        );

        await checkoutLinkPage.goto(liveToken!);
        await expect(page.getByRole("heading").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
    });
});
