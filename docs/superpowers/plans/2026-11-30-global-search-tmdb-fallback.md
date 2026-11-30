# Global Search TMDB Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically continue an empty selected Films search from REWIND into the existing TMDB search flow.

**Architecture:** Add a guarded redirect in GlobalSearch after the successful response for the current query, language, and retry. Reuse `/films?q=…`; keep the current TMDB API and explicit import action.

**Tech Stack:** React, TypeScript, React Router, Playwright E2E.

**Spec:** `docs/superpowers/specs/2026-11-30-global-search-tmdb-fallback-design.md`

## Global Constraints

- Only fallback for selected Films searches with query length ≥ 2 and zero REWIND film results.
- Do not fall back after errors or when another search category is selected.
- Do not import data or make a write request automatically.
- Preserve the query and localized route.

## Review Focus

- A stale result from the prior query must not redirect the current search: test query-scoped response gating.
- A successful non-film category result must not redirect: test the All tab remains on Global Search.
- A local film match must remain on Global Search: test no fallback for positive REWIND results.
- A TMDB result must be discoverable without a mutation: assert the details link and no import POST.
- Locale and query characters must survive routing: test the localized query URL and decoded query.

---

### Task 1: Fall back from an empty Films category to TMDB search

**Files:**
- Modify: `frontend/src/pages/GlobalSearch.tsx`
- Test: `frontend/tests/e2e/search-controls.spec.ts`
- Modify: `PLAN.md`
- Modify: `docs/operations/RELEASE_EVIDENCE.md`

**Interfaces:**
- Reuse current `searchGlobal(query, lang, 6)` results and current `path(`/films?q=${encodeURIComponent(query)}`)` category destination.
- The destination's existing `Search` component calls `searchTmdbMovies` and displays localized results without importing them.

- [x] **Step 1: Write a failing Playwright test** asserting that a successful empty Films result redirects to localized `/films?q=…`, a TMDB result is displayed there, and no import POST occurs.
- [x] **Step 2: Run the new test and confirm it fails** because the browser remains on `/search` with the empty state.
- [x] **Step 3: Add the minimal guarded redirect** in `GlobalSearch.tsx`, keyed to the current query/language/retry response so stale data cannot trigger it. Restrict it to selected Films, query length ≥ 2, successful search, and zero film matches.
- [x] **Step 4: Run focused E2E coverage** for empty fallback, local film match, another category, query/locale preservation, and no automatic import; confirm green (18/18).
- [x] **Step 5: Run `npm run verify:build`** from `frontend/` and `git diff --check`.
- [x] **Step 6: Record observed behavior and preview/CI evidence** in the release evidence and plan; commit the change (`291afd8`, docs follow-up `a963699`).
