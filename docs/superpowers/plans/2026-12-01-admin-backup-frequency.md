# Admin backup frequency Implementation Plan

> **For agentic workers:** execute task-by-task in this worktree using the existing native workflow. Keep changes local until the already-approved Figma/release gates are complete.

**Goal:** Make the Admin Settings backup-frequency value control authenticated daily, weekly, or manual-only encrypted backups.

**Architecture:** Store an admin-only `backup_frequency` row in the existing private `rewind.site_settings` table. Validate reads and writes in the current Edge Admin API, expose a localized select in the existing settings editor, and let a scheduled GitHub Actions policy job decide whether the existing encrypted backup job runs. Manual backup and disposable restore paths stay independent.

**Tech Stack:** PostgreSQL/Supabase migrations, Deno Edge API, React/TypeScript, GitHub Actions YAML.

**Spec:** `docs/superpowers/specs/2026-12-01-admin-backup-frequency.md`

## Global Constraints

- Values are exactly `daily`, `weekly`, and `manual`; existing installs default to `daily`.
- Only the authenticated Admin API reads/writes the setting; public config never returns it.
- Weekly means Monday at 02:17 UTC; manual dispatch backup ignores the frequency.
- The schedule check fails closed on query errors and invalid values, but missing rows default to daily during migration rollout.
- Restore remains explicit, manual, and disposable; never restore to production.
- Keep encrypted artifact validation and 30-day retention unchanged.
- No production Supabase changes, Actions dispatches, or Figma writes.

## Review Focus

- Scheduled events have no `workflow_dispatch` input and must still reach the policy gate.
- Manual backup must run even when the policy job is skipped or fails to start.
- Manual restore must not depend on the scheduled policy job.
- An invalid/missing database value must not silently disable scheduled backups.
- The setting must remain absent from public config and unauthorized users must not update it.

---

### Task 1: Persist and validate the setting

**Files:**
- Modify generated migration `supabase/migrations/20261130232528_admin_backup_frequency.sql`.
- Modify `supabase/functions/rewind-api/http/routes/admin_accounts.ts`.
- Modify `supabase/functions/rewind-api/repositories/admin_operations.ts`.

**Interfaces:** Keep the existing `{ key, value }` Admin Setting API contract; add `backup_frequency` to the admin-only allowlist and settings read query.

- [x] Seed `backup_frequency=daily` with `ON CONFLICT DO NOTHING` and no public read policy.
- [x] Validate only `daily`, `weekly`, or `manual` in the PUT route.
- [x] Include the row in `getAdminSettings`; leave public config's allowlist unchanged.

### Task 2: Add localized Admin Settings control

**Files:**
- Modify `frontend/src/pages/AdminDashboard.tsx`.
- Modify `frontend/src/i18n.ts`.

**Interfaces:** Use existing `AdminSetting[]`, `updateAdminSetting`, and Save/error/focus flows.

- [x] Render `backup_frequency` as a select with `daily`, `weekly`, and `manual` values.
- [x] Add matching Ukrainian and English labels/options.
- [x] Retain existing dirty-state, Save action, retry behavior, and keyboard focus.

### Task 3: Gate scheduled encrypted backups

**Files:**
- Modify `.github/workflows/backup-supabase.yml`.

**Interfaces:** Add a scheduled-only policy job exposing `should_backup`; the backup job depends on it for scheduled events while preserving the explicit manual backup path. Restore remains independent.

- [x] Read only `rewind.site_settings.backup_frequency` through the existing session-pooler secrets using the pinned PostgreSQL 17.11 client.
- [x] Default a missing row to `daily`; fail on connection/query error or invalid values.
- [x] Map `daily` to every run, `weekly` to Monday UTC, and `manual` to skip.
- [x] Keep manual backup and restore behavior, GPG encryption, rowset checks, and 30-day artifacts unchanged.

### Task 4: Reconcile release documentation

**Files:**
- Modify `docs/operations/DEPLOYMENT_POSTGRESQL.md`.
- Modify `PLAN.md` and `docs/operations/RELEASE_EVIDENCE.md`.

- [x] Document the three values, UTC schedule, default behavior, and manual restore boundary.
- [x] State clearly that the schedule becomes active only after merge to the default branch and that production migration application is still a separate release action.
- [x] Run `git diff --check` and inspect the final migration/API/UI/workflow diffs. Do not apply the migration, dispatch Actions, or write production data.
