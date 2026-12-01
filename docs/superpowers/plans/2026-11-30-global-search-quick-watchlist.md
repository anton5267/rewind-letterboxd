# Desktop Search Quick Watchlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let desktop users quickly add existing REWIND search results to Watchlist and let guests resume search after login.

**Architecture:** Keep the action within the existing `GlobalSearch` film card and use the idempotent `setMovieFlag` API. Use localized router navigation for guests, local per-card mutation feedback for signed-in users, and CSS to match the desktop-only Figma affordance.

**Tech Stack:** React, TypeScript, React Router, CSS Modules, i18n, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-global-search-quick-watchlist.md`

## Global Constraints

- Never auto-import TMDB search results.
- Preserve the existing REWIND movie detail link.
- Keep the plus action hidden at viewport widths of 1100px and below.
- Announce pending/success/error states to assistive technology.

## Review Focus

- Guest return route: assert login receives the localized search pathname, query, and hash in `returnTo` state.
- Duplicate clicks: assert the control is disabled while pending and API is called once.
- API failure: assert an announced error and an enabled retry action.
- Responsive boundary: assert hidden at 1100px and visible at 1101px.
- Keyboard use: assert focusable control with a translated accessible name.

---

### Task 1: Search plus action and accessible state

**Files:**
- Modify: `frontend/src/pages/GlobalSearch.tsx`
- Modify: `frontend/src/pages/GlobalSearch.module.css`
- Modify: `frontend/src/i18n.ts`
- Modify: `frontend/tests/e2e/global-search-responsive.spec.ts`

- [x] Add Playwright cases for guest redirect, authenticated add/success/error, and responsive visibility.
- [x] Run the focused tests against this worktree's own Vite server; an unrelated server on port 3000 initially served stale code, so verification moved to ports 4174/4175 without stopping that process.
- [x] Add card-local mutation state; use `setMovieFlag(movie.id, "watchlist")` and preserve the current search URL in guest login router state.
- [x] Add localized accessible labels and status messages in English and Ukrainian.
- [x] Add a desktop-only overlay plus control matching the READY poster affordance.
- [x] Rerun the responsive search suite and frontend production build.
