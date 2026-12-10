# Suite E2E & Auditoría Visual (Playwright) — Chivapp

Suite profesional de pruebas en navegador real (Chromium) sobre **3 matrices**:
- `desktop-light` (`1440×900`, modo claro)
- `desktop-dark` (`1440×900`, modo oscuro)
- `mobile-light` (`390×844`, móvil)

## Comandos principales

```bash
# 1. Construir la app de producción (una vez antes de correr E2E)
npm run build

# 2. Correr toda la suite (desktop claro, desktop oscuro y móvil)
npm run test:e2e

# 3. Correr un proyecto específico
npm run test:e2e:desktop
npm run test:e2e:dark
npm run test:e2e:mobile

# 4. Modo interactivo visual (UI Mode) para depurar paso a paso
npm run test:e2e:ui

# 5. Ver reporte HTML tras una corrida
npm run test:e2e:report
```

## Variables opcionales
- `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000`: reutiliza un servidor ya levantado (`npm run dev` o staging).
- `PLAYWRIGHT_USE_LIVE_API=1`: desactiva los mocks de API y pega contra el Backend real local/staging.

## Qué valida automáticamente en cada test
- **0 errores JS** (`pageerror`) y **0 respuestas HTTP `5xx`**.
- **0 desborde horizontal** (`scrollWidth <= clientWidth`).
- **Superficies opacas** en dropdowns/listboxes (`backgroundColor !== rgba(0, 0, 0, 0)`).
- **Consistencia de marca** (`AppLogo` en header `>= 36px`).
- **Accesibilidad y contraste WCAG 2.1 AA** mediante `@axe-core/playwright`.
