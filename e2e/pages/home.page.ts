import { expect, type Locator, type Page } from "@playwright/test";

export class HomePage {
    readonly page: Page;
    readonly navbar: Locator;
    readonly registerButton: Locator;
    readonly loginButton: Locator;
    readonly heroHeading: Locator;

    constructor(page: Page) {
        this.page = page;
        this.navbar = page.getByRole("navigation", { name: /Navegación principal/i });
        this.registerButton = page.getByRole("button", { name: /Registrarse/i }).first();
        this.loginButton = page.getByRole("button", { name: /Iniciar sesión/i }).first();
        this.heroHeading = page.getByRole("heading", { level: 1 });
    }

    async goto(): Promise<void> {
        await this.page.goto("/");
        await expect(this.heroHeading).toBeVisible();
    }

    async expectFloatingPillNavbar(): Promise<void> {
        await expect(this.navbar).toBeVisible();
        const borderRadius = await this.navbar.evaluate(
            (el) => parseFloat(window.getComputedStyle(el).borderRadius) || 0,
        );
        expect(borderRadius, "El navbar principal debe ser flotante con bordes redondeados").toBeGreaterThanOrEqual(24);
    }
}
