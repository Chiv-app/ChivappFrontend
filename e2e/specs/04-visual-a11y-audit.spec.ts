import { test } from "../fixtures/chivapp.fixture";
import {
    expectAccessiblePage,
    expectConsistentHeaderLogo,
    expectNoHorizontalOverflow,
} from "../helpers/ux-assertions";

const AUDITED_ROUTES = [
    { name: "Home", path: "/" },
    { name: "Catálogo de músicos", path: "/musicians" },
    { name: "Registro Paso 1", path: "/register" },
    { name: "Registro Paso 2 (Músico)", path: "/register?role=musician" },
];

test.describe("Auditoría automática de UX, contraste WCAG AA y simetría", () => {
    for (const route of AUDITED_ROUTES) {
        test(`${route.name} (${route.path}) cumple contraste WCAG AA, logo >= 36px y 0 overflow`, async ({
            page,
        }) => {
            await page.goto(route.path);
            await page.waitForLoadState("networkidle");

            await expectNoHorizontalOverflow(page);
            await expectConsistentHeaderLogo(page, 36);
            await expectAccessiblePage(page, {
                allowImpacts: ["minor", "moderate"],
            });
        });
    }
});
