# Guest Home LCP Preload Implementation Plan

> **For agentic workers:** Implement natively in this session. Keep each step testable.

**Goal:** Reduce guest Home's mobile Largest Contentful Paint by starting the hero image request before the lazy Home route stylesheet loads.

**Architecture:** Extend the existing deferred `rewind-lists-hero-preload.js`, which already resolves assets relative to the deployment base path. Preload `home-hero-guest.webp` at high priority only on localized guest Home routes; skip when a Supabase auth session exists in localStorage. Keep the existing public-lists preload behavior unchanged.

**Tech Stack:** Vite static assets, browser JavaScript, Playwright E2E, Chrome DevTools Performance trace.

**Spec:** This design and its constraints.

## Global Constraints

- Do not preload the guest hero globally or on non-home routes.
- Do not preload the guest hero when a Supabase auth session is present.
- Preserve GitHub Pages' `/rewind-letterboxd/` base path and current public-lists preload behavior.
- Do not change production Auth, data, or Supabase configuration.

## Review Focus

- Guest `/uk/home` and `/en/home` request the hero with `fetchpriority=high` before route CSS.
- Signed-in localStorage state skips the guest preload.
- Non-home routes do not preload the guest image.
- A blocked localStorage read fails closed and skips the guest preload.
- Existing mobile public-lists preload still works at root and project base paths.

---

### Task 1: Add focused preload regression coverage

**Files:**
- Modify: `frontend/tests/e2e/home-hero-image-delivery.spec.ts`
- Modify: `frontend/tests/e2e/public-lists-mobile-layout-stability.spec.ts` only if a regression assertion is missing.

- [ ] Assert guest `/uk/home` exposes a high-priority preload for `home-hero-guest.webp`.
- [ ] Assert Supabase session storage and non-home routes do not expose that preload.
- [ ] Run the focused Playwright spec and confirm the new guest assertion fails before implementation.

### Task 2: Add route-aware, auth-aware preload

**Files:**
- Modify: `frontend/public/rewind-lists-hero-preload.js`

- [ ] Add the localized Home route check, safely detect the Supabase session-key pattern, and append the guest image preload with high fetch priority only for guests.
- [ ] Keep list-route preload and base-path behavior intact.
- [ ] Re-run the Home and public-lists preload Playwright specs.

### Task 3: Verify the shipped result

**Files:**
- Modify: `docs/operations/RELEASE_EVIDENCE.md`

- [ ] Run `npm run verify:build` and the focused E2E regressions.
- [ ] Serve the production build locally and record a mobile Chrome Performance trace under Fast 3G and 4x CPU; compare with the baseline LCP of 4.6 s.
- [ ] Record verified results and any remaining limitations; do not claim a production improvement until a new deployment is measured.
