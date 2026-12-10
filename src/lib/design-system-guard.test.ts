import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = path.resolve(process.cwd(), "src");

function collectSourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...collectSourceFiles(full));
        } else if (
            entry.isFile() &&
            (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) &&
            !entry.name.endsWith(".test.ts") &&
            !entry.name.endsWith(".test.tsx")
        ) {
            out.push(full);
        }
    }
    return out;
}

describe("Design System visual guardrails", () => {
    it("forbids undefined shadcn color tokens that produce transparent popovers/inputs in HeroUI", () => {
        const forbidden = /\b(bg-card|bg-popover|border-border|text-muted-foreground|bg-muted)\b/g;
        const violations: string[] = [];

        for (const file of collectSourceFiles(SRC_ROOT)) {
            const content = fs.readFileSync(file, "utf8");
            const matches = content.match(forbidden);
            if (matches && matches.length > 0) {
                const rel = path.relative(SRC_ROOT, file);
                violations.push(`${rel}: ${Array.from(new Set(matches)).join(", ")}`);
            }
        }

        expect(violations).toEqual([]);
    });

    it("enforces consistent AppLogo height (>= 36px) in top-level headers and onboarding shells", () => {
        const headerFiles = [
            "components/layout/app-navbar.tsx",
            "components/auth/register-onboarding.tsx",
            "components/musician/musician-express-onboarding.tsx",
            "components/contractor/contractor-express-onboarding.tsx",
            "components/musician/musician-guided-onboarding.tsx",
            "components/contractor/contractor-guided-onboarding.tsx",
        ];

        const violations: string[] = [];
        const logoHeightPattern = /<AppLogo[^>]*height=\{(\d+)\}/g;

        for (const rel of headerFiles) {
            const full = path.join(SRC_ROOT, rel);
            if (!fs.existsSync(full)) continue;
            const content = fs.readFileSync(full, "utf8");
            for (const match of content.matchAll(logoHeightPattern)) {
                const height = Number(match[1]);
                if (height < 36) {
                    violations.push(`${rel}: AppLogo height=${height} (min 36)`);
                }
            }
        }

        expect(violations).toEqual([]);
    });
});
