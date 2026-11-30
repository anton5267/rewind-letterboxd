# TMDB in-app movie preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let every visitor inspect a full, localized TMDB film page in REWIND and explicitly add the selected title to their Watchlist.

**Architecture:** Use the existing Supabase Edge Function as a server-side TMDB credential boundary. Add one read-only detail endpoint with bounded cache and a localized React route; keep imports behind the existing confirmed-auth action and database transaction.

**Tech Stack:** React, TypeScript, Vite, React Router, Playwright, Supabase Edge Functions (Deno), PostgreSQL (existing schema only), TMDB API v3.

**Spec:** `docs/superpowers/specs/2026-11-30-tmdb-in-app-movie-preview-design.md`

## Global Constraints

- Do not bulk mirror TMDB or write database rows while browsing a preview.
- Keep `TMDB_API_KEY` server-side.
- Keep authenticated explicit import behavior and the five-new-films-per-user-per-UTC-day quota unchanged.
- Do not add a migration, paid service, or production content.
- Keep attribution and non-endorsement text visible.

## Review Focus

- Unknown, malformed, or out-of-range movie IDs → bounded 400/404, no provider or DB call.
- TMDB provider 429, timeout, or malformed data → sanitized retryable message; no secret or raw provider response.
- Missing localized title/overview/images/credits → page remains useful and never fabricates sample content.
- Guest selecting Add → returns through login to the same localized preview; no import call before authentication.
- Cached detail GET → public cache with exact CORS origin; it never performs any catalogue or user-list writes.

---

### Task 1: Localized provider details contract

**Files:** `supabase/functions/rewind-api/tmdb.ts`, `supabase/functions/rewind-api/tmdb_test.ts`

**Interface:** `fetchTmdbMovie(id, apiKey, fetcher, baseUrl, language = "en") -> Promise<TmdbMovie>` preserves the existing English default for imports and maps `uk` to `uk-UA` for detail reads.

- [x] Add tests for localized request and normalized detail fields, missing optional fields, and English import default.
- [x] Run focused Deno tests and confirm expected red (TS2554: the locale argument was not yet supported).
- [x] Implement locale-aware provider request without changing importer defaults.
- [x] Run focused Deno tests and confirm green (**16/16**, Deno 2.9.6 in the pinned container).

### Task 2: Public read-only Edge endpoint

**Files:** `supabase/functions/rewind-api/http/routes/tmdb_catalog.ts`, `contracts/repository.ts`, `repositories/tmdb_catalog.ts`, `handler_test.ts`, `contracts/catalog.ts`

**Interface:** repository method `getTmdbMoviePreview(tmdbId: number, language: "uk" | "en"): Promise<TmdbMovie>`; route `GET /api/tmdb/movies/:tmdbId?language=uk|en` returns the normalized object with `Cache-Control: public, max-age=300, stale-while-revalidate=600`.

- [x] Test valid GET, exact CORS, cache header, bad ID/language, provider 404 and no import/DB calls.
- [x] Run focused Deno tests and confirm expected red.
- [x] Implement validation, normalized GET, and bounded in-memory cache.
- [x] Run focused route/provider tests and confirm green (**85/85**, Deno 2.9.6 in pinned container).

### Task 3: Localized in-app page and result links

**Files:** `frontend/src/api/movies.api.ts`, `frontend/src/App.tsx`, new `frontend/src/pages/TmdbMoviePreview.tsx`, new `frontend/src/pages/TmdbMoviePreview.module.css`, `frontend/src/pages/Search.tsx`, `frontend/src/pages/FilmsDiscover.tsx`, `frontend/src/components/TmdbFeaturedFallback.tsx`, `frontend/src/i18n.ts`.

- [x] Add Playwright failing tests for UK/EN provider details, 404/retry, responsive overflow, guest no-write behavior, and authenticated explicit import.
- [x] Implement route, page, localized copy, accessible states, and links from TMDB search/discovery/featured cards.
- [x] Run focused Playwright tests (**3/3**) and `npm run verify:build` (typecheck + production build succeeded).

### Task 4: Release evidence

**Files:** `docs/backend/API.md`, `docs/operations/RELEASE_EVIDENCE.md`, `PLAN.md`.

- [x] Document the read-only route, cache, attribution, and explicit import boundary.
- [ ] Run the full required CI workflows and inspect Cloudflare preview smoke.
- [ ] Leave production deployment and user data unchanged.
