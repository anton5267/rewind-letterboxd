# Admin Site Policy Settings Implementation Plan

Implement the approved-autonomy design in `docs/superpowers/specs/2026-12-01-admin-site-policy-settings.md`. Work in the existing PR branch. Do not write to production Supabase or deploy stable Pages.

## Task 1 — Character-count and settings validators

**Files:** `supabase/functions/rewind-api/site_settings.ts`, `site_settings_test.ts`, `http/routes/admin_accounts.ts`

- Add typed defaults and parsers for timezone, font, publication policy, monthly limits, character limit, and catalog refresh frequency.
- Count Unicode code points consistently in Edge and frontend; reject values outside the documented bounds and enum sets.
- Extend the admin settings PUT allowlist and add one regression per key plus malformed, boundary, non-admin, and unauthenticated cases.
- Run the focused Deno test first and confirm the new cases fail before implementation.

## Task 2 — Schema, seed values, and row policies

**Files:** new timestamped migration under `supabase/migrations/`, `scripts/verify-public-site-config-rls.sql`, `scripts/verify-supabase-review-rls.ps1`, relevant SQL verifier files.

- Seed the seven settings with `ON CONFLICT DO NOTHING`.
- Add `publication_pending` flags to reviews, comments, and lists with false defaults and indexes needed for pending moderation queries.
- Extend public read policies to reject pending public content and keep the pending flag writable only by `rewind_edge_app`.
- Expose exactly the approved public configuration keys; assert the private policy/limit/refresh values are invisible to `rewind_edge_reader` and `rewind_edge_test`.
- Add red SQL assertions before editing the migration/policies; run the pinned clean disposable PostgreSQL replay after implementation.

## Task 3 — Authenticated Admin settings contract and UI

**Files:** `repositories/admin_operations.ts`, `http/routes/admin_accounts.ts`, `frontend/src/pages/AdminDashboard.tsx`, Admin CSS, `frontend/src/i18n.ts`, settings E2E.

- Load and save every setting through the existing authenticated admin routes and audit log.
- Replace the current condensed panel with the READY desktop field groups and source ordering; retain responsive mobile disclosure and existing supported settings.
- Add localized value summaries, helper text, and field-level errors for limits, manual publication, time zone, font, and scheduled refresh.
- Test every setting save and invalid value in UK/EN using the current local fixture harness before changing production code.

## Task 4 — Content limits and monthly caps

**Files:** `repositories/reviews.ts`, `repositories/lists.ts`, `repositories/comments.ts`, related parsers/routes and Deno tests; user create/edit form components and E2E.

- Read the validated policy row inside the authenticated write transaction.
- Enforce review/list monthly limits after locking the owning user row; count only newly created reviews and custom lists in the UTC month.
- Enforce the configured code-point limit for new/changed reviews, comments, and descriptions without preventing reads or unrelated updates of legacy longer text.
- Return stable 429 errors for quota exhaustion and 400 for text over the configured limit; verify UK/EN inline messages and remaining-cap UI text.

## Task 5 — Manual publication and administrator approval

**Files:** review/list/comment repositories, public RLS and queries, own-content API responses, Admin Reviews/Comments/Lists, moderation routes and tests.

- With `publication_policy=manual`, create public submissions as pending and non-public; leave private lists owner-only and immediately usable.
- Keep pending content visible to its author, excluded from every public detail/feed/search/count/report path, and discoverable in a dedicated admin pending filter.
- On publish, clear the pending flag and explicitly set public visibility; keep hide/unhide and delete actions separate.
- Add end-to-end disposable SQL/API tests covering owner, guest, admin, and non-admin behavior before enabling the policy.

## Task 6 — Public runtime display settings

**Files:** `repositories/public_site_config.ts`, `http/routes/site_config.ts`, `frontend/src/api/site.api.ts`, `SiteConfigContext.tsx`, `frontend/src/i18n.ts`, global CSS/font tokens, tests.

- Return only validated timezone and font keys in public config.
- Apply the timezone to date-time formatting and the selected local font stack to the site root without fetching remote fonts.
- Preserve existing UTC date-only journal/archive formatting.
- Verify fallback for malformed values, UK/EN date output, and font switch/reload with deterministic API fixtures.

## Task 7 — Scheduled catalog refresh policy

**Files:** `supabase/functions/rewind-api/internal` TMDB refresh handler/repository and tests, migration/cron verifier as needed.

- Keep the cron schedule itself stable and let the existing authenticated worker decide daily, Monday UTC, or manual from the validated setting.
- Keep explicit admin sync and user-facing TMDB search/detail reads independent of the scheduled refresh setting.
- Test the policy through an injected clock and confirm manual mode makes no scheduled TMDB request.

## Task 8 — Integration, responsive acceptance, and release evidence

**Files:** focused frontend and Edge test suites, RLS SQL verifier, `docs/frontend/FIGMA_HANDOFF.md`, `docs/frontend/FIGMA_PARITY_MATRIX.csv`, `docs/operations/RELEASE_EVIDENCE.md`, `PLAN.md`.

- Run focused tests for every new behavior, then frontend build, full Deno suite, clean PostgreSQL migration replay/RLS verifiers, and changed-route Playwright at 320/393/768/1024/1440px.
- Compare the desktop and phone Admin Settings pages to current READY/DRAFT Figma source; record exact scope and data-dependent limits.
- Push the candidate and inspect GitHub verify/migration replay plus Cloudflare Preview. Do not merge or deploy stable production until the remaining site-wide route audit is accepted.

## Task 9 — Admin site logo upload

**Files:** `profile_storage.ts`, admin account route/repository and contracts, public site config, `Header.tsx`, `Footer.tsx`, Admin Settings, a migration, storage/route/Playwright tests, RLS verifier, release evidence.

- Add one public `site_logo_url` setting whose only stored values are empty or the fixed `site/logo` object path. Allow only administrators to upload/delete it through a dedicated Edge route; use the existing bounded JPEG/PNG parser and server-side Storage credentials.
- Reuse the current public media bucket and fixed object path with upsert to avoid unbounded orphaned uploads. Keep the bucket's existing size/MIME limits and never expose the Storage secret to the browser.
- Construct the public URL on the server from the configured Supabase project URL; append the setting update revision to bypass cached logo content. Reject arbitrary URLs and paths.
- Add a localized accessible file picker/preview/restore-default action matching the Figma Logotype row. Apply the public logo to header and footer with the bundled asset as fallback.
- Write red tests for anonymous/non-admin rejection, MIME/size/path validation, public config allowlisting, storage upload behavior, admin UI upload/reset, and header/footer refresh before implementation. Verify all behavior on disposable PostgreSQL and UK/EN Playwright; do not write to hosted Supabase or production during this task.

## Task 10 — Figma contextual time/font action labels

**Files:** `frontend/src/pages/AdminDashboard.tsx`, `frontend/src/i18n.ts`, `frontend/tests/e2e/admin-settings-mobile-figma.spec.ts`.

- The READY source labels the timezone action “Change Time” and places “Change Front” beside “Font on the Site”; interpret the latter as its source typo for the font change. Keep the existing explicit-save behavior and assign localized action labels to the corresponding timezone/font buttons.
- Assert UK/EN button names and verify each still persists the selected value and updates public config.

## Review focus

- Concurrent create requests must not exceed the per-user monthly caps.
- Pending content must remain private even when a public-read SQL path is added or omitted in a handler.
- Malformed settings must fall back safely or fail closed; never become unchecked CSS, timezone, or SQL values.
- A moderator publishing a pending list must preserve the owner's selected visibility and publication timestamp behavior.
- Manual catalog refresh must not disable explicit TMDB reads or administrator sync.
