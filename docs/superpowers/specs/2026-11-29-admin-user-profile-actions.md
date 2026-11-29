# Admin user profile: activity, notices, and deletion

## Goal
Complete the Admin User Profile fields and actions using the current Edge API and Supabase schema.

## Behavior
- The profile overview shows the newest `rewind.user_activities.created_at` value, labeled as **last recorded activity**, never as a sign-in/last-login timestamp. A missing row displays an explicit empty state.
- Admins may permanently delete a different REWIND account after a localized confirmation. The server checks admin access and protects self-deletion and the last active administrator.
- Deletion audits `USER_DELETED`, enqueues hosted Supabase Auth cleanup when a hosted identity exists, then deletes the REWIND profile so its dependent data follows existing cascades.
- Missing Supabase URL/secret configuration fails before any profile mutation. Hosted Auth cleanup remains retryable through the existing outbox worker.
- Complaint/block buttons open a bilingual UK/EN notice editor addressed to that user. Admin reviews and confirms before sending. Delivery is in-app only through the existing announcement-campaign and notification-inbox tables using distinct COMPLAINT/BLOCKING kinds: no email, push, or bulk audience.
- Targeted notices have an audit record and an idempotency key. Retries do not create duplicates. Inactive accounts receive no success response.
- Public TMDB search/discovery stays read-only. Choosing **Add to my Watchlist** imports the selected film into the shared catalog and the current user's Watchlist.

## Security boundaries
- No direct browser database writes; Edge routes require a confirmed session and admin access.
- The delete function is tightly scoped to `rewind_edge_app`; its database checks remain authoritative under races.
- No real account deletion, production migration, merge, or deployment is part of local implementation.
