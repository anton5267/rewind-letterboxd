# Admin Announcements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable a bilingual, confirmed, admin-only in-app announcement flow delivered atomically to active users.

**Architecture:** Store one localized campaign in a new private `rewind` table and link recipient notification rows to it. Add Edge endpoints for recipient count and transactional send; update the Admin Activity composer and the user/Admin notification APIs and views to render the new type.

**Tech Stack:** Supabase PostgreSQL migrations, Deno Edge Function TypeScript, React/TypeScript, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-admin-announcements-design.md`

## Global Constraints

- Do not send email, push, or external messages.
- Do not create production campaign or notification rows; do not deploy.
- Preserve existing `FOLLOW` and `REVIEW_LIKED` behavior and recipient privacy.
- Require active-admin authorization in the Edge repository transaction.
- Preserve the untracked `in` file.

## Review Focus

- A non-admin must not read audience size, create campaigns, or view other recipients' campaigns.
- Partial campaign delivery must roll back with the campaign record.
- Blank, whitespace-only, oversized, malformed, or unsupported-locale copy must fail validation.
- UK and EN recipients must see the matching campaign copy; existing event cards must not regress.
- Repeated form submission must be prevented while sending and must not duplicate a committed delivery batch from one UI action.

---

### Task 1: Database model and access policy

**Files:**
- Create: `supabase/migrations/<next timestamp>_admin_announcement_campaigns.sql`
- Test: isolated Supabase migration replay and PostgreSQL policy/constraint checks

**Steps:**
- [x] Add a campaign kind enum/check, localized title/body fields, creator/timestamp, and identity key.
- [x] Add nullable `notifications.campaign_id`, FK, index, and consistency check tying `ANNOUNCEMENT` rows to a campaign and ordinary notification rows to a null campaign.
- [x] Grant least-privilege access to `rewind_edge_app`; add active-admin campaign write/read policy and recipient-through-own-notification campaign read policy.
- [x] Add replay assertions for constraints, RLS, grants, and FK behavior.
- [x] Run the isolated migration replay after implementation; full CI migration replay passed on code-equivalent head `ed51a65` (run `46214135028`). This validates the migration, RLS/grants and clean replay; no production campaign rows were created.

### Task 2: Edge API and transactional repository

**Files:**
- Modify: `supabase/functions/rewind-api/contracts/admin.ts`, `contracts/social.ts`, `contracts/repository.ts`
- Modify: `http/routes/admin_communication.ts`, `repositories/notifications.ts`, repository composition
- Modify: focused Edge route/repository test files

**Steps:**
- [x] Add strict parser and request/response contracts for UK/EN campaign content.
- [x] Add admin-only audience count and send endpoints; use `confirmedAuthUser` and `beginAdminTransaction`.
- [x] Insert one campaign and recipient notification rows in one transaction; return campaign ID and delivery count; audit kind/count only.
- [x] Return localized campaign payload in user notification records without exposing recipient data.
- [x] Add a route contract test for authorization, validation, audience count, receipt, and existing event compatibility; Edge suite passes.
- [x] Run Deno checks and focused Edge tests through CI.

### Task 3: Admin composer

**Files:**
- Modify: `frontend/src/components/AdminActivity.tsx`, `.module.css`
- Modify: `frontend/src/api/admin.api.ts`, `frontend/src/i18n.ts`
- Test: new focused `frontend/tests/e2e/admin-announcement-composer.spec.ts`

**Steps:**
- [x] Replace disabled buttons and unavailable copy with a shared UK/EN composer.
- [x] Fetch and display the current active audience count; validate both locale fields and show errors accessibly.
- [x] Require explicit send confirmation; prevent duplicate submit; show success count or retryable failure.
- [x] Test both campaign kinds/locales, exact 120/1,000-character boundaries, blank/oversized rejection, cancellation, retry with idempotency-key reuse, and duplicate-submit prevention with API fixtures (`admin-announcement-composer.spec.ts`, 4/4 on local Vite; Edge contract boundary assertions run in CI).
- [x] Run frontend typecheck/build locally and in CI.

### Task 4: User and Admin inbox support

**Files:**
- Modify: `frontend/src/api/notifications.api.ts`, `pages/Notifications.tsx`, relevant CSS and `i18n.ts`
- Modify: `frontend/src/api/admin.api.ts`, `components/AdminNotifications.tsx`, relevant contracts/translations
- Test: focused notifications feed and Admin notifications specs

**Steps:**
- [x] Extend the notification model for UK/EN copy while keeping old notification fields intact.
- [x] Render campaign title/body using the current locale, with normal read state and unread counters.
- [x] Add a localized campaign type label/filter in Admin notification management.
- [x] Add UK/EN announcement inbox fixture coverage alongside the existing FOLLOW (`notification-background-updates.spec.ts`) and REVIEW_LIKED (`notification-review-link.spec.ts`) regression coverage.
- [x] Run frontend build/typecheck locally and in CI.

### Task 5: Documentation and preview acceptance

**Files:**
- Modify: `docs/frontend/FIGMA_HANDOFF.md`, `docs/project/PROJECT_REQUIREMENTS.md`, `PLAN.md`
- Modify: `docs/operations/RELEASE_EVIDENCE.md`

**Steps:**
- [x] Document the new functional Admin Activity action and the no-send/no-deploy boundary.
- [x] Run the complete relevant CI checks and isolated migration replay.
- [x] Verify branch preview routes and response headers; no campaign was sent.
- [x] Verify authenticated admin/inbox flows against isolated Edge + PostgreSQL fixtures; do not target production. CI runs `scripts/verify-supabase-review-rls.ps1` against disposable PostgreSQL 17 and local Auth/TMDB mocks, covering active audience selection, admin-only authorization, transactional delivery, idempotent retries/conflicts, localized inbox delivery, and audit persistence. The isolated browser composer/inbox scenarios also passed; no production campaign was sent.
- [x] Push the candidate on `codex/motion-system` and keep PR #48 in draft while the wider release gates remain open.
