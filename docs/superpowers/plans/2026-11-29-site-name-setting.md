# Site name setting implementation plan

> **For agentic workers:** execute inline, task by task.

**Goal:** Make the existing site-name setting affect browser tab titles.

**Architecture:** Read the explicitly allowed `site_name` row with the other public config rows, normalize it at the API boundary, and have route metadata consume the shared value. Keep the static REWIND wordmark unchanged.

**Tech Stack:** React, TypeScript, Supabase Edge Functions, PostgreSQL RLS, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-site-name-setting.md`

## Tasks

### 1. Config/RLS
- [x] Add `siteName` to the exact public config response and row allowlist.
- [x] Verify unexpected repository fields are omitted.

### 2. Browser titles
- [x] Use configured name for page title suffix and maintenance title.
- [x] Refresh config after saving site name in Admin Settings.

### 3. Verification
- [x] Verify dynamic title changes through Admin Settings save flow.
- [x] Keep migration local pending CI replay.
