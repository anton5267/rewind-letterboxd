# Journal contributor implementation plan

1. Extend journal contracts and admin parser with an optional, bounded ordered list of unique positive user IDs. Add parser and DTO tests first.
2. Add the normalized contributor relation, indexes, RLS/grants, and a disposable-Postgres migration check. Preserve legacy author fallback.
3. Update Edge reads and admin writes in a single transaction; validate selected active users, replace assignments atomically, and map safe contributor DTOs.
4. Add a searchable, keyboard-accessible contributor picker to `AdminArticles`; load existing assignments during edit and submit them on save.
5. Render contributor portraits and names for the mixed lead story, with responsive CSS and a legacy byline fallback.
6. Add focused API, editor, and visual E2E coverage; run typecheck/build and focused tests, then update parity/release evidence. Do not merge or deploy until the complete release review is clear.
