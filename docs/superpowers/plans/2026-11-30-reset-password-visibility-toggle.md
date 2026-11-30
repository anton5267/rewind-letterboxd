# Reset Password Visibility Toggles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users independently reveal either password field on the reset-password form.

**Architecture:** Mirror the existing Login/Register visibility button in `ResetPassword`, with separate boolean state for the new password and confirmation. Reuse the shared CSS classes and localized accessibility labels; keep password submission and validation unchanged.

**Tech Stack:** React, TypeScript, CSS Modules, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-reset-password-visibility-toggle-design.md`

## Global Constraints

- Both password fields remain concealed by default.
- Toggling one field must not change the other.
- Visibility controls are `type="button"`, localized, keyboard accessible, and expose `aria-pressed`.
- Do not change reset-password validation, network requests, or recovery session handling.

## Review Focus

- Independent controls: test each field's type and `aria-pressed` before and after toggling.
- Locale labels: test accessible names in Ukrainian and English.
- Form behavior: ensure visibility buttons do not submit the form.

---

### Task 1: Add visibility controls to Reset Password

**Files:**
- Modify: `frontend/tests/e2e/auth-recovery-figma.spec.ts`
- Modify: `frontend/tests/e2e/password-validation.spec.ts`
- Modify: `frontend/src/auth/ResetPassword.tsx`
- Modify: `frontend/src/auth/ResetPassword.module.css`

**Interfaces:**
- Reuse localized `showPassword` and `hidePassword` keys and the shared `.passwordField` / `.passwordVisibility` CSS classes from the existing auth forms.
- Add two independent component states: visibility of `#reset-password` and `#reset-password-confirm`.

- [x] **Step 1: Write the failing E2E test**
  - Add a test that opens the hosted-fixture reset form in UK and EN.
  - Assert both input types start as `password`, both toggle buttons start `aria-pressed="false"` with localized accessible names, and clicking the first toggle changes only the first input/button state.
  - Click the second toggle and assert both inputs are `text`; click each again and assert they return independently to `password`.
  - Assert neither button submits the form or changes the route.
- [x] **Step 2: Run the focused test and confirm the expected failure**
  - Run from `frontend`: `npm run test:e2e -- tests/e2e/auth-recovery-figma.spec.ts -g "password visibility"`
  - Expected: fail because reset password has no visibility buttons.
- [x] **Step 3: Implement the controls**
  - Add independent `useState(false)` values in `ResetPasswordForm`.
  - Wrap each input in the shared `passwordField`, toggle its `type`, and add a `type="button"` control matching Login/Register (localized `aria-label`, `aria-pressed`, and eye/slash SVG).
  - Compose the shared `passwordField` and `passwordVisibility` CSS classes in `ResetPassword.module.css`.
  - In `password-validation.spec.ts`, return HTTP 503 for intercepted reset-password writes so the test exercises a retryable server failure; HTTP 400 is intentionally classified as an expired recovery link.
- [x] **Step 4: Run the focused test and build**
  - Run the focused Playwright test again; expected: PASS in UK and EN.
  - Run the reset boundary scenarios in local-auth mode with `npm run test:e2e -- tests/e2e/password-validation.spec.ts -g "password reset validates"`; expected: PASS in UK and EN.
  - Run `npm run verify:build` from `frontend`; expected: typecheck and production build pass.
- [x] **Step 5: Check the diff**
  - Run `git diff --check`; expected: no whitespace errors.
