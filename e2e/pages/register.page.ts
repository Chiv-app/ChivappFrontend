import { expect, type Locator, type Page } from "@playwright/test";

export class RegisterPage {
    readonly page: Page;
    readonly progressbar: Locator;
    readonly contractorRoleButton: Locator;
    readonly musicianRoleButton: Locator;
    readonly emailInput: Locator;
    readonly passwordInput: Locator;
    readonly confirmPasswordInput: Locator;
    readonly termsCheckbox: Locator;
    readonly createAccountButton: Locator;
    readonly cityCombobox: Locator;
    readonly cityListbox: Locator;

    constructor(page: Page) {
        this.page = page;
        this.progressbar = page.getByRole("progressbar", { name: /Progreso de registro/i });
        this.contractorRoleButton = page.getByRole("button", { name: /Busco músicos para mi evento/i });
        this.musicianRoleButton = page.getByRole("button", { name: /Soy músico o agrupación/i });
        this.emailInput = page.getByLabel(/Correo electrónico/i);
        this.passwordInput = page.getByLabel(/^Contraseña/i);
        this.confirmPasswordInput = page.getByLabel(/Confirmar contraseña/i);
        this.termsCheckbox = page.getByRole("checkbox");
        this.createAccountButton = page.getByRole("button", { name: /Crear cuenta y continuar/i });
        this.cityCombobox = page.getByRole("combobox", { name: /Ciudad principal/i });
        this.cityListbox = page.getByRole("listbox", { name: /Ciudades sugeridas/i });
    }

    async goto(query = ""): Promise<void> {
        await this.page.goto(`/register${query}`);
    }

    async selectRole(role: "contractor" | "musician"): Promise<void> {
        if (role === "musician") {
            await this.musicianRoleButton.click();
        } else {
            await this.contractorRoleButton.click();
        }
        await expect(this.page.getByRole("heading", { name: /Crea tu cuenta/i })).toBeVisible();
    }

    async fillAccountAndSubmit(email: string, password: string): Promise<void> {
        await this.emailInput.fill(email);
        await this.passwordInput.fill(password);
        await this.confirmPasswordInput.fill(password);
        await this.termsCheckbox.click();
        await this.createAccountButton.click();
    }
}
