import { expect, test } from "../fixtures/chivapp.fixture";
import {
    expectConsistentHeaderLogo,
    expectNoHorizontalOverflow,
} from "../helpers/ux-assertions";

test.describe("Landing pública y Catálogo de músicos", () => {
    test("renderiza el home con navbar flotante, logo consistente y sin desborde", async ({
        page,
        homePage,
    }) => {
        await homePage.goto();
        await homePage.expectFloatingPillNavbar();
        await expectConsistentHeaderLogo(page, 36);
        await expectNoHorizontalOverflow(page);
    });

    test("el botón Registrarse navega al onboarding unificado /register", async ({
        page,
        homePage,
    }, testInfo) => {
        test.skip(
            testInfo.project.name.includes("mobile"),
            "En móvil el CTA está dentro del menú hamburguesa",
        );
        await homePage.goto();
        await homePage.registerButton.click();
        await expect(page).toHaveURL(/\/register/);
        await expect(
            page.getByRole("heading", { name: /¿Cómo usarás Chivapp\?/i }),
        ).toBeVisible();
    });

    test("el catálogo /musicians carga artistas y respeta el layout responsive", async ({
        page,
    }) => {
        await page.goto("/musicians");
        await expect(page.getByText("Mariachi Sol de América").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
    });
});
