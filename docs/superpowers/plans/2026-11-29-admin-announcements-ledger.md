# Admin Announcements Execution Ledger

Base commit: `fc43c9f05a98b33499281f6e99ba74b7d7b2fc40`.

User previously authorized autonomous project work and delegated configuration/product decisions. Keep the campaign feature local/preview only; no production deployment or real message send.

## Task 1 — Database model and access policy

- [x] Schema migration and least-privilege policies.
- [ ] Isolated replay and SQL assertions.
- Result: migration and SQL assertion file added; CI replay pending.

## Task 2 — Edge API and transactional repository

- [x] Strict validation, audience count, transaction, audit, idempotency.
- [ ] Route/repository tests and Deno checks.
- Result: focused Deno checks pass; route contract test added but not executed yet.

## Task 3 — Admin composer

- [x] Accessible bilingual composer and confirmation, validation, retry/receipt.
- [ ] Focused Playwright flow and frontend build/typecheck.
- Result: frontend production build passes; focused browser flow pending.

## Task 4 — User and Admin inbox support

- [x] Localized inbox card, read state, Admin notification type/filter.
- [ ] Regression Playwright coverage and frontend build/typecheck.
- Result: frontend production build passes; focused browser regression pending.

## Task 5 — Documentation and preview acceptance

- [x] Update requirements/handoff/plan and release evidence.
- [ ] Verify current-head CI, migration replay, and preview; no campaign send.
- Result: pending.
