# Mobile Settings Connections Overview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Match READY mobile account settings by adding functional X and Instagram profile-link cards to the existing phone settings overview.

**Architecture:** Reuse `ProfileSettingsView`, the existing social-link state/API, CSS module, and UK/EN translations. Render a mobile-only card editor on the profile tab; preserve the desktop profile tab and the dedicated Connections tab.

**Tech Stack:** React, TypeScript, CSS Modules, Playwright, existing REWIND API.

**Spec:** `docs/superpowers/specs/2026-11-29-mobile-settings-connections-overview.md`

## Global Constraints

- No new dependencies, endpoints, schema, OAuth configuration, or production data.
- Never claim OAuth sign-in or automatic avatar import.
- Preserve existing desktop settings and manual-link editing routes.
- Keep all unrelated uncommitted work intact.

## Review Focus

- UK/EN labels and screen-reader names must describe adding/editing a profile URL.
- Empty and saved links must show the right action without exposing other users' links.
- A failed save must retain the edited draft and the existing retry/error behavior.
- The phone toolbar's Profile Save must continue to save profile fields, while a card save writes only social links.
- The desktop Connections tab and collapsed Other links remain unchanged.

---

### Task 1: Mobile READY profile overview

**Files:**
- Create: `frontend/tests/e2e/profile-settings-ready-mobile-overview.spec.ts`
- Modify: `frontend/src/pages/profile/ProfileSettingsView.tsx`
- Modify: `frontend/src/components/ProfileSettingsShell.module.css`
- Modify: `frontend/src/i18n.ts`
- Test: `frontend/tests/e2e/profile-settings-ready-mobile-overview.spec.ts`

**Interfaces:**
- Reuse `connections.socialLinkValues`, `connections.saveSocialLinks`, `connections.socialLinksBusy`, and existing X/Instagram icons.
- The overview card form is independent of `settings-form-profile`; its submit action updates social links only.

- [x] Add an E2E case asserting the 393×1950 UK/EN section order, X+Instagram card visibility, and absence of manual URL inputs until a card opens.
- [x] Add an interaction assertion: open a card, enter a URL, save through the existing API fixture, reload, and verify the saved URL.
- [x] Run the focused test and confirm it fails because the profile overview lacks connection cards.
- [x] Add mobile-only X/Instagram cards with URL-backed saved state and an inline edit/save path. Keep the desktop profile route unchanged.
- [x] Use explicit “Add link”/“Edit link” copy and describe a profile URL only; do not imply social OAuth or avatar import.
- [x] Run the focused UK/EN test and the existing desktop settings spec.
- [x] Check 320/393/768/1024/1440px for overflow; capture the source-size screenshot and compare section anchors.
- [x] Run `npm run verify:build` and `git diff --check`; record exact evidence in `RELEASE_EVIDENCE.md`, `PROGRESS.md`, and the Figma matrix/handoff.
