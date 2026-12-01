# Public Lists Mobile Stability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the mobile layout shift and late hero image discovery on the public Lists landing page without changing its visual design or data behavior.

**Architecture:** Reproduce the mobile load under delayed feed responses and identify the specific layout-shift sources. Batch initial feed state updates, omit the empty tag-loading block on the landing route, reserve logo dimensions, and preload the mobile hero only on the Lists discovery route. Cover the empty-feed case with a focused Playwright regression test.

**Tech Stack:** React, TypeScript, CSS Modules, Vite, Playwright.

**Spec:** Three cold production traces on `/uk/lists/discover/` at 390×844, Slow 4G, and 4x CPU measured CLS 0.31–0.51 and LCP 4.41–4.43 s. The hero image was requested by the route CSS around 3.8 s at low initial priority. A local delayed-empty-feed reproduction measured 0.69 cumulative layout shift before the fix.

## Global Constraints

- Preserve existing desktop/mobile Figma geometry and page copy.
- Do not alter production data, database, or authentication configuration.
- Do not run broad E2E suites that proxy to production; use an isolated local focused test.
- Do not deploy until the focused local regression check and production preview are verified.

## Review Focus

- Landing feed skeletons added after initial paint: verify the page does not jump when delayed feed requests begin.
- Empty and populated feeds: verify the loading state resolves to the same intended content and no meaningful content is hidden.
- Hero image discovery: verify mobile browsers can discover the correct responsive hero image early without forcing unnecessary site-wide downloads.
- Desktop and narrow viewport layout: verify existing geometry remains unchanged.

---

### Task 1: Reproduce and localize mobile layout shift

**Files:**
- Inspect: `frontend/src/pages/PublicLists.tsx`
- Inspect: `frontend/src/pages/PublicLists.module.css`
- Inspect: `frontend/tests/e2e/public-lists-landing-ready.spec.ts`

**Interfaces:**
- Consumes: existing landing feed requests and CSS hero background.
- Produces: confirmed root cause and a deterministic local regression condition.

- [x] Re-run the production route under 390×844, Slow 4G, and 4x CPU for three fresh loads; record CLS/LCP and shifted nodes.
- [x] Compare the trace with React state transitions for loading, empty, and populated feeds; distinguish skeleton insertion/removal from font/logo/image shifts. Sequentially settling empty feeds and the disappearing tag-loading block produced the reproducible local shift; trace also identified an unsized logo candidate.
- [x] Inspect image request priority/discovery and document whether the CSS hero is the LCP element. It is the LCP element; CSS discovery delayed the request and began at low priority.

### Task 2: Add focused regression coverage and minimal fix

**Files:**
- Modify: `frontend/src/pages/PublicLists.tsx` and/or `frontend/src/pages/PublicLists.module.css` only for confirmed root cause.
- Test: `frontend/tests/e2e/public-lists-mobile-layout-stability.spec.ts`

**Interfaces:**
- Consumes: confirmed root cause and condition from Task 1.
- Produces: a route-local fix and a Playwright assertion that fails before it and passes after it.

- [x] Write the mobile regression test with delayed mocked list/tag responses and collect layout shifts after initial paint.
- [x] Run only the focused test locally and confirm it fails for the identified behavior (0.69 cumulative shift before the fix).
- [x] Implement the minimal change addressing that cause: batch the initial landing feeds, skip the empty landing tag skeleton, specify logo dimensions, and use a route-specific high-priority mobile hero preload.
- [x] Run focused regression and existing empty/populated/desktop/mobile layout tests; run frontend typecheck/build.
- [x] Re-measure three fresh local production-preview loads at the same mobile settings: CLS 0.09 each; LCP 4.81–4.99 s on localhost. The hero request started around 1.8 s at high priority versus 3.8 s at low priority in production baseline; local image transfer was slower under throttling, so local LCP is not directly comparable.
