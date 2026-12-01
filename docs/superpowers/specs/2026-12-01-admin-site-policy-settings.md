# Admin Site Policy Settings

## Intent

Finish the real behavior behind the remaining READY desktop Admin Settings fields so the screen can safely control publication, usage limits, time display, site typography, and scheduled catalog refresh. The implementation uses the existing Supabase Edge API, `rewind.site_settings`, audit log, RLS roles, and free-tier scheduled worker.

## Approaches considered

1. **Render the remaining Figma controls as presentation-only values.** This matches the picture quickly but misleads administrators and does not change the service.
2. **Hide all remaining source fields.** This avoids false controls but leaves a large, actionable gap in the READY screen.
3. **Implement each field as an audited setting with a bounded, documented effect.** This is the selected approach: every editable control has validation, persistence, runtime behavior, and a safe default; expensive or global behavior stays opt-in or uses the current behavior by default.

## Scope and settings

Settings are private to administrators except for the minimum display values explicitly listed below. Existing rows are preserved by `ON CONFLICT DO NOTHING`.

| Key | Default | Behavior |
| --- | --- | --- |
| `site_timezone` | `Europe/Kyiv` | Formats date-and-time values across the site. Date-only editorial/archive formatting remains UTC. |
| `site_font` | `sf-pro-display` | Selects the global font stack. `sf-pro-display` uses the existing SF/system fallback stack; `inter` uses the already bundled Inter font. No remote font fetch is added. |
| `publication_policy` | `automatic` | `automatic` keeps current immediate publication. `manual` holds new public reviews, comments, and public custom lists until an administrator publishes them. Private lists remain private and visible to their owner. Existing content is unchanged. |
| `monthly_review_limit` | `999` | Caps new reviews per account in each UTC calendar month. Updating or deleting an existing review does not consume another creation slot. |
| `monthly_list_limit` | `999` | Caps new custom lists per account in each UTC calendar month. System lists are excluded. Existing lists remain editable. |
| `content_character_limit` | `999` | Maximum Unicode code points for new/changed reviews, comments, and custom-list descriptions. Existing longer text remains readable; unchanged text can still be saved by other edits. |
| `catalog_refresh_frequency` | `daily` | Scheduled refresh of metadata for already linked catalog films runs daily, weekly on Monday UTC, or not automatically. Explicit user search/detail reads and administrator-triggered sync remain available. |
| `site_logo_url` | empty | An administrator can upload a JPEG/PNG logo (maximum 2 MiB, 4096 px per dimension) to the existing public profile-media bucket. The Edge API authenticates and authorizes the administrator; the browser never receives a storage secret. The single fixed object path is overwritten so uploads do not accumulate. Empty restores the bundled REWIND logo. |

The manual publication queue is represented explicitly in the schema rather than conflating pending items with content that moderators hid for policy violations. Public RLS and read queries exclude pending content. The author's own profile/list views continue to show their pending content with a localized pending state. Admin moderation views can filter and publish pending items; publishing clears the pending marker and applies the requested public visibility. Existing hide/unhide and delete moderation actions retain their current meaning.

The two monthly caps are enforced in the authenticated transaction after locking the owning `rewind.users` row. This serializes concurrent creates for the same account and prevents double-submit/race bypasses. Counts use `created_at` in UTC. The UI displays the configured limit when available and handles the server's 429 response with a localized message.

## Failure behavior and security

- Invalid setting keys/values are rejected by the admin API; all successful changes use the existing audit route.
- Logo uploads use the shared bounded image parser and server-side Storage credentials, validate the fixed object path, and are available only after `beginAdminTransaction` verifies the active administrator. The public config emits only the URL constructed by the server for that fixed public object; arbitrary external URLs are never accepted.
- Public site config exposes only validated `site_timezone` and `site_font`. It never exposes publication policy, quotas, character limits, or catalog refresh frequency.
- A malformed public display setting falls back to `Europe/Kyiv` and `sf-pro-display`; values are checked against enumerations before use.
- Database checks and RLS enforce the publication-pending state even if an application query forgets a filter.
- Missing limit rows use the documented defaults during rolling deployment. Query failures fail closed for new creates and return the normal retryable service error; they do not silently disable the configured cap.
- Scheduled refresh still uses the existing private cron secret. It reads the frequency setting before TMDB work. Manual admin sync is unaffected.
- No production setting, schema, user record, content, Supabase Auth configuration, or Figma document changes as part of implementation.

## UI and accessibility

- The desktop Settings panel follows READY frame `1404:4076` and its visible controls, with localized UK/EN labels, native form controls, contextual `Change time` and `Change font` action labels, keyboard focus, and clear success/error feedback. These actions keep the existing explicit-save semantics.
- On phone, preserve the current compact settings layout and keep lower-priority system controls in a disclosure so the existing primary fields and actions retain their source geometry.
- Every limit is shown with its unit and effect. Manual publication explains that new public submissions wait for an administrator.
- Do not add a control for a setting that lacks an end-to-end implementation.

## Verification

- Test parsers and API validation for every enum, numeric boundary, Unicode code-point count, and authorization case.
- Test owner-scoped concurrent monthly limit enforcement, review/comment/list manual publication, public RLS exclusion, owner visibility, and admin approval on disposable PostgreSQL.
- Test locale/time-zone formatting, font CSS selection, refresh policy (daily/weekly/manual), and manual-sync independence.
- Test desktop source geometry and 320/393/768/1024/1440 responsive layouts with deterministic fixtures.
- Run frontend typecheck/build, focused Playwright, full Deno unit suite, clean disposable migration replay and RLS verifiers, GitHub CI, and Cloudflare Preview before any production rollout.
