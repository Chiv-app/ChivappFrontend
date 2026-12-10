import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Verifica que la página no tenga desborde horizontal (layout roto en móvil o desktop).
 */
export async function expectNoHorizontalOverflow(page: Page, tolerancePx = 2): Promise<void> {
    const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
    }));
    expect(
        metrics.scrollWidth,
        `Desborde horizontal detectado: scrollWidth=${metrics.scrollWidth}px > clientWidth=${metrics.clientWidth}px`,
    ).toBeLessThanOrEqual(metrics.clientWidth + tolerancePx);
}

/**
 * Verifica que todo dropdown/listbox o dialog visible tenga fondo sólido opaco
 * (evita bugs de tokens inexistentes como bg-card que dejan listas transparentes).
 */
export async function expectOpaqueSurface(locator: Locator, label = "superficie"): Promise<void> {
    await expect(locator).toBeVisible();
    const style = await locator.evaluate((el) => {
        const computed = window.getComputedStyle(el);
        return {
            backgroundColor: computed.backgroundColor,
            opacity: Number(computed.opacity),
            zIndex: computed.zIndex,
        };
    });
    expect(
        style.backgroundColor,
        `La ${label} tiene fondo transparente (${style.backgroundColor})`,
    ).not.toBe("rgba(0, 0, 0, 0)");
    expect(style.backgroundColor).not.toBe("transparent");
    expect(style.opacity).toBeGreaterThanOrEqual(0.8);
}

/**
 * Verifica que el logo principal en el header tenga una altura consistente (>= minHeightPx).
 */
export async function expectConsistentHeaderLogo(
    page: Page,
    minHeightPx = 36,
): Promise<void> {
    const logo = page.locator("header img, nav img, header svg, nav svg").first();
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    expect(box, "No se pudo medir el logo del header").not.toBeNull();
    expect(
        box!.height,
        `El logo del header mide ${box!.height.toFixed(1)}px (mínimo esperado: ${minHeightPx}px)`,
    ).toBeGreaterThanOrEqual(minHeightPx);
}

/**
 * Ejecuta auditoría real de accesibilidad WCAG 2.1 AA con axe-core (incluye contraste de color).
 */
export async function expectAccessiblePage(
    page: Page,
    options?: {
        exclude?: string[];
        disabledRules?: string[];
        allowImpacts?: Array<"minor" | "moderate">;
    },
): Promise<void> {
    let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);
    for (const selector of options?.exclude ?? []) {
        builder = builder.exclude(selector);
    }
    if (options?.disabledRules?.length) {
        builder = builder.disableRules(options.disabledRules);
    }

    const results = await builder.analyze();
    const allowed = new Set(options?.allowImpacts ?? ["minor"]);
    const blocking = results.violations.filter(
        (v) => !v.impact || !allowed.has(v.impact as "minor" | "moderate"),
    );

    const summary = blocking
        .map(
            (v) =>
                `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodos -> ${v.nodes
                    .slice(0, 2)
                    .map((n) => n.target.join(" "))
                    .join(", ")})`,
        )
        .join("\n");

    expect(blocking, `Violaciones WCAG AA detectadas:\n${summary}`).toEqual([]);
}
