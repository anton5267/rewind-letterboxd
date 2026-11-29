# Admin List Detail Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. The owner has already asked Codex to work autonomously.

**Goal:** Match the desktop Admin List Detail hero to READY Figma `1344:6018` without shifting the accepted editor geometry or removing admin destinations.

**Architecture:** Add a route-scoped class to the existing Admin page and CSS Modules styles for the centered identity and one-row icon dock. Reduce only this route’s desktop editor top padding to preserve the existing title/card anchors; leave other Admin routes and mobile styles untouched.

**Tech Stack:** React, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-admin-list-detail-hero-design.md`

## Global Constraints

- Do not change routes, APIs, data, authorization, Figma source, or production.
- Keep all 12 existing Admin navigation links visible, keyboard reachable, and named.
- Apply the large source hero only at widths >=1200px; preserve the current responsive layout below that breakpoint.
- Preserve card bounds x=120/y=1218, 1200×1019 at 1440px.

## Review Focus

- A 12-link dock must fit one row: assert every link is visible at 1440px.
- Keyboard names must survive icon-only styling: assert accessible link names are unchanged.
- Navigation focus auto-reveal must remain correct: retain the existing reveal behavior and run the Admin route suite.
- The changed hero height must not move the editor: assert heading and card source anchors.
- Tablet/mobile must retain the current compact hero and no horizontal overflow: keep and rerun the existing 393px scenario.

---

### Task 1: Pin the missing desktop hero in the Figma regression

**Files:**
- Modify: `frontend/tests/e2e/admin-list-detail-figma.spec.ts`

**Interfaces:** Existing route `/en/admin?view=list-detail&listId=960023`, fixture identity, and “Edit List” heading.

- [x] Add assertions for the 272×277 avatar at x=584/y=292, the dock at x=354/y=772/746×96, all 12 visible and named links, the heading at y=1074, and the existing card bounds.
- [x] Run the targeted test against the local legacy-auth Vite server and confirm it fails on the current 80px left-aligned avatar before changing production code.

### Task 2: Implement the route-scoped desktop hero

**Files:**
- Modify: `frontend/src/pages/AdminDashboard.tsx`
- Modify: `frontend/src/pages/AdminDashboard.module.css`

- [x] Apply a `listDetailPage` root class only for `view=list-detail`.
- [x] At >=1200px, use the existing `admin-users-figma-hero.png`, center the current dynamic profile at y=292, and place a 746×96 dock at x=354/y=772.
- [x] Keep all 12 navigation links in one row with 48px icon targets and an active visible label; preserve their accessible names and current order with the source’s Activity/Moderation/Settings grouping first.
- [x] Set only this route’s desktop workspace top padding to 54px so the heading and card keep their source anchors.
- [x] Keep all styles inactive below 1200px.

### Task 3: Verify and record the accepted frame

**Files:**
- Modify: `docs/frontend/FIGMA_HANDOFF.md`
- Modify: `PLAN.md`
- Modify: `docs/operations/RELEASE_EVIDENCE.md`

- [x] Run the focused Playwright flow against a clean local Vite server with the test’s legacy-auth fixture (1/1).
- [x] The same flow checks the 393px mobile layout; `npm run verify:build` passed TypeScript and Vite production build.
- [x] Compare the fresh local capture with Figma `1344:6018`; the geometry aligns, while fixture profile/list data and poster art remain illustrative local content.
- [x] Commit the verified changes and push the open PR branch; leave production untouched.
