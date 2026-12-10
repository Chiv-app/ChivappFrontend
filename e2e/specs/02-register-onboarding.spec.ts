import { expect, test } from "../fixtures/chivapp.fixture";
import {
    expectConsistentHeaderLogo,
    expectNoHorizontalOverflow,
    expectOpaqueSurface,
} from "../helpers/ux-assertions";

test.describe("Onboarding unificado /register (Pasos 1 → 2 → 3)", () => {
    test("Músico: recorre Pasos 1→2→3 sin loop, con dropdown de ciudad opaco e inputs simétricos", async ({
        page,
        registerPage,
    }) => {
        let registered = false;

        await page.route("**/api/v1/auth/register", async (route) => {
            registered = true;
            await route.fulfill({
                status: 201,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "mus-e2e-1",
                    email: "banda.e2e@chiv.app",
                    fullname: null,
                    phone: null,
                    role: "musician",
                    is_active: true,
                    is_verified: false,
                    is_email_verified: false,
                    has_password: true,
                    is_ensemble_member: false,
                }),
            });
        });

        await page.route("**/api/v1/auth/me", async (route) => {
            if (!registered) {
                return route.fulfill({
                    status: 401,
                    contentType: "application/json",
                    body: JSON.stringify({ detail: "Not authenticated" }),
                });
            }
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "mus-e2e-1",
                    email: "banda.e2e@chiv.app",
                    fullname: null,
                    phone: null,
                    role: "musician",
                    is_active: true,
                    is_verified: false,
                    is_email_verified: false,
                    has_password: true,
                    is_ensemble_member: false,
                }),
            });
        });

        await page.route("**/api/v1/profiles/musician/me", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "prof-e2e-1",
                    user_id: "mus-e2e-1",
                    is_primary: true,
                    is_ensemble_only: false,
                    profile_type: "group",
                    stage_name: "",
                    genres: [],
                    location_city: "",
                    price_per_event: null,
                    price_per_hour: null,
                    profile_image_url: null,
                    status: "draft",
                }),
            });
        });

        await registerPage.goto();
        await expectConsistentHeaderLogo(page, 36);
        await expectNoHorizontalOverflow(page);

        // Paso 1 -> Paso 2
        await registerPage.selectRole("musician");
        await expect(registerPage.progressbar).toHaveAttribute("aria-valuenow", "2");

        // Paso 2 -> Paso 3 embebido (sin loop ni salto al home)
        await registerPage.fillAccountAndSubmit("banda.e2e@chiv.app", "Chivapp2026!");
        await expect(page).toHaveURL(/\/register\?step=profile&role=musician/);
        await expect(
            page.getByRole("heading", { name: /Activa tu perfil de artista/i }),
        ).toBeVisible();
        await expect(registerPage.progressbar).toHaveAttribute("aria-valuenow", "3");
        await expectNoHorizontalOverflow(page);

        // Validar que se reutiliza la vista previa completa (Perfil, Buscador y Compartir en redes), botón Salir y cambio de rol
        await expect(page.getByRole("tab", { name: /Perfil/i })).toBeVisible();
        await expect(page.getByRole("tab", { name: /Buscador/i })).toBeVisible();
        await expect(page.getByRole("tab", { name: /Compartir/i })).toBeVisible();
        await expect(page.getByRole("button", { name: /Salir/i })).toBeVisible();
        await expect(page.getByRole("button", { name: /Cambiar a Contratante/i })).toBeVisible();

        // Validar dropdown de Ciudad principal: fondo 100% opaco y seleccionable
        await registerPage.cityCombobox.click();
        await expectOpaqueSurface(registerPage.cityListbox, "lista de ciudades");
        await registerPage.cityListbox.getByRole("option", { name: /Lima/i }).click();
        await expect(registerPage.cityCombobox).toHaveValue("Lima");

        // Validar simetría de altura entre el borde visible de Ciudad principal y el wrapper de Tarifa referencial
        const cityBox = await registerPage.cityCombobox.boundingBox();
        const priceWrapperBox = await page
            .getByLabel(/Tarifa referencial/i)
            .locator("xpath=ancestor::*[@data-slot='input-wrapper'][1]")
            .boundingBox();
        expect(cityBox).not.toBeNull();
        expect(priceWrapperBox).not.toBeNull();
        expect(Math.abs(cityBox!.height - priceWrapperBox!.height)).toBeLessThanOrEqual(4);
    });

    test("Contratante: recorre Pasos 1→2→3 (Nombre + WhatsApp) y finaliza hacia el catálogo", async ({
        page,
        registerPage,
    }) => {
        let registered = false;

        await page.route("**/api/v1/auth/register", async (route) => {
            registered = true;
            await route.fulfill({
                status: 201,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "con-e2e-1",
                    email: "cliente.e2e@chiv.app",
                    fullname: null,
                    phone: null,
                    role: "contractor",
                    is_active: true,
                    is_verified: true,
                    is_email_verified: false,
                    has_password: true,
                    is_ensemble_member: false,
                }),
            });
        });

        await page.route("**/api/v1/auth/me", async (route) => {
            if (!registered) {
                return route.fulfill({
                    status: 401,
                    contentType: "application/json",
                    body: JSON.stringify({ detail: "Not authenticated" }),
                });
            }
            return route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "con-e2e-1",
                    email: "cliente.e2e@chiv.app",
                    fullname: null,
                    phone: null,
                    role: "contractor",
                    is_active: true,
                    is_verified: true,
                    is_email_verified: false,
                    has_password: true,
                    is_ensemble_member: false,
                }),
            });
        });

        await page.route("**/api/v1/profiles/contractor/me", async (route) => {
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                body: JSON.stringify({
                    id: "cprof-e2e-1",
                    user_id: "con-e2e-1",
                    fullname: "",
                    phone: "",
                    email: "cliente.e2e@chiv.app",
                    status: "published",
                }),
            });
        });

        await page.route("**/api/v1/profiles/contractor", async (route) => {
            if (route.request().method() === "PUT") {
                return route.fulfill({
                    status: 200,
                    contentType: "application/json",
                    body: JSON.stringify({
                        id: "cprof-e2e-1",
                        user_id: "con-e2e-1",
                        fullname: "Lucía Paredes",
                        phone: "+51 987 654 321",
                        email: "cliente.e2e@chiv.app",
                        status: "published",
                    }),
                });
            }
            return route.continue();
        });

        await registerPage.goto();
        await registerPage.selectRole("contractor");
        await registerPage.fillAccountAndSubmit("cliente.e2e@chiv.app", "Chivapp2026!");

        await expect(page).toHaveURL(/\/register\?step=profile&role=contractor/);
        await expect(
            page.getByRole("heading", { name: /Completa tu perfil/i }),
        ).toBeVisible();
        await expect(page.getByText("cliente.e2e@chiv.app")).toBeVisible();

        await page.getByLabel(/Nombre completo/i).fill("Lucía Paredes");
        await page.getByLabel(/Celular \/ WhatsApp/i).fill("+51 987 654 321");
        await page.getByRole("button", { name: /Guardar y explorar músicos/i }).click();

        await expect(page).toHaveURL(/\/$/);
    });
});
