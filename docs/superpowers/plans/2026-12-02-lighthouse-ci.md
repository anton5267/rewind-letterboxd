# Lighthouse CI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add repeatable Lighthouse reports to REWIND pull-request CI without uploading them to a third-party report service.

**Architecture:** A dedicated read-only GitHub Actions job builds the production frontend with the same public Supabase settings as Pages, serves the build with Vite Preview on the API-allowlisted origin `127.0.0.1:5174`, verifies guest page readiness with Playwright, then runs pinned Lighthouse CI against those same pages. It uploads local reports as a GitHub Actions artifact. Stable accessibility and best-practice thresholds gate the job; performance below 90 is a warning until runner variance is understood.

**Tech Stack:** GitHub Actions, Node.js, npm, Playwright, Lighthouse CI CLI, Vite Preview.

**Spec:** `docs/superpowers/specs/2026-12-02-lighthouse-ci-design.md`

## Global Constraints

- No production writes or secret credentials.
- Reports inherit the public repository's reader access; audit only public pages and provide no user-specific data or secrets.
- SEO is not gated on application routes with deliberate `noindex`.
- Use three Lighthouse runs per route to reduce natural measurement variance.
- Use Node.js 22.19.0 or newer for Lighthouse CI 0.16.1.
- Keep the local audit origin exactly `http://127.0.0.1:5174`, which the deployed API allows through CORS.
- Skip fork pull requests so untrusted code cannot trigger live production API traffic with the public key.

## Review Focus

- SPA deep links must resolve through Vite Preview — start the production build on the fixed allowed origin `127.0.0.1:5174`.
- Reports must survive failed score assertions — artifact upload must use `if: always()`, include the non-hidden `lighthouse-reports/` output, and tolerate absent output.
- Fork PRs must not need private secrets — build with the existing public Supabase publishable key repository variable, never a service-role key.
- Lighthouse score noise must not block normal PRs — only stable category gates fail initially; performance below 90 is a warning.
- Public routes must exercise distinct page types — include `/uk/home`, `/uk/films`, and `/uk/lists/discover`.
- Lighthouse must not pass an error boundary as a healthy page — verify JSON site config, a nonempty H1, completed page loading, and absence of the route-level retry error first.

---

### Task 1: Configure Lighthouse collection and assertions

**Files:**
- Create: `frontend/lighthouserc.cjs`
- Create: `frontend/playwright.lighthouse.config.ts`
- Create: `frontend/tests/lighthouse/public-routes.spec.ts`

**Interfaces:**
- Consumes: `frontend/dist` produced by `npm run build`, served by Vite Preview at the fixed API-allowlisted origin `127.0.0.1:5174`.
- Produces: `lighthouse-reports/manifest.json` and HTML/JSON reports for `/uk/home`, `/uk/films`, and `/uk/lists/discover`.

- [x] Configure fixed-origin URL collection on port 5174, three runs per route, accessibility and best-practice minimum 90, performance minimum 90 as warning, and turn off SEO assertions for `noindex` app shells.
- [x] Add a route readiness check first written to fail on the local SPA fallback; it requires HTTP 200 JSON site config, a nonempty H1, completed loading, no global retry error, and no mutating API calls.
- [ ] Run pinned `@lhci/cli` against the built app with the public Supabase configuration and inspect the manifest and reports.

### Task 2: Run Lighthouse in GitHub Actions

**Files:**
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: Task 1's LHCI config and the existing public frontend build.
- Produces: a dedicated CI status and a 30-day GitHub Actions report artifact that inherits the public repository's reader access.

- [x] Add a read-only job on Node 22.19.0 with npm cache, Chrome installation, production-configured build, fixed-origin preview, route readiness, pinned LHCI run, skip it on fork PRs, and upload artifacts even after assertion failure.
- [x] Validate YAML/config syntax and run the LHCI CLI locally; confirm reports are emitted into a visible artifact folder and not uploaded to an external service. (A correctly Supabase-configured local run remains pending; validate it in GitHub Actions where the repo publishable-key variable is available.)
