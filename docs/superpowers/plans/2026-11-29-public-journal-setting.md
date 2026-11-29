# Public journal setting implementation plan

> **For agentic workers:** execute this plan inline, task by task.

**Goal:** Make the existing admin `journal_enabled` setting control public journal UI.

**Architecture:** Extend the existing safe site-config endpoint with one boolean, guarded by a row-specific RLS policy for `rewind_edge_app`. A React provider shares the config across routes; journal UI and direct routes follow that public flag.

**Tech Stack:** React, TypeScript, Supabase Edge Functions, PostgreSQL RLS, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-public-journal-setting.md`

## Global constraints

- Keep production unchanged.
- Do not expose settings other than the explicitly documented public config fields.
- Default to existing behavior if config loading fails.
- Do not modify unrelated existing dirty files.

## Review focus

- Public config exposes exactly the documented fields (currently locale, journal-enabled, maintenance-mode, and site name).
- Disabled state hides desktop/mobile navigation and public journal surfaces.
- Disabled direct `/journal` and `/journal/:slug` routes redirect to the current language's home.
- Config failure keeps existing journal behavior.
- RLS grants visibility only to the explicit public settings in addition to the existing locale policy.

### Task 1: Public config and RLS

**Files:** API repository, route, repository contract, handler tests, generated Supabase migration.

- [x] Extend public config response with `journalEnabled`.
- [x] Add route contract coverage and row-scoped policy.
- [x] Add CI SQL verification for the exact public setting rows.
- [x] Keep migration local; do not apply it to hosted Supabase.

### Task 2: Shared frontend setting

**Files:** site API, new context/provider, app root, Header, Home, GlobalSearch, localized routes.

- [x] Fetch safe config once and share it; refresh immediately after an admin saves the toggle.
- [x] Hide journal navigation, Home section, and search results when disabled.
- [x] Redirect direct journal routes to localized Home.

### Task 3: Verify and document

- [x] Run focused API and UI checks plus build/typecheck.
- [x] Update project status without claiming production rollout.
- [ ] Replay the new RLS assertion in CI before release.
