# Admin Color Scheme Implementation Plan

> **For agentic workers:** execute task-by-task in this worktree using the existing native workflow. Keep changes local until the already-approved Figma/release gates are complete.

**Goal:** Make the five Figma Admin Color Scheme values persist safely and apply to the live site.

**Architecture:** Store the five normalized HEX values as one admin-only JSON setting in `rewind.site_settings`. The authenticated Admin API validates the exact object and contrast floors; public site config sanitizes it against the same schema and exposes only the color object. `SiteConfigProvider` applies the accepted values to existing CSS variables. The mobile UI keeps the extra palette controls inside a collapsed responsive disclosure.

**Tech Stack:** PostgreSQL/Supabase migrations, Deno Edge API, React/TypeScript, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-admin-color-scheme.md`

## Global Constraints

- Use only the existing `site_settings` table, Admin API, Site Config API, CSS variables, and audit route.
- Enforce exactly five uppercase `#RRGGBB` values; do not put unchecked values into CSS.
- Keep `theme_colors` private to admin reads; public config returns only its five validated color values.
- Reject backgrounds that reduce white-text contrast below 16:1, light surfaces below 16:1 against `#1A1E1F`, and brand colors below their shipped contrast against `#1F1F1F`.
- No production setting, Figma content, or Supabase data changes before release gates close.

## Review Focus

- Tampered JSON, unknown keys, and CSS injection strings → Edge validation returns 400 and stores nothing.
- Hex case and whitespace → valid inputs normalize to uppercase canonical HEX.
- Partial/malformed DB value → public config returns the full default palette, never mixed values.
- Low-contrast colors → server rejects boundary values; the admin UI identifies the invalid color before submit.
- Mobile page geometry and keyboard access → disclosure remains collapsed by default and all controls are reachable when expanded.

---

### Task 1: Store and validate the admin color setting

**Files:**
- Create: `supabase/functions/rewind-api/theme_colors.ts` and `theme_colors_test.ts`.
- Modify: `supabase/functions/rewind-api/http/routes/admin_accounts.ts`, `repositories/admin_operations.ts`, `contracts/repository.ts`, and a new migration under `supabase/migrations/`.
- Test: Edge route/unit tests and `scripts/verify-supabase-review-rls.ps1`.

**Interfaces:** Admin setting remains `{ key: "theme_colors", value: string }`; `value` is JSON with exactly `teal`, `stone`, `amber`, `background`, and `surface` strings. `parseThemeColors(value: unknown): ThemeColors | null` normalizes only valid, contrast-safe values.

- [x] Write unit tests for the shipped defaults, canonicalization, contrast rejection, and malformed/extra-key objects.
- [x] Extend the existing admin route test first; observed the expected 400 for a valid palette before implementation.
- [x] Implement the pure validator, admin allowlist, repository read allowlist, and migration default row.
- [x] Verify Edge tests (89/89) and disposable PostgreSQL 17/RLS migration replay.

### Task 2: Add responsive Admin controls

**Files:**
- Modify: `frontend/src/pages/AdminDashboard.tsx`, its CSS Module, `frontend/src/i18n.ts`, and the focused Admin Settings Playwright spec.
- Create only a small focused color-editor component if the page component becomes unwieldy.

**Interfaces:** Parse and stringify the same `ThemeColors` object; all five color controls share the existing per-setting Save/audit API call. A reset control restores the Figma sample defaults before save.

- [x] Add failing UK/EN tests for five inputs, immediate low-contrast feedback, save payload, reset, and the collapsed mobile disclosure.
- [x] Run the focused Playwright spec and confirm the new assertions fail on the current UI.
- [x] Implement the accessible controls and localized copy; keep existing five primary settings controls intact while the palette disclosure is closed.
- [x] Run the focused Admin Settings tests in hosted-auth fixtures (2/2 palette/admin save suites, plus 3/3 loading/error states).

### Task 3: Apply the public palette safely

**Files:**
- Modify: `frontend/src/api/site.api.ts`, `frontend/src/context/SiteConfigContext.tsx`, `supabase/functions/rewind-api/http/routes/site_config.ts`, `repositories/public_site_config.ts`, and related Edge/Playwright tests.
- Update: `docs/frontend/FIGMA_HANDOFF.md`, `docs/frontend/FIGMA_PARITY_MATRIX.csv`, `docs/operations/RELEASE_EVIDENCE.md`, and `PLAN.md`.

- [x] Add failing tests for public custom/invalid sanitization and root CSS-variable application after reload.
- [x] Run focused tests and confirm custom CSS was ignored before implementation.
- [x] Implement safe defaults, sanitize public config, and set all five root variables together after each config load.
- [x] Run color/Admin focused tests, `npm run verify:build`, Deno check/tests, disposable DB verifier, and `git diff --check`.
- [x] Record local-only evidence and leave hosted Supabase/production unchanged.
