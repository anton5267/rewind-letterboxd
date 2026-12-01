# Plan: Admin user profile actions

1. Add a private migration that grants admin-only activity reads and an atomic admin-delete function. Use locks, protect self/last-admin cases, and preserve the hosted-identity deletion outbox.
2. Extend the Admin overview contract and query with the latest recorded `user_activities` timestamp.
3. Add DELETE `/api/admin/users/:id`, confirmation UI, bilingual outcomes, and a labeled recorded-activity field.
4. Add targeted complaint/block notice composition through the existing in-app announcement campaign, with recipient-only delivery, confirmation, audit entry, and idempotent retry.
5. Run frontend typecheck/production build, Deno typecheck with the function import map, and `git diff --check`. Do not apply the migration to production or delete live users.
6. Update release evidence and project progress; leave merge and deployment to the approved design/release gate.

## Acceptance
- Frontend typecheck/build passes.
- Deno checks pass with `supabase/functions/rewind-api/deno.json`.
- Every admin delete has a browser confirmation and server authorization; self-delete and last-active-admin deletion are refused.
- Admin deletion rechecks the caller's active-admin status after locking the administrator set; CI verifies the installed SQL function preserves this order after migration replay.
- Timestamp copy explicitly distinguishes recorded content activity from sign-in activity.
- Each notice targets one active user, uses UK/EN copy, is confirmed, auditable, and safe to retry.
- No production data/configuration changes.
