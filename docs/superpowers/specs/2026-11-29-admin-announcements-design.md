# Admin Announcements Design

## Intent

Make the two existing Admin Activity campaign buttons useful by letting an active administrator compose a bilingual in-app announcement and deliver it to active REWIND accounts. The feature is in-app only; it must not send email or write content during development, preview, or release verification.

## Goals

- Support the existing “new features” and “updates” campaign actions.
- Require Ukrainian and English title/body copy, show the active recipient count, and require explicit confirmation before sending.
- Persist each recipient's delivery as a normal private notification and display the recipient's selected UI language in the existing inbox.
- Keep all writes inside the Edge API, an admin-only transaction, and the private `rewind` schema.
- Keep existing follow/review-like notifications, read state, and preferences unchanged.

## Non-goals

- Email, push, scheduled, recurring, or external delivery.
- User-provided audience filters or targeting.
- Editing, retracting, or scheduling an already sent announcement.
- Sending any real campaign as part of this implementation.

## Approaches considered

1. Add localized campaign fields directly to each notification row. This is simple but duplicates message content for every recipient and cannot represent one campaign as one entity.
2. Add a private announcement table and link per-recipient notification rows to it. This stores copy once, lets a campaign be audited as one object, and preserves the existing per-user inbox/read semantics. **Chosen.**
3. Reuse the existing `FOLLOW`/`REVIEW_LIKED` types and encode campaign copy in unrelated fields. Rejected because it breaks notification meaning, links, and filters.

## Design

- Add `rewind.announcement_campaigns` with campaign kind (`FEATURES` or `UPDATES`), UK/EN title and body, creator, and timestamp. Add nullable `campaign_id` to `rewind.notifications`; `notification_type='ANNOUNCEMENT'` identifies deliveries. Enforce consistency with a check constraint and a foreign key.
- Expose an admin-only audience-count read and an admin-only send endpoint. Validate both locales, trim strings, cap titles at 120 characters and bodies at 1,000 characters, and reject blank or malformed payloads. Send in one transaction to every active REWIND user; return the committed delivery count and write one moderator-audit event. A failure rolls back the campaign and all deliveries.
- RLS permits only an active admin to create/read campaign records and an authenticated recipient to read a campaign only through their own notification. Only the Edge role receives the necessary column/table grants.
- The Admin Activity buttons open a shared accessible composer with campaign kind, four localized fields, recipient count, validation, cancel, and a second explicit send action. On success, show a localized receipt. No action is sent until the administrator confirms.
- The user notification API joins campaign copy and returns both locales. The inbox selects the current UI language and renders an announcement title/body, while existing notification rendering and read actions stay unchanged.
- The Admin Notifications view labels campaign deliveries and permits existing read/delete/filter operations without exposing campaign write privileges to regular users.

## Constraints

- Keep GitHub Pages + Supabase Free as the deployment target.
- Do not write production campaign data or deploy the candidate in this task.
- Preserve user's untracked `in` file.
- Tests use isolated PostgreSQL and browser fixtures; no production recipient or content rows are created.

## Acceptance

- Invalid/blank/oversized copy is rejected in English and Ukrainian.
- Non-admin requests cannot read audience size or send.
- A successful admin send creates exactly one notification for every active account, with one shared campaign record and localized copy.
- Any transaction failure leaves no campaign or partial deliveries.
- The inbox renders announcements in UK and EN, marks them read, and leaves existing notification behavior unchanged.
- Admin Activity requires explicit confirmation and shows a localized delivery receipt.
- Focused Edge tests, frontend build/typecheck, relevant Playwright flows, isolated migration replay, and PR preview pass.
