import { expect, test as base } from "@playwright/test";
import { installDefaultApiMocks } from "./api-mocks";
import { CheckoutLinkPage } from "../pages/checkout-link.page";
import { HomePage } from "../pages/home.page";
import { RegisterPage } from "../pages/register.page";

type ChivappFixtures = {
    homePage: HomePage;
    registerPage: RegisterPage;
    checkoutLinkPage: CheckoutLinkPage;
};

export const test = base.extend<ChivappFixtures>({
    page: async ({ page }, use, testInfo) => {
        const pageErrors: string[] = [];
        const serverErrors: string[] = [];

        // Sincroniza next-themes con el proyecto desktop-dark (con try/catch para iframes sandbox).
        if (testInfo.project.name.includes("dark")) {
            await page.addInitScript(() => {
                try {
                    window.localStorage.setItem("theme", "dark");
                } catch {
                    // sandboxed iframe
                }
            });
        } else {
            await page.addInitScript(() => {
                try {
                    window.localStorage.setItem("theme", "light");
                } catch {
                    // sandboxed iframe
                }
            });
        }

        page.on("pageerror", (err) => {
            pageErrors.push(err.message);
        });
        page.on("response", (res) => {
            if (res.status() >= 500) {
                serverErrors.push(`${res.status()} ${res.url()}`);
            }
        });

        await installDefaultApiMocks(page);

        await use(page);

        expect(pageErrors, `Errores JS no capturados:\n${pageErrors.join("\n")}`).toEqual([]);
        expect(serverErrors, `Respuestas HTTP 5xx detectadas:\n${serverErrors.join("\n")}`).toEqual([]);
    },

    homePage: async ({ page }, use) => {
        await use(new HomePage(page));
    },
    registerPage: async ({ page }, use) => {
        await use(new RegisterPage(page));
    },
    checkoutLinkPage: async ({ page }, use) => {
        await use(new CheckoutLinkPage(page));
    },
});

export { expect };
