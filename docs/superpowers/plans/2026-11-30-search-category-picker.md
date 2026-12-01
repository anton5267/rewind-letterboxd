# Search category picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the browser-native Search category popup with a Figma-aligned, accessible in-page listbox while preserving all current category and TMDB behaviors.

**Architecture:** Keep category and URL state in `GlobalSearch`; add local open/active-option state and a small listbox interaction surface there. Style the anchored popup in the existing CSS module, and extend focused E2E coverage to assert visual geometry and keyboard/pointer behavior.

**Tech Stack:** React, TypeScript, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-search-category-picker-design.md`

## Global Constraints

- Keep the seven READY Search categories, the product's Users/People distinction, and explicit TMDB navigation.
- Keep all labels localized in UK/EN and preserve result counts.
- No API writes or automatic film imports.
- Desktop and mobile popup surface uses `#282828`, `#4d4d4d` border, 20px corners, with an overlay that does not shift results.

## Review Focus

- Escape closes the menu and restores focus to its trigger.
- Arrow keys and Home/End move one active option without changing the selected route until Enter/Space.
- Selecting TMDB navigates to the existing localized catalog search and performs no import.
- Long/localized labels stay inside the popup at the source's 393px phone width.
- Closing by outside pointer preserves the currently selected category.

---

### Task 1: Search category listbox

**Files:**
- Modify: `frontend/src/pages/GlobalSearch.tsx`
- Modify: `frontend/src/pages/GlobalSearch.module.css`
- Test: `frontend/tests/e2e/search-controls.spec.ts`
- Test: `frontend/tests/e2e/global-search-alignment.spec.ts`
- Modify: `docs/frontend/FIGMA_PARITY_MATRIX.csv`
- Modify: `docs/frontend/FIGMA_HANDOFF.md`
- Modify: `docs/operations/RELEASE_EVIDENCE.md`
- Modify: `PLAN.md`

**Interfaces:**
- Consumes: existing `visibleSearchTabs`, localized `tabLabel`, result counts, `selectCategory`, and the mobile filter button.
- Produces: a popup trigger and listbox whose options preserve existing category selection and TMDB navigation.

- [x] **Step 1: Write a failing Playwright test** for the in-page listbox, 393px geometry/colors, unchanged result position, option labels, and keyboard/pointer behavior in UK and EN.
- [x] **Step 2: Run the focused test** with `npm exec -- playwright test tests/e2e/search-controls.spec.ts -g "category picker" --reporter=line`; confirmed the old native popup had no listbox.
- [x] **Step 3: Implement the accessible popup** in `GlobalSearch.tsx` and `GlobalSearch.module.css`; preserve existing URL, counts, and TMDB behavior.
- [x] **Step 4: Run focused and supporting search suites** (`search-controls.spec.ts`, `global-search-alignment.spec.ts`, `global-search-responsive.spec.ts`, desktop/no-match/Journal specs) and `npm run verify:build`; 58/58 and build passed.
- [x] **Step 5: Record exact Figma component implementation/adaptation** in the parity matrix, handoff, release evidence, and active checkpoint in PLAN.md.
- [x] **Step 6: Run `git diff --check`**; no production deployment or Supabase write was made.
