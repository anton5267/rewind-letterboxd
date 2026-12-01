# TMDB Featured Lists Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give visitors real TMDB film discovery on the Featured Lists page when REWIND has no curated community lists.

**Architecture:** Reuse the existing public `discoverTmdbMovies` API for one localized page of popular candidates. Render it as an explicitly TMDB-labeled fallback only when the curated feed returned successfully with no entries; direct users into the existing REWIND search/import flow.

**Tech Stack:** React, TypeScript, React Router, existing Axios API client, CSS modules, existing i18n and resilient-image components.

**Spec:** `docs/superpowers/specs/2026-11-30-tmdb-discovery-featured-fallback-design.md`

## Global Constraints

- Keep curated Featured Lists as the primary content and render fallback only after an empty successful response.
- Do not add production/database rows, synthetic lists or authors, migrations, Edge Function changes, or silent TMDB imports.
- Localize user-visible text in Ukrainian and English and include TMDB attribution.
- Reuse existing API, image, retry, locale, and route patterns; do not add dependencies.
- Do not add or run tests; verify with frontend typecheck and production build.

## Review Focus

- Featured API loading/error must not briefly expose the TMDB fallback.
- A successful empty TMDB result must have a clear localized state.
- A failed TMDB request must show an accessible retry that preserves focus.
- Missing or failed poster images must retain readable titles and usable REWIND search links.
- A locale change must load localized titles without keeping stale previous-locale results.

### Task 1: Implement the empty-state discovery component

**Files:**
- Create: `frontend/src/components/TmdbFeaturedFallback.tsx`
- Create: `frontend/src/components/TmdbFeaturedFallback.module.css`
- Modify: `frontend/src/pages/PublicLists.tsx`
- Modify: `frontend/src/pages/PublicLists.module.css`
- Modify: `frontend/src/i18n.ts`

**Interfaces:**
- Consumes `discoverTmdbMovies({ page: 1, language: "uk" | "en" })` and its `TmdbMovieCandidate[]` response.
- Produces a localized section with loading, retryable error, empty, and populated states; populated cards link to `/films?q=<encoded title>` and include a link to `/films`.

- [x] Add matching Ukrainian and English strings for the fallback heading, explanatory copy, per-card search action, empty result, and retry status.
- [x] Implement a locale-keyed discovery request with stale-response protection and one explicit retry control.
- [x] Render up to one TMDB page of real cards with resilient poster fallback, title/year/rating, and source attribution.
- [x] Add responsive CSS and visible keyboard focus styles without changing curated list styles.
- [x] Render the component only when the featured request has succeeded, its current response is loaded, and all featured category groups are empty.
- [x] Review the diff to confirm no DB, auth, import, or existing curated-card behavior changed.

### Task 2: Verify the frontend artifact

**Files:**
- Verify: `frontend/`

- [x] Run the frontend production typecheck/build command `npm run verify:build` from `frontend/`.
- [x] Run `git diff --check` and review the final status/diff for accidental generated files or unrelated edits.
- [x] Keep this preview-only change out of production; the separate hosted Auth/email gates remain open.
