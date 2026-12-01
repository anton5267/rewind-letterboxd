# Journal article credit line

## Design

Add an optional, plain-text `creditLine` to a Journal article. The Admin Journal editor owns this value; the active Supabase Edge API validates and persists it in `rewind.journal_articles.credit_line`; article responses expose it to the frontend. Empty input becomes `null`. Old clients that omit the new property during update preserve the stored value. The renderer places it between the excerpt and body, right aligned and styled from READY Figma article `844:1547` (22px bold, `#7e7e7e`). React renders it as text, never HTML. Existing articles without a credit line retain their current layout.

### Approaches considered

1. Hardcode the sample credit in the page — rejected because every article would display the same sample-specific text.
2. Put the credit in a normal body paragraph — rejected because the Figma design positions it outside the article sections and right-aligns it.
3. Add an optional persisted article field — selected because it is editable per article, works for both languages, and leaves older rows and clients compatible.

## Implementation plan

1. Add failing contract tests for optional/null/blank/oversized credit parsing and row-to-response mapping; add a failing E2E assertion for the source credit and its geometry/style.
2. Add a forward-only Supabase migration for `credit_line varchar(180)` and the Edge role's column privileges. Extend the Edge request/response/row types, parser, repository reads/writes, and isolated PostgreSQL integration verifier. Omitted update properties preserve current values; create defaults to null.
3. Add the field to the Admin Journal form, bilingual accessible label, load/edit/reset/save flow, and article response type. Render it after the excerpt with Figma typography and responsive layout.
4. Run targeted Deno parser/API tests, disposable PostgreSQL migration/API checks, the Journal Playwright flow, TypeScript/Vite build, and the repository CI gates. Record evidence and update Figma handoff/matrix/release notes.

## Acceptance

- An Admin can create, edit, clear, and save a credit line through the hosted Edge API.
- Public article JSON returns the saved value; unsanitized markup is displayed literally as text.
- A missing value leaves the old article geometry unchanged; the source fixture places the credit at the Figma anchor and pushes the first section toward its READY anchor.
- Migration replay and API tests pass against disposable PostgreSQL. No hosted database, production content, or deployment is changed during this candidate work.

## Completion record — 1 December 2026

- Implemented the optional Admin → Edge API → PostgreSQL → public article path, with trim/blank/length validation and omission-preserving updates.
- The targeted parser/mapper contract suite passed 9/9 under a local TypeScript test shim because Deno is not installed on this Windows host. The full disposable PostgreSQL 17 verifier replayed the migration and passed create, omitted-field preservation, explicit clear, RLS, and API checks.
- Frontend typecheck/build passed. The focused article Playwright passed 1/1; its first heading is at y=1364.3 versus approximately y=1365 in Figma. Lower article section spacing remains a separately documented parity issue.
- Production, hosted Supabase and existing user data were not changed.
