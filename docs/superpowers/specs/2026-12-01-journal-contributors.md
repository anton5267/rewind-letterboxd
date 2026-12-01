# Journal contributor bylines

## Gap
The Figma mixed journal lead card credits several contributors, while the article API and admin editor currently model only one author.

## Decision
Allow admins to assign up to three existing active REWIND accounts to an article, in display order. Do not create contributor accounts or sample article data. Keep the legacy `author_id` as a compatibility fallback. Public article responses may contain only selected profile id, username, display name, and avatar URL, and only for published articles. Admin reads can include draft assignments. The existing admin user-search endpoint remains the only account picker source; email must not be sent to public clients.

## UX
The article editor gets an accessible multi-select/search control with selected profile chips and a three-person limit. The mixed-feed lead card shows selected contributor avatars and names; existing single-author bylines remain intact when no explicit contributor assignment exists. Smaller cards keep a compact byline.

## Security and data
Use a normalized `rewind.journal_article_contributors` relation keyed by article and user, with unique ordered positions and cascading cleanup. RLS stays enabled. Only the server Edge role receives the minimum grants; routes continue to enforce admin transactions for writes. Validate active user ids server-side in the same transaction as article create/update.

## Acceptance
- Parser accepts omitted contributors for compatibility and rejects invalid, duplicate, inactive, or more than three ids.
- Create/update atomically replace contributor ordering and return the saved profiles.
- Public article/feed responses never expose draft contributors or private user fields.
- Admin can select, remove, and reorder up to three existing accounts with keyboard and screen-reader access.
- Figma lead card renders three profile portraits and readable names responsively; legacy bylines still render.
- Migration, Edge tests, frontend build, focused E2E, and disposable Postgres verifier pass. No production data is written.
