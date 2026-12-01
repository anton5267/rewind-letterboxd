# Profile Password Visibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let signed-in members reveal or conceal each password in Profile authentication settings.

**Architecture:** Add independent visibility state and buttons to the existing profile password form, using the reset-password form's translated labels and eye SVG. Mirror the small shared control style locally because composing a CSS Module from the nested imported profile stylesheet breaks Vite's CSS resolver. Keep all account API and password submission behavior unchanged.

**Tech Stack:** React, TypeScript, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-profile-password-visibility.md`

## Global Constraints

- Preserve current/new/confirm password validation and API submission behavior.
- Use localized `showPassword`/`hidePassword` labels and an independent `aria-pressed` state for each field.
- Visibility controls must not submit the form.
- No production account, password, or database changes.

## Review Focus

- Each toggle affects only its own password field.
- A visibility click never sends the password-change request.
- Both supported locales expose localized accessible names.

---

### Task 1: Password field visibility controls

**Files:**
- Modify: `frontend/src/pages/profile/ProfilePasswordForm.tsx`
- Modify: `frontend/src/pages/profile/controls.css`
- Test: `frontend/tests/e2e/profile-password-feedback.spec.ts`

**Interfaces:**
- Use existing `t("showPassword")` and `t("hidePassword")` translations.
- Match the `passwordVisibility` control styling in `frontend/src/auth/AuthShared.module.css` without cross-module `composes` from the nested imported stylesheet.

- [x] **Step 1: Add a failing UK/EN Playwright test** asserting three concealed inputs, accessible show labels, independent reveal/hide behavior, `aria-pressed` state, and zero form submissions after filling values and clicking the controls.
- [x] **Step 2: Run the focused test and confirm it fails because the visibility controls are absent.**
- [x] **Step 3: Add separate visibility state and `type="button"` controls to all three fields, matching the existing eye SVG and control style.**
- [x] **Step 4: Run the focused visibility tests and existing `profile-password-feedback.spec.ts`; confirm both locales pass.**
- [x] **Step 5: Run `npm run verify:build` and `git diff --check`.**
- [x] **Step 6: Commit and push the focused change to PR #78; verify GitHub CI and Cloudflare Pages preview deployment.**
