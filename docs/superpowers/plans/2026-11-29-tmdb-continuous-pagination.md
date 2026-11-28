# TMDB Continuous Pagination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show all sequentially reachable TMDB search and discovery results in 8-card app pages without skipping provider results.

**Architecture:** Translate each 8-item app page into one or two 20-item TMDB pages, retaining the current API response shape and filters. Cap app pages at 1,250 (500 provider pages × 20 results ÷ 8) and enforce the same limit in Edge routes and the Films UI.

**Tech Stack:** Deno TypeScript Edge Function, React/TypeScript, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-tmdb-continuous-pagination-design.md`

## Global Constraints

- Keep 8 TMDB cards per REWIND page.
- Keep the TMDB credential and provider calls server-side.
- TMDB API page numbers remain 1–500; public REWIND TMDB page numbers become 1–1,250.
- Search and discovery preserve all current query filters, locale, validation, caching, and explicit authenticated import behavior.
- Do not bulk-import films or write to production/Supabase during this work.

## Review Focus

- A boundary window (results 17–24) must join provider page 1 and page 2 exactly once.
- A non-boundary window (results 9–16) must not skip provider items or require provider page 2.
- Search results and discovery results must use the same page mapping while preserving year/genre/rating/language filters.
- The last app page must not request provider page 501; `totalPages` and page validators must agree at 1,250.
- Malformed provider rows, duplicate TMDB IDs, an empty provider page, or fewer-than-expected results must not crash or duplicate cards.

---

### Task 1: Prove continuous search and discovery windows

**Files:**
- Modify: `supabase/functions/rewind-api/tmdb_test.ts`
- Modify: `supabase/functions/rewind-api/handler_test.ts`

**Interfaces:**
- Uses public `searchTmdbMoviePage(query, year, key, fetcher, baseUrl, page, language)`.
- Uses public `discoverTmdbMoviePage({page, year, genreId, minRating, language}, key, fetcher, baseUrl)`.
- App page size 8; mocked provider page size 20; provider max page 500; app max page 1,250.

- [x] Add a failing search test for app page 2 returning provider results 9–16 while requesting provider page 1.
- [x] Add a failing search test for app page 3 joining results 17–20 from provider page 1 and 21–24 from page 2, with no duplicate IDs.
- [x] Add a failing discovery test for the same boundary while preserving year, genre, rating, language and adult-exclusion query parameters.
- [x] Add upper-bound tests: app page 1,250 maps only to provider page 500; 1,251 is rejected; derived page count caps at 1,250 when TMDB reports more than 500 provider pages.
- [x] Ran `npx --yes deno test --allow-env --allow-net ...tmdb_test.ts ...handler_test.ts`; 5 new regression assertions failed against the old implementation, confirming skipped results and the old page cap.

### Task 2: Implement provider-to-app page mapping

**Files:**
- Modify: `supabase/functions/rewind-api/tmdb.ts`
- Modify: `supabase/functions/rewind-api/http/routes/tmdb_catalog.ts`
- Modify: `frontend/src/pages/Search.tsx`
- Test: `supabase/functions/rewind-api/tmdb_test.ts`, `supabase/functions/rewind-api/handler_test.ts`

**Interfaces:**
- Keep `TmdbMovieCandidatePage` shape `{ content, page, totalPages, totalResults }`; `page` is the REWIND page and `content` contains at most 8 cards.
- Define provider max 500, provider batch size 20, REWIND page size 8, derived max page 1,250.

- [x] Implement one shared provider-window mapper for search/discovery; preserve filtering and deduplicate by TMDB ID before returning the 8-item window.
- [x] Fetch a second provider page only when the requested 8-item window crosses the boundary.
- [x] Calculate reachable app `totalPages` and `totalResults` from the provider result count capped at 500 and expose at most 1,250 app pages.
- [x] Update only public TMDB route validation and Films UI page parsing from max 500 to max 1,250. Leave Admin provider page inputs at 500.
- [x] Reran the Task 1 Deno command: **96 passed, 0 failed**.

### Task 3: Verify end-to-end candidate and record evidence

**Files:**
- Modify: `docs/operations/RELEASE_EVIDENCE.md`
- Modify: `PLAN.md`

- [x] Run the focused Deno tests (**96 passed**) and `scripts/verify-supabase-review-rls.ps1` against disposable PostgreSQL/Auth/TMDB mocks; transactional import, privacy flows, migrations and cleanup passed.
- [x] Run `frontend/npm run verify:build` and focused TMDB/Films Playwright (**1 passed**) including the page 1,250 UI bound.
- [x] Ran `git diff --check`, reviewed the implementation/test/docs diff, committed only task files, and pushed `codex/motion-system` as PR #48.
- [x] GitHub `verify`, isolated Supabase migration replay, and Cloudflare Pages preview succeeded. Supabase Preview was skipped because no Supabase branch database exists. A focused Playwright run passed against Cloudflare preview with API calls intercepted; live CORS/API acceptance remains open. No production deployment or hosted Supabase mutation.
