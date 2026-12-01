# Maintenance mode implementation plan

> **For agentic workers:** execute inline, task by task.

**Goal:** Make the existing maintenance toggle control the public website while preserving administrator recovery access.

**Architecture:** Return only the four explicitly public settings in one RLS-scoped site-config query. A localized route gate displays a dedicated page for non-admin product routes, while auth recovery paths and admins remain able to access the app.

**Tech Stack:** React, TypeScript, Supabase Edge Functions, PostgreSQL RLS, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-maintenance-mode.md`

## Constraints

- Keep hosted Supabase and production deployment untouched.
- Public config must never return the full settings table.
- Keep login, recovery, reset, and email callback usable during maintenance.
- Treat config failure as maintenance off.

## Tasks

### 1. Public config and RLS
- [x] Return the locale, journal flag, and maintenance flag from one repository read.
- [x] Add only the `maintenance_mode` row to the Edge app SELECT allowlist.
- [x] Assert exact public response and exact RLS-visible rows.

### 2. Frontend gate
- [x] Add the localized maintenance page.
- [x] Gate product routes for non-admin users and preserve auth recovery routes, including trailing-slash callbacks.
- [x] Refresh public config immediately after an admin saves the toggle.

### 3. Verification
- [x] Run full Edge tests, focused browser flows, frontend build/typecheck, and diff checks.
- [x] Leave hosted release gated on CI migration replay and the existing design/Auth acceptance.
