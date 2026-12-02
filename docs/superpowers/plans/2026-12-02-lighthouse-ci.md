# Lighthouse CI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add repeatable Lighthouse reports to REWIND pull-request CI without uploading them to a third-party report service.

**Architecture:** A dedicated read-only GitHub Actions job builds the production frontend with the same public Supabase settings as Pages, runs pinned Lighthouse CI against the static SPA build, and uploads its local reports as an Actions artifact. Stable accessibility and best-practice thresholds gate the job; performance below 90 begins as a warning until runner variance is understood.

**Tech Stack:** GitHub Actions, Node.js, npm, Lighthouse CI CLI, static Vite build.

**Spec:** `docs/superpowers/specs/2026-12-02-lighthouse-ci-design.md`

## Global Constraints

- No production writes or secret credentials.
- Reports inherit the public repository's reader access; audit only public pages and provide no user-specific data or secrets.
- SEO is not gated on application routes with deliberate `noindex`.
- Use three Lighthouse runs per route to reduce natural measurement variance.

## Review Focus

- SPA deep links must resolve on LHCI's static server — configure SPA mode and audit a deep public route.
- Reports must survive failed score assertions — artifact upload must use `if: always()` and tolerate absent output.
- Fork PRs must not need private secrets — build with the existing public Supabase publishable key repository variable, never a service-role key.
- Lighthouse score noise must not block normal PRs — only stable category gates fail initially; performance below 90 is a warning.
- Public routes must exercise distinct page types — include home, films catalogue, and public lists.

---

### Task 1: Configure Lighthouse collection and assertions

**Files:**
- Create: `frontend/lighthouserc.cjs`

**Interfaces:**
- Consumes: `frontend/dist` produced by `npm run build`.
- Produces: `.lighthouseci/manifest.json` and HTML/JSON reports for `/uk/`, `/uk/films/`, `/uk/lists/`.

- [x] Configure static SPA serving, three runs per URL, accessibility and best-practice minimum 90, performance minimum 90 as warning, and turn off SEO assertions for `noindex` app shells.
- [x] Run pinned `@lhci/cli` locally against the built app and inspect the manifest and reports.

### Task 2: Run Lighthouse in GitHub Actions

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: Task 1's LHCI config and the existing public frontend build.
- Produces: a dedicated CI status and a 30-day GitHub Actions report artifact that inherits the public repository's reader access.

- [x] Add a read-only job with Node/npm cache, production-configured build, pinned LHCI install/run, and artifact upload that runs even after assertion failure.
- [x] Validate YAML/config syntax and run the complete LHCI command locally; confirm artifacts are not configured for external upload.
