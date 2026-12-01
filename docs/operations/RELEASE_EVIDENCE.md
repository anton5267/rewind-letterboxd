# REWIND — release evidence

Reviewed 1 December 2026. This page summarizes recorded production state and acceptance boundaries. Detailed results retain their dates in the [archive](../archive/README.md).

## Journal Christmas article exact source-art local regression — 1 December 2026

- Reopened Figma READY article `844:1547` at 1440×3120 and exported its exact three-panel hero and the three visible Home Alone/Elf/Daddy's Home 2 aside stills into `frontend/tests/e2e/fixtures/journal-article-christmas-figma/`, with Figma node mapping in the fixture README.
- Updated the isolated article response to use the source's article title, byline, date, excerpt, headings, paragraphs, list and six images. The first regression run correctly failed because the prior fixture supplied no hero images. The focused `journal-design-flow.spec.ts` pass is **10/10**; the article asserts the three hero images, three aside images, their exact order and successful desktop image decoding; phone checks confirm the same image nodes remain and the page has no horizontal overflow. No production article or assets were created.
- Source-to-runtime geometry confirms title, byline, 1126×642 hero and excerpt anchors. Remaining Figma gap: the source's separate “Directed by Bohdan Sulyma” line has no current article API field; below-lead text wrapping differs, and local footer starts at y=2907 versus source y=2855. This accepts the six source images and fixture rendering, not full article-frame parity. All API requests used local Playwright fixtures; no Supabase, hosted data, Figma write, or production deploy was used.

## Contact desktop lead alignment — 1 December 2026

- Reproduced the small visual gap on READY Figma frame `1122:2497` at 1440px: the title ends at y=345, the source lead begins at y=357, while the local lead began at y=352.95 because the shared desktop title margin was 8px.
- Added a Contact-only desktop margin of 12px and an exact lead-anchor assertion. The `READY Contact, Help and HQ Accounts match their Figma desktop geometry` Playwright check failed at 352.95 before the change, then passed **1/1** after it. It also confirms the intro, email, three section headings, closing copy, footer and full page height remain aligned.
- The run used local Vite at `127.0.0.1:3035`; API proxy and Supabase URL were loopback and Auth was disabled. The routes in this scenario are static service content. No production service, hosted Supabase, Figma write, or deploy was used.
- The targeted test passed **1/1**, then the full service-page responsive/geometry file excluding the separate admin shell case passed **13/13**. `npm run verify:build` passed after the CSS and assertion changes: TypeScript check and Vite production build, 441 modules.
- GitHub Actions run [46684201943](https://github.com/anton5267/rewind-letterboxd/actions/runs/46684201943) passed both `verify` and clean Supabase migration replay. The current [Cloudflare branch preview](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/en/contact/) rendered the new CSS at 1440×900: title y=280, lead y=356.95, intro y=713, footer y=1467.85, full document height 1733px. The relevant stylesheet loaded as `ServicePage-ChvVsOL3.css`.
- This closes the measured desktop Contact lead offset only; it is not overall Figma acceptance or release approval.

## Guest Home READY local regression — 1 December 2026

- Re-ran `frontend/tests/e2e/home-guest-hero-figma.spec.ts` against a fresh Vite server bound to `127.0.0.1:3019`; the focused test passed **1/1** in 38.5 seconds.
- The run covered the desktop READY composition and Ukrainian/English hero wrapping at 320/393/768/1024/1280/1440px, including source poster/card fixtures and heading-order checks.
- The test intercepted `/api/*` and fixture artwork requests. The Vite proxy target and Supabase Auth mode were explicitly set to loopback/local-disabled. No hosted service or production data was contacted; the Vite process was stopped after verification.
- This confirms local fixture rendering only; it does not prove production feed contents, artwork, or record availability for READY `472:492`.

## Own profile collections phone navigation correction — 1 December 2026

- Reproduced a real mobile UI defect on `/en/profile?view=collection&collection=watchlist`: the visible tabs were `Profile`, an empty `FilmsWatched` slot, `Likes`, and `Lists`. The Watchlist tab was hidden by a stale CSS rule, while the mobile Watched label was also suppressed. This contradicted the READY phone source navigation (`Profile / Watchlist / Likes / Lists`).
- Kept the route-specific source labels: the mobile overview is `Profile / Watched / Likes / Lists`; explicit collection and list states are `Profile / Watchlist / Likes / Lists`. The phone-only CSS now shows the correct second tab for each route. Regression assertions first reproduced an empty tab, then passed after the CSS correction.
- `own-profile-lists-figma.spec.ts` passed **1/1**: 393px mobile list cards and 1440×3338 desktop card/footer geometry. `own-profile-collections-figma.spec.ts` and `own-profile-overview-desktop-figma.spec.ts` passed **5/5** combined: Likes/Watchlist mobile and desktop, desktop 24-poster Films, plus overview desktop/mobile/UK. The mobile collection anchors remain 393px wide, first poster y=647; desktop first poster y=1387.4 and footer starts y=2991 (Likes) / y=3217 (Watchlist). `npm run verify:build` passed after the CSS changes.
- All API, artwork and Auth requests used local Playwright fixtures; the API proxy target was loopback. Hosted Supabase and production data were not used. No deployment was made; the correction remains in the local candidate.

## Create List READY mobile local regression — 1 December 2026

- Re-ran `frontend/tests/e2e/list-create-draft.spec.ts` against a fresh local Vite server bound to `127.0.0.1:3017`. The test file passed **8/8**.
- The run covered list creation without premature persistence, validation, monthly allowance copy, READY empty and populated mobile/desktop layouts, film selection, responsive widths from 320px to 1440px, and preserving the draft after a failed Save.
- Playwright intercepted the application API. The Vite proxy and Supabase URL were explicitly set to loopback; no hosted Supabase or production service was contacted. Both local Vite processes used in the session were stopped after verification.
- This closes the stale “test not rerun” note for Figma READY `1480:9542`; it does not prove live account persistence or production content parity.

## Own List desktop ranked/unranked READY regression — 1 December 2026

- Re-ran `frontend/tests/e2e/own-list-edit-desktop-ready-figma.spec.ts` against a fresh local Vite server with fixture Auth/API responses. Ranked and unranked variants passed **2/2**.
- Both variants matched the 1440×3988 source page, footer y=3723, form field anchors, 8 poster rows and list-editor actions. Ranked rows also expose the source number markers; unranked rows omit them.
- The first run exposed a mismatched fixture project ref in the temporary local harness; no Auth/API request reached a service. The test now seeds a session directly because its purpose is layout verification, not interactive login. With the project's matching Supabase ref, Auth, API and fixture-image requests were intercepted locally; the Vite proxy target was loopback. No hosted account, database, or production state was read or changed.
- This updates the source-review note for READY frames `341:4372` and `361:592`; it does not establish live list persistence or hosted record parity.

## Own profile Overview READY regression — 1 December 2026

- Re-ran `frontend/tests/e2e/own-profile-overview-desktop-figma.spec.ts` against local Vite with fixture Auth/API/artwork responses. Desktop, mobile and UK localization scenarios passed **3/3**.
- Desktop runtime measured 1440×4459 with the 1020px hero, profile navigation y=1105, Favorite Films y=1374, Recent Activity y=1959.7, reviews y=2579.5/2930.5, Following y=3431.5, list card y=3695.5 and footer y=4194.5. The mobile case verifies the compact profile flow and scroll-fixed bottom nav.
- All requests used by the scenarios were intercepted in the browser. The temporary Vite process was stopped after the run. No hosted account, database, or production state was read or changed.
- This refreshes local runtime evidence for READY owner overview `238:865`; sample artwork/identity remain test fixtures and do not claim that production has the same populated profile data.

## Own profile review editor READY regression — 1 December 2026

- Re-ran `frontend/tests/e2e/own-profile-review-detail-figma.spec.ts` on local Vite with fixture Auth/API/poster responses. The combined phone/desktop scenario passed **1/1**.
- The run verified the owned review route, loaded poster, card/action anchors, Delete and Save controls, retained draft/error state, and the narrow phone layout. The desktop source frame is READY `445:547` (1440×2335); its Save/Delete row omits Cancel as designed while Escape still cancels.
- All application/Auth/artwork requests were intercepted locally. No hosted account, database, or production state was read or changed.

## Admin Reported Comments READY regression — 1 December 2026

- Re-ran `frontend/tests/e2e/admin-reported-comments.spec.ts` on local Vite with fixture Auth/API/avatar responses. The queue flow passed **1/1**.
- The run verified the three Figma source cards, loaded avatar, text/title/reason/date content, card positions, pagination, detail navigation and the 393px overflow/localized date checks.
- All requests were fixture-intercepted. No live report was read or moderated, and hosted Supabase/production were unchanged.

## Public profile collections READY regression — 1 December 2026

- Re-ran `frontend/tests/e2e/public-profile-collections-figma.spec.ts` on local Vite with deterministic API/image fixtures. Both tests passed **2/2**.
- The first test verifies 24 loaded posters for public Films, Likes and Watchlist in mobile/desktop variants, source order and responsive geometry; the second verifies the two liked-list cards on the mobile profile.
- All `/api/*` responses and fixture artwork were local. No hosted account, database, or production state was read or changed.

## Admin Color Scheme local end-to-end — 1 December 2026

- Implemented the five READY frame `1404:4076` colors as the `theme_colors` setting in the existing `rewind.site_settings` table. Migration `20261201013631_admin_theme_colors.sql` was created through pinned Supabase CLI 3.0.0 and replayed only against the disposable PostgreSQL 17 verifier.
- The authenticated Admin route validates the exact five-key HEX object, canonicalizes values to uppercase, and rejects malformed/unknown/low-contrast palettes. The Admin page provides five UK/EN color inputs, contrast feedback, reset and save controls; the additional controls start collapsed on mobile and preserve the existing five primary settings fields.
- Public site config exposes only the validated palette. Invalid persisted values fall back atomically to the full Figma defaults. `SiteConfigProvider` applies the palette to the five existing root CSS variables; the UI test confirms save refreshes the active site theme.
- TDD evidence: before implementation, the admin route returned 400 for a valid palette, and the public CSS test remained on the default teal instead of the supplied custom color. After implementation: Deno theme-color + handler tests **89/89**; focused Admin save/color and public config Playwright **2/2**; adjacent mobile loading/error-state tests **3/3**; site config consumers (locale redirect, maintenance, Journal, site name, and TMDB preview/import) **15/15**; `deno check index.ts`, `npm run verify:build`, full `scripts/verify-supabase-review-rls.ps1` replay on disposable PostgreSQL 17, and `git diff --check` all passed.
- The full disposable verifier also confirms the seeded default appears in the Admin-only settings list, a valid custom palette saves and reaches public config, an invalid palette is rejected, public `rewind_edge_test` row visibility is limited to five allowlisted settings, and no backup-frequency or admin metadata leaks through public config. Test containers were removed automatically.
- Reviewed the captured 1440×2378 desktop Settings page at the top and the full settings card. The five color controls appear together in one labeled disclosure with the expected teal, stone, amber, black, and white defaults; Reset and Save sit directly below the swatches, with no overlap or clipping. Capture: `artifacts/visual-audit-20261125/admin-settings-mobile/admin-settings-en-desktop-color-scheme-1440.png`. This is a local fixture-backed visual review, not production acceptance.
- This remains a local release candidate. Hosted Supabase, production Pages, GitHub Actions, user data, and Figma were not changed. The other READY controls for publication policy, limits, cache interval, time zone, logo, and font remain outside this color setting's contract. The full route-by-route design and release gates are still open.

## Admin backup frequency mobile UI regression — 1 December 2026

- The mobile Admin Settings E2E previously used the old API-only session fixture; against the current Supabase Auth build it redirected before the settings route rendered. Replaced that setup with the shared hosted-Auth session fixture and kept all API calls local/intercepted.
- The adjacent loading/error-state suite had the same legacy Auth setup. Both test files now install the shared hosted-Auth fixture and intercept every `/api/*` request, including background reads, so no hosted API traffic is needed.
- The UK/EN check verifies the four source fields plus the fifth local `backup_frequency` candidate, preserves the source geometry assertions, then saves `backup_frequency=weekly` and checks the value returned by the Admin API fixture. The save scenario passed **1/1** across both locales; loading, load-error and save-error scenarios passed **3/3** across UK/EN. Combined: **4/4** focused Admin Settings mobile tests.
- This verifies local UI/API wiring only. The migration and candidate are not merged or applied to hosted Supabase; no production setting was changed.

## Mobile owner-profile navigation after scroll — 1 December 2026

- Extended `own-profile-overview-desktop-figma.spec.ts` to shrink the mobile viewport from the full Figma frame to 393×852, scroll the page, and assert that the 92px bottom navigation remains fixed to the viewport edge.
- The focused Playwright check passed **1/1** against a fresh local Vite server. This verifies the app's expected phone behavior; Figma's full-page frame itself does not establish whether the navigation is viewport-fixed.
- No production, Supabase, account, or Figma state changed.

## Password visibility local regression — 1 December 2026

- Rechecked the visible eye control after increasing its contrast. Focused UK/EN Playwright scenarios for reset-password independence, profile password independence, and mobile login state passed **5/5** on the full local app.
- The tests verify each eye button remains a separate 44×44 control and toggles only its associated password field; the CSS adds a dark circular surface, border, white icon, and visible keyboard focus.
- `npm run verify:build` passed TypeScript and the production Vite build (436 modules); `git diff --check` passed.
- The local Spring proxy on port 8081 was unavailable for `/api/site/config`; the app used its documented default config fallback. Auth/API changes in the scenarios were intercepted with local fixtures. No production, Supabase, or user-account state changed.

## Password visibility affordance contrast — 30 November 2026

- The owner confirmed the recovery email arrives and reported that the eye control was not noticeable while entering a password. The reset, login, and registration forms already had independent show/hide buttons, but the shared button was transparent with muted icon color.
- Updated the shared auth control with a dark circular surface, visible border, full-white icon, foreground stacking, and cyan keyboard-focus outline. This makes the existing control easier to find and keeps its behavior and 44px target unchanged across all three forms.
- `git diff --check` passed. No tests were run for this visual-only CSS adjustment. It remains a local PR-candidate change; production and Supabase were not modified.

## Popular Lists live preview data check — 30 November 2026

- Read-only preview review of `/en/lists/discover/?feed=popular` returned HTTP 200 from both `/api/lists/public/popular?page=0&size=4` and `/api/tags/popular?size=30`.
- After loading, the route correctly displayed “No public lists yet.” The response is a real empty-state result, not a route/API failure. With no hosted public lists available for Figma sample comparison, no content was seeded or imported.
- No Auth, Supabase, production data, or deployment changes were made.

## TMDB discovery-to-Watchlist local flow — 30 November 2026

- The first Playwright attempt was pointed at a pre-existing public-catalog-only app on port 3000, which intentionally has no TMDB preview route. I left that process untouched and started this worktree's full application on a separate port.
- The isolated tests verify anonymous localized TMDB detail/retry behavior, do not import without user action, then explicitly import/add to Watchlist and navigate to the REWIND film page. Discovery is loaded automatically, filter/page parameters are shareable through page 1,250, and the authenticated selection flow is covered with local API/Auth fixtures.
- Result: `tmdb-movie-preview.spec.ts`, `films-tmdb-disclosure.spec.ts`, and `films-tmdb-continuous-pagination.spec.ts` passed **9/9** against the full local app. All mutations in these tests are intercepted by Playwright fixtures; no production account or database was used. The local Spring proxy on port 8081 was unavailable for `/api/site/config`, so the app exercised its documented safe public-config fallback during these tests.
- No production, Supabase, or deployment changes were made.

## Hosted-target E2E write isolation audit — 30 November 2026

- The local Vite environment currently enables hosted Supabase Auth and proxies `/api` to the hosted `rewind-api` Edge Function. Several historical `*-live-flow` Playwright tests register accounts and create reviews, lists, messages, follows, or subscriptions while assuming a disposable local Spring backend. Running those tests against this environment could attempt writes to hosted production; the full legacy suite was not run.
- `movie-action-sheet-mobile-flow.spec.ts` and `newsletter-subscription-flow.spec.ts` now use deterministic hosted-auth and API fixtures. Their app requests are intercepted locally; they do not create hosted accounts or records. The newsletter test verifies enable, persisted reload state, and disable in UK/EN (**2/2 passed**); the ActionSheet flow plus related Admin scenarios pass **4/4**.
- The other live-flow files still require review or a verified disposable backend target before they can run safely. Supabase and GitHub MCP transports were unavailable in this session, so PR state could not be queried through those connectors. I checked Supabase Authentication → Users read-only in the owner's already-authenticated dashboard: the exact synthetic address from the failed signup was absent from all five Auth users. This verifies the attempt created no account. No Edge content mutation, schema change, or deployment occurred in this audit.

## Movie ActionSheet hosted-auth E2E isolation — 30 November 2026

- The existing mobile ActionSheet flow test attempted to create a disposable account through hosted Supabase and waited for the obsolete Spring endpoint `/api/auth/register`. The app returned its localized signup error before the test reached movie actions. This exposed both stale test assumptions and an avoidable external Auth request.
- Reworked the E2E to seed the existing hosted-auth fixture and intercept the app API, including list creation and movie addition. It now exercises review focus, share/cancel/copy behavior, Escape/focus restoration, list expansion/addition, and UK/EN responsive layout at 320–1440px without creating an account or writing hosted data. Focused Playwright passed **1/1**; rerun with Admin Dashboard and Admin Users row-state coverage passed **4/4**.
- The Supabase MCP transport was unavailable on two attempts, so I checked Auth users read-only in the owner's open dashboard. The exact synthetic address from the failed attempt was absent from the five listed Auth users. The rewritten test is fully fixture-isolated. No production API/list mutation was reached by the failed run; no deployment or schema change occurred.

## Focused READY route E2E recheck — 30 November 2026

- Re-ran seven local Playwright spec files against the local Vite app at `127.0.0.1:3000`: own-profile Overview, signed-in Home, mobile movie action sheet, Dune movie detail, Admin Dashboard, Admin Users, and Admin Films. Result: **11/11 passed** in 58.5 seconds.
- These checks use deterministic browser/API fixtures and cover representative desktop/mobile geometry and route interactions. They do not verify live Supabase user data, real Auth/email, exact source artwork across all frames, or production deployment.
- No source, Supabase, account, Figma, or deployment state changed in this run. The previously recorded full route-by-route Figma acceptance and live hosted account gates remain open.

## WCAG 2.2 mobile footer target-size repair — 30 November 2026

- An axe 4.14 `target-size` audit on the current Cloudflare preview at 393×852 reproduced a serious WCAG 2.2 failure on `/en/help`: the compact footer’s Contacts link measured 70.6×14.3px, with only 22.2px safe spacing from Credits.
- Updated the shared compact mobile service footer to give navigation links a 24px minimum target and let the footer height follow its content. This applies to Help, Contact, Rules, Terms, Privacy, Film Data, and related service routes.
- Local Playwright on Vite passed the target-size rule across all 18 public routes (**1/1 test**), the other public accessibility checks (**5/5**, excluding Cloudflare-only headers), the service-page/Figma suite (**14/14**), and `npm run verify:build`. The Admin case needed its hosted Supabase Auth fixture refreshed; it now passes under the current Auth mode.
- Cloudflare preview and production were not changed. The accessibility repair is local until the broader design/release gates are complete. No Supabase settings, data, or user accounts changed.

## Cloudflare branch-preview public accessibility audit — 30 November 2026

- Ran `E2E_BASE_URL=https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev npm exec -- playwright test tests/e2e/accessibility.spec.ts --reporter=line` against the current Cloudflare branch preview. Result: **5/5 passed in 1 minute**.
- The suite covers 18 UK/EN public routes: named visible controls and no horizontal overflow at 320/768/1280px; landmark and image-alt checks; WCAG 2 A/AA axe checks; keyboard reachability on Home, Films, and Help; plus baseline response security headers.
- This verifies public preview routes only. It does not cover logged-in flows, real email delivery, private-data isolation, or production release. The run was read-only and did not alter Supabase, accounts, or deployment.

## Cloudflare branch-preview guest Home mobile smoke — 30 November 2026

- Read-only Playwright smoke on `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/uk/home/` at a 394×852 mobile viewport loaded the localized guest Home. The hero/register CTA, popular-film strip, watched-film explanation, popular/recent sections and mobile navigation rendered; TMDB poster images in the initial content loaded successfully.
- All nine observed public API requests returned HTTP 200: site config, watched-film aggregate, movie search (popular/newest), popular/recent reviews, popular lists, popular reviewers, popular tags, recent watched activity, and Journal articles. Browser console reported zero errors; document width did not exceed the viewport.
- This is preview-only public/guest evidence. It does not verify signup/email delivery, authenticated writes, private-data isolation, or production release. No database, Auth setting, account, or deployment was changed.

## Admin Retry E2E fixture alignment — 30 November 2026

- The retry-focus E2E file was written for legacy cookie auth, while this checkout enables hosted Supabase Auth. Without seeding a hosted session, the app correctly redirected the test to Home; its retry controls never rendered. Updated all four cases to install the hosted-auth route fixture and seed the admin session. Updated the key-metrics region and heading selectors to the current Ukrainian label.
- `E2E_BASE_URL=http://127.0.0.1:3011 npm exec -- playwright test tests/e2e/admin-catalog-retry-focus.spec.ts --reporter=line` passed **4/4** against a fresh Vite process. `npm run verify:build` passed TypeScript and production build (434 modules).
- A broader local run was interrupted at 17/912: Vite does not apply Cloudflare Pages `_headers`, the account-deletion scenario requires the local backend on port 8081, and the run was stopped before the rest of the suite. This is not a full E2E pass. The Supabase Auth dashboard already contained the four approved `codex-motion-system` preview callbacks; no Auth settings, production data, or deployment changed.

## Supabase advisor audit — 30 November 2026

- Read-only Security, Performance, and Health advisor checks ran against production project `cuirmicbzspomijgkkwo` at 07:26 UTC. Health returned no findings. Security returned one warning: leaked-password protection is disabled, plus three informational RLS-without-policy findings on `rewind.password_reset_tokens`, `rewind.refresh_sessions`, and `rewind.review_archive`. These tables are in the private `rewind` schema; `supabase/config.toml` exposes only `public` and `graphql_public`, so no public policies were added. Performance returned 23 unused-index information findings; no indexes were removed because current usage may be low and these indexes may serve rare/production queries.
- Supabase documents HaveIBeenPwned leaked-password protection as Pro Plan and above ([password security](https://supabase.com/docs/guides/auth/password-security)). REWIND is intentionally kept on Supabase Free, so this dashboard warning cannot be cleared under the selected plan. Treat this as a recorded Free-plan security limitation, not as a passed security check.
- No Auth setting, schema, data, or production deployment changed during this audit.

## Production public-runtime smoke — 30 November 2026

- Read-only `HEAD https://rewind-site-preview.pages.dev/` returned **200** with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and CSP `frame-ancestors 'none'`.
- Read-only `GET /api/genres` through the production `rewind-api` Edge Function returned **200** with **17** genres using the project's publishable key. No user authorization or database writes were used.
- This confirms the public site and one public API path are reachable now; it does not prove private account flows or route-wide availability. No production setting or deployment changed.

## READY mobile Search Films source/runtime recheck — 30 November 2026

- Reopened Figma node `1480:8594` and confirmed six visible Dune posters, in a four-plus-two grid, below the matching-results heading; the source also shows the “Show results for” selector and fixed bottom navigation. This confirms the earlier blank source capture was a rendering/loading artifact.
- Local `npm exec -- playwright test tests/e2e/global-search-responsive.spec.ts --grep "mobile Search film results" --reporter=line` passed **1/1** at 393×852. The refreshed capture at `artifacts/visual-audit-20261126/search-results-mobile/rewind-search-films-dune-en-mobile-393x852.png` has the same poster sequence and grid geometry; all six images loaded and there is no horizontal overflow. Local input retains the typed query while the Figma example leaves its query field visually empty; the grid and results match.
- The response is deterministic test data for visual acceptance; runtime search remains API-driven. No product data, Supabase, Figma content, or production deployment changed.

## READY desktop expanded Search source/runtime recheck — 30 November 2026

- Re-read Figma node `1480:7083` (1440×4188) and compared it with the refreshed local capture. The six source posters, four review cards, three reviewer portraits, seven tag chips, two five-poster list previews, three Journal covers, section order/anchors, and footer match the READY composition. All source images are loaded from local E2E fixtures, not runtime or production assets.
- The focused `READY expanded search desktop follows the Figma Dune result composition` Playwright case passed **1/1**. It checks section counts, loaded artwork, Figma anchors, total height, and that expansion moves keyboard focus to the first revealed section. It blurs focus only after that assertion so the source-comparison capture does not show the intentional focus ring. Capture: `artifacts/visual-audit-20261124/search-expanded-desktop/rewind-search-expanded-dune-en-desktop-1440x4188.png`.
- Live identities, counts, and search results remain API-driven and can differ from the source examples. This is deterministic visual-fixture acceptance, not hosted user-data parity. No product data, Supabase, Figma content, or production deployment changed.

## PR #78 Featured Lists TMDB fallback and current CI — 30 November 2026

- PR #78 head `faa7b476ed880fd09c53027fe314548ce313cc8f` adds a guest-visible TMDB discovery section when the featured public-list API succeeds with no records. A local Ukrainian mobile browser inspection returned live TMDB candidates with poster, title, release year/rating where available, TMDB attribution, external TMDB links, and a REWIND search action. Import remains a separate, signed-in user action; the fallback does not write to the database.
- GitHub Actions run [46365960530](https://github.com/anton5267/rewind-letterboxd/actions/runs/46365960530) completed successfully: `verify` and `supabase-migration-replay` both passed. The Cloudflare branch preview served the fallback and returned live TMDB candidates. The branch preview and stable host both returned HTTP 200; their responses included CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`. This confirms the feature is deployed to the preview, but the rendered page does not expose the exact deployed Git SHA.
- Read-only Supabase Auth dashboard inspection found the four previously approved `codex-motion-system.rewind-site-preview.pages.dev` login/recovery callback URLs already in the allowlist. No Auth setting was changed. No production schema/data or deployment was changed. PR #78 remains open; full route-by-route Figma acceptance and real hosted email/private two-account flows remain open.

## PR #78 latest head and Figma inventory reconciliation — 30 November 2026

- PR #78 head `addba6d915a26651f7f86a925800bf7b036ca714` passed GitHub Actions run [46361293668](https://github.com/anton5267/rewind-letterboxd/actions/runs/46361293668): MySQL backend tests, Edge/API and isolated PostgreSQL flows, curated TMDB crosswalk, frontend build/typecheck, HTTPS proxy validation, and clean migration replay. Cloudflare Pages deployed the commit successfully to [the preview](https://17874ab6.rewind-site-preview.pages.dev/); the branch preview remains [available here](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).
- A fresh read-only Figma Page 1 metadata export confirms 574 unique direct children. The 574-row parity matrix contains exactly 574 unique IDs; frame `5623:6152` is now top-level after reparenting. Historical 27 Nov notes are labeled as snapshot evidence. Journal Community and Podcast fixtures now map the exact source covers and poster stacks; fixture image checks cover 40 images across both feeds.
- The four approved UK/EN login and recovery callbacks for `codex-motion-system.rewind-site-preview.pages.dev` were already in Supabase Auth's allowlist, so no Auth change was necessary. The owner now confirms the recovery email, link, and password change work; independent browser instrumentation is not recorded. Hosted signup/confirmation was not verified, and the live private two-account session is skipped at the owner's request. No production schema/data, Auth setting, or production deployment changed. PR #78 remains open pending route-by-route Figma acceptance and release checks.

## READY Following frame root-opacity anomaly — 30 November 2026

- Re-read live READY Figma frame `445:455` (1440×3863) through design context, metadata, screenshot, and comments. The exported source sets `opacity-20` on the entire root; visible content is a populated profile with 16 users, metrics, pagination, and footer, and the frame has no comments explaining a disabled or dimmed state.
- A fresh live editor check on 1 December again showed the selected frame at 20%, with visible content and no overlay. The Figma assistant's read-only audit found no verified explanation for the opacity: the corresponding desktop Followers frame, alternate desktop Following frame, mobile Following/Followers frames, and six nearby desktop profile frames are all at 100%; the selected frame has no comment explaining the change and no root-level prototype interaction. Its subtree has only six header-hover interactions, no overlay background, and no opacity-variable binding. The assistant could not determine accident versus unfinished design; the wider page-level incoming-connection inspection was incomplete.
- Keep the working application at normal opacity while the source anomaly remains unresolved; do not copy the unexplained dimming. This is a provisional implementation choice based on the corresponding frames, not confirmed Figma-owner intent. Following row cadence has fixture-backed coverage, but full visual acceptance for READY `445:455` remains open until the source intent is clarified. No Figma or application design changes were made by the audit.
- **1 December decision:** a fresh design-context read again returns root markup `bg-white opacity-20`; a new comment query on `445:455` is empty. The whole-frame treatment also dims white text against the dark member-list surface to low contrast, while the other equivalent READY profile frames remain undimmed. Preserve the normal-opacity app treatment as an intentional readability adaptation and treat the source root opacity as a Figma anomaly, not a release blocker. The selected Figma layer itself is unchanged, so pixel parity for that unexplained property is explicitly not claimed. Existing Following/Followers row-content and geometry evidence remains applicable; no runtime, Figma, hosted data, or production change was made.
- This resolves the isolated opacity ambiguity for implementation review. Full route-by-route Figma acceptance remains open; no Figma, app, hosted data, Auth setting, or deployment was changed.

## Auth callback fixture isolation — 30 November 2026

- The combined hosted-Auth UI fixture run exposed two test-harness issues. `supabase-email-action.spec.ts` used a broad `/api/` matcher that intercepted Vite `/src/api/` modules; narrowed it to app API and Edge API paths. The password-recovery case inherited a deliberate `401` user-profile mock, triggering the application's correct refresh/logout behavior; the case now returns a confirmed fixture profile.
- Focused UK/EN profile email-change, Supabase Auth redirect, and email-action Playwright suites pass **21/21** against the local worktree server. `npm run verify:build` passes (TypeScript plus 432-module production build). Auth and API calls were intercepted; no email, production account, Supabase row, or deployment was changed by these checks.

## Watchlist privacy and clear — production recheck — 30 November 2026

- Read-only Supabase migration history confirms hosted migration `20261127174738_watchlist_visibility_and_clear` is applied. The active `rewind-api` Edge Function is version 77.
- Read-only inspection of hosted `rewind.lists` and `rewind.list_items` RLS policies confirms consolidated select policies allow public profile access to a Watchlist only when `is_public` is true, and owner-scoped delete/update policies remain in place. No user rows were queried.
- This supersedes the older handoff note that said the Watchlist migration was source-only. No setting, schema, user data, or production deployment changed during this verification.

## Own Watchlist mobile navigation — Figma parity fix — 30 November 2026

- Compared the live READY Watchlist phone frame `1015:3356` with the local 393px render. The mobile CSS hid the active Watchlist tab, leaving no visible navigation state for that screen.
- Changed the phone tab row to hide the Watched/Films tab and keep the Watchlist tab visible, matching the source's Profile / Watchlist / Likes / Lists navigation. Added an E2E assertion that the active collection link is visible. Fixed the desktop Films test's missing hosted-Auth fixture, which had sent the check to the guest login screen.
- `own-profile-collections-figma.spec.ts` passes **2/2** against the current worktree Vite server on port 4175; the refreshed screenshot shows Watchlist selected at 393×1564. No Supabase, hosted users, production data, or deployment changed.

## Production TMDB refresh and discovery state — 30 November 2026

- Read-only Supabase checks confirm the daily `rewind-tmdb-refresh-daily` job is active (`0 3 * * *`) and its latest five runs succeeded, including 30 Nov 2026. The worker recorded 50 successful TMDB refreshes in the prior seven days, with no failed or pending attempts; its latest success was 30 Nov at 03:00:53 UTC.
- The hosted catalog currently has 51 published films, 50 linked to TMDB. This is metadata refresh for the existing REWIND catalog; it does not bulk-import TMDB's entire catalogue. Separate TMDB discovery pages are fetched on demand, and a signed-in user explicitly chooses a title to add to their Watchlist.
- Read-only live UI acceptance on the stable Cloudflare Pages site: searching `Oppenheimer` in the default REWIND results showed the expected empty state; selecting “Search all TMDB films” returned eight English results including the 2023 film. The Ukrainian route returned eight localized TMDB results, and a guest saw the localized Login action. The Edge API search returned HTTP 200 (page 1 of 4). No result was imported, and no Auth or catalogue state changed.
- The read-only counts show zero public custom lists and zero featured curation rows, so Featured Lists correctly has empty categories until real lists are published and curated. No example lists or films were inserted, and no hosted database rows, Auth settings, or production deployment were changed.

## Local TMDB, admin composer, and Dune detail recheck — 30 November 2026

- `films-tmdb-disclosure.spec.ts` and `films-tmdb-continuous-pagination.spec.ts` passed **6/6** against the current worktree. Coverage includes automatically loaded TMDB discovery, guest Login with no import control, clear/Back returning to discovery, close behavior across REWIND pagination, shareable REWIND result pages through its 1,250-page ceiling, and an explicit authenticated Add-to-Watchlist action. REWIND pages contain eight titles; its Edge adapter composes those from TMDB's 20-title provider pages, capped at provider page 500.
- `admin-announcement-composer.spec.ts` passed **4/4** against the current worktree, including cancellation with no send, visually disabled Cancel while sending, and same-idempotency-key retry after a delivery failure.
- `movie-details-dune-layout.spec.ts` passed **2/2**, checking UK/EN phone-responsive composition and signed-in desktop film actions with exact local artwork fixtures.
- All tests used local API/Auth/image fixtures on the worktree's Vite server at port 4175. A first admin run hit port 3000, which is served by a different worktree; no product defect was inferred from that environment mismatch. No hosted account, production API write, Supabase state, or deployment was touched.
- These checks do not close the full route-by-route Figma audit or live signup/recovery email and two-account persistence/isolation gates.

## All Films exact source artwork and local fixture verification — 30 November 2026

- Rechecked the READY full-catalogue frame `1480:4797`. All 36 local 174×260 poster fixtures match direct Figma node exports byte-for-byte; source node IDs, titles, filenames and SHA-1 hashes are recorded in the fixture README.
- The existing desktop catalog Figma E2E passes **1/1**, asserting all 36 titles and loaded poster fixtures, source geometry, hover/focus animation behavior and reduced-motion handling. Fixed its hard-coded `127.0.0.1:5173` fixture origin: the page CSP blocked requests when the local test server used another port. Fixtures now use the configured app origin; production CSP is unchanged.
- GitHub Actions run [46348209302](https://github.com/anton5267/rewind-letterboxd/actions/runs/46348209302) passed both `verify` and isolated migration replay; Cloudflare Pages deployed the PR preview successfully at [the branch URL](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).
- These images validate visual fixtures only. The public catalogue continues to render API-driven REWIND/TMDB media; no catalogue data, Supabase state, or production deploy changed.

## PR #78 latest docs-head CI and TMDB navigation regression coverage — 30 November 2026

- PR #78 remains open and mergeable. Documentation commit `19a1ddc9ebc309351e2ed49c5a53ef62baf00510` passed GitHub Actions run [46337345829](https://github.com/anton5267/rewind-letterboxd/actions/runs/46337345829); the latest product-code commit remains `06b8ad9` with its passing CI run recorded below.
- Local `frontend/tests/e2e/films-tmdb-disclosure.spec.ts` passed **5/5** in 14.7 seconds. It exercises automatic TMDB discovery, guest login vs. import controls, discovery deep links, title search and clearing, browser Back/Forward, explicit close across REWIND pagination, mobile sizing, and authenticated single-film Watchlist import.
- Supabase Auth URL Configuration was checked read-only. The four exact `codex-motion-system.rewind-site-preview.pages.dev` login/reset callback URLs were already present among 24 allowlist entries. Site URL remained `https://rewind-site-preview.pages.dev/`; no Auth setting was saved or changed.
- The remaining full Figma route-by-route acceptance and live hosted signup/recovery email plus private two-account flows remain open. Production schema/data and deployment were not changed.

## PR #78 branch-preview route smoke and E2E environment boundary — 30 November 2026

- Using the existing Cloudflare Access browser session, read-only smoke-checked `/home`, `/films`, `/lists/discover`, `/community`, and `/journal` in both UK and EN on the PR preview. All ten routes reached their localized main heading without an application error. Films Discovery returned six live REWIND films; reviews, articles, and crew-list sections showed their real empty states rather than sample records. No form or data mutation was performed.
- A full local frontend E2E run is not safe in this checkout's current runtime configuration: the local Vite app uses hosted Supabase Auth, while legacy mutation specs expect the retired `/api/auth/register` backend. The first attempted account-deletion scenario received the generic signup error before it reached its legacy endpoint assertion. A read-only exact-address check found no matching `auth.users` row. The suite was stopped; it did not complete and must not be reported as passing. The separate local Vite response-header test also fails by design because Vite dev does not emit Cloudflare's production headers.
- Run those account/data mutation E2Es only against a disposable test backend and controlled test identities. Keep the Cloudflare Access gate enabled; authenticated browser smoke is not anonymous-preview acceptance.

## PR #78 current-code preview accessibility acceptance — 30 November 2026

- On the Cloudflare branch preview `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/`, ran `frontend/tests/e2e/accessibility.spec.ts` against application commit `f981b02` (the later `0977bab` changes only the verifier/docs): **5/5 passed**.
- The suite checked 18 public UK/EN routes at 320, 768, and 1280px for named controls and horizontal overflow; all five configured security headers; keyboard reachability; one main/header/footer/h1, heading order, image alternatives, valid links; and axe WCAG 2 A/AA.
- Browser checks were public/read-only. This does not verify real hosted signup, email confirmation/recovery delivery, or private two-account flows. No production changes or user-data writes occurred.

## PR #78 isolated Edge flow and green CI — 30 November 2026

- GitHub Actions run [46325324515](https://github.com/anton5267/rewind-letterboxd/actions/runs/46325324515) for PR #78 head `0977bab367845309911af6476bfbb950d5cdcc58` completed successfully: both `verify` and `supabase-migration-replay` passed. The clean replay applied all 73 candidate migrations on disposable PostgreSQL 17; all six schema/security SQL checks passed.
- The preceding CI attempt exposed a stale assertion in `scripts/verify-supabase-review-rls.ps1`: it expected one publicly visible `site_settings` row even though the supported public configuration consists of four rows. Updated the verifier to expect four. The full local isolated Edge/PostgreSQL flow then passed, including user deletion/outbox cleanup, admin settings, notifications and announcement flows. The follow-up GitHub CI run also passed.
- Read-only preview verification loaded the catalog and TMDB discovery cards and confirmed the Action genre selector accepts keyboard input. Preview: `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/en/films/`.
- This commit only changes the integration verifier and documentation. It did not deploy frontend code, apply migrations to hosted Supabase, change Auth settings, or write production data. Four exact preview login/reset callback URLs were already present in Auth's 24-entry allowlist.
- Open release gates remain full route-by-route Figma parity and real hosted signup/confirmation/recovery plus private two-account scenarios. The local integration flow and guest preview do not prove those hosted paths.

## PR #78 profile settings copy and CI — 30 November 2026

- READY Figma frame `251:430` uses the section title “Profile settings” and primary action “Save changes”. Scoped those desktop profile-form labels to `profileSettings` and the new UK/EN `saveChanges` key. Other uses of `profileIdentity` and generic `save` are unchanged.
- `npm run verify:build` passed TypeScript and Vite production build; `git diff --check` passed. GitHub Actions push run [46327400670](https://github.com/anton5267/rewind-letterboxd/actions/runs/46327400670) and PR run [46327407005](https://github.com/anton5267/rewind-letterboxd/actions/runs/46327407005) both passed on commit `32c496e2dcae6c5678477551f51fd0ce86590182`.
- The approved preview login and reset callbacks already exist in the 24-entry Supabase Auth allowlist. No Supabase Auth, database, or production user data changed for this copy correction.
- This closes only the scoped desktop copy difference. Full profile typography/visual parity, the remaining route-by-route Figma audit, and real hosted Auth email and two-account acceptance remain open.

## Journal Community/Podcast source and live-feed recheck — 30 November 2026

- Re-rendered live READY frames `604:1172` (Community, 1440×3562) and `604:1275` (Podcast, 1440×3565) via Figma. All five article cards now show their cover images and poster stacks; the question marks in the 27 Nov capture were from a partial image render. The source layout itself is clear.
- Read-only production GETs to `/api/journal/articles?language={uk,en}&category={COMMUNITY,PODCAST}&size=1&page=0` returned `totalElements: 0` for all four language/category combinations. No current production article/image records exist for comparing media or populated-feed geometry; the live app should retain its API-backed empty state.
- At this checkpoint the local fixtures still used a generic cover. The gap was closed by the source-cover fixture follow-up recorded below (five distinct covers per feed and the source poster stacks). The production feed remains empty; Figma editorial examples were not copied into production content, and no database, Auth, deployment, or user data was changed.

## Admin User Profile actions and disposable PostgreSQL replay — 29 November 2026

- A fresh local run of `admin-user-profile-figma.spec.ts` first rendered the guest page because the worktree uses hosted Supabase Auth and this older fixture supplied only the legacy `/api/users/me` mock. Added the existing hosted-auth fixture and a seeded test session; the profile geometry test and a new notice/delete interaction test then passed **2/2** against local Vite. The interaction fixture verifies the localized recipient-only complaint notice payload, explicit send confirmation, success receipt/focus return, and a separately confirmed DELETE for the selected user. No live account was touched.
- `npm run verify:build` passed TypeScript and Vite production build. Deno `check index.ts` passed, and the full Edge suite passed **209/209**, including new route coverage for confirmed Auth, admin authorization propagation, malformed notices, allowed methods, and response shapes.
- Replayed all **68** migrations from a clean disposable Supabase PostgreSQL 17 stack using the same CLI version pinned in CI. The first replay correctly exposed a duplicate permissive SELECT policy on `rewind.user_activities`; the admin migration now extends the consolidated Edge policy instead of creating a second one. A clean replay then passed the repository RLS/init-plan, policy-consolidation, announcement-schema, and new admin-action schema verifiers.
- Added a disposable SQL behavior check to CI for self-delete refusal, non-admin refusal, successful target deletion, audit logging, and queued Supabase Auth cleanup. The check cleans up its fixtures before returning; it passed against the local replay. The CI workflow now runs both admin-action schema and behavior checks after migration replay.
- This acceptance is local and disposable only. Admin migrations remain unapplied to production; no production user, database, Auth configuration, email, or deployment was changed. Hosted signed-in admin actions and real email delivery remain open release gates.

## Popular Reviews desktop and mobile fixture acceptance — 29 November 2026

- Re-ran `frontend/tests/e2e/popular-reviews-figma.spec.ts` against the current local Vite worktree: **2/2 passed**. The tests use isolated API/artwork fixtures, not production accounts or data.
- At desktop 1440px, the reviewer rail begins at `(120, 280)` and is `1200×180`; the Popular Reviews section begins at `(120, 634)`, its four-column review cards are `1200×315`, the first poster is `175×262`, pagination begins at y=2200, and the footer at y=2396. The full page is 2661px tall, matching live READY Figma `1480:4880` geometry.
- At mobile 393px, the 14-avatar rail is `361×88` at y=120 with 40px avatars; review cards are `361×168` at y=327 and y=903; pagination is y=1106 and fixed bottom navigation y=1173. UK/EN copy, sort switching, poster/avatar loading, no horizontal overflow at 320px, keyboard focus and the More destination were covered.
- This accepts local fixture-backed layout and interaction only. Review identities/counts/content remain API-driven, and hidden mobile READY node `1480:9087` is not treated as an active visual source. No production writes, imports, email sends, deployments, or Supabase changes occurred.

## PR #78 Cloudflare preview public accessibility recheck — 29 November 2026

- Re-ran `frontend/tests/e2e/accessibility.spec.ts` against `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/`, the current PR #78 branch preview at head `fee1222cbbedce292d4b6407b0a79f2470a0ae05`: **5/5 passed**.
- Verified named controls and mobile layout, all five configured response security headers, keyboard-reachable controls, complete landmarks and image alternatives, and axe WCAG 2 A/AA across public routes.
- The public browser scenarios are guest/read-only checks; they do not establish hosted sign-up, confirmation/recovery email delivery, or private two-account persistence/isolation. PR #78 remains open and unmerged. No production deployment or Supabase/database changes were made during this run.

## Writer filmography — read-only production acceptance — 29 November 2026

- Public GET `https://cuirmicbzspomijgkkwo.supabase.co/functions/v1/rewind-api/api/writers/1293082?sort=newest&language=en` returned HTTP 200 with `type=WRITER`, person ID `1293082`, and two writing-film entries. No Edge deployment, database setting, or production record changed.
- The UK and EN detail URLs for `/people/writer/1293082/` on both `anton5267.github.io/rewind-letterboxd` and `rewind-site-preview.pages.dev` returned HTTP 200 with the page title `Kim Byung-woo | REWIND`. A read-only browser run on the UK GitHub Pages page rendered two writing films and two directed films with zero JavaScript errors; the EN pages on both hosts rendered the person name and Writing credits heading with zero errors.
- This checks one real public writer and the existing API/UI path. It does not verify all credit-role variants, filters/sorts, authenticated interactions, or full Figma parity. No user data or email was touched.
## Production Supabase schema and Edge deployment — 29 November 2026

- Applied the additive `admin_announcement_campaigns` schema migration; hosted history records version `20261129075859`. Before applying, read-only counts showed only existing `FOLLOW` notification rows, so the new ANNOUNCEMENT constraint did not invalidate existing data. The migration adds the campaign table and nullable notification FK; no user rows were written.
- Read-only verification confirmed `rewind.announcement_campaigns` exists with RLS enabled, exactly two policies, `rewind_edge_app` SELECT/INSERT access, no `anon` SELECT access, and the expected notifications FK. Security advisors still report three internal tables with RLS but no policies (INFO) and leaked-password protection disabled (WARN, Free tier); health advisors are empty.
- Deployed the CI-verified local `rewind-api` candidate to production as v75 (`verify_jwt=false`, preserving the existing public handler behavior). Live `GET /functions/v1/rewind-api/api/genres` returned HTTP 200, JSON, and 17 genres. This is read-only route smoke evidence; no Auth email, private account flow, or announcement delivery was triggered.
- Local migration filename synchronized to hosted version `20261129075859` so future CLI migration replay does not apply the already-hosted DDL under a second version. The frontend release is verified separately below in `Production Pages rollout after PR #48`; hosted Auth email and private-user flows remain pending.

## Production Pages rollout after PR #48 — 29 November 2026

- PR #48 merged to `master` as `53d6d57536222a39429836b04423317e5ccdaace`. On the merge commit, GitHub Actions `verify`, frontend `build`, isolated `supabase-migration-replay`, the GitHub Pages `deploy`, and the Cloudflare Pages/Workers build checks completed successfully. Supabase Preview was skipped because no Free-tier database branch exists.
- Public Cloudflare Pages `https://rewind-site-preview.pages.dev/uk/` and `/en/` returned HTTP 200 with the expected localized titles. Confirmed headers: `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Public GitHub Pages `https://anton5267.github.io/rewind-letterboxd/uk/` returned HTTP 200. GitHub Pages still does not provide the five project-level response headers; Cloudflare Pages is the preferred public URL and GitHub Pages is the fallback.
- Production `rewind-api` v75 read-only smoke: `/api/genres` returned HTTP 200 with 17 genres; `/api/tmdb/movies/discover?language=uk&page=1` returned HTTP 200 with 8 TMDB films. CORS preflight returned 204 with the exact `Access-Control-Allow-Origin` for Cloudflare Pages, GitHub Pages, and the current PR preview.
- Supabase Auth URL Configuration read-back confirmed the canonical Site URL remains `https://anton5267.github.io/rewind-letterboxd/`; all four UK/EN login and reset-password callback URLs exist for both GitHub Pages and stable Cloudflare Pages. No Auth email was sent and no private user data was written, so actual hosted email delivery and signed-in two-account flows are still unverified.
- Remaining acceptance: continue route-by-route Figma parity for ambiguous source frames, and run confirmation/recovery and private account flows with controlled test accounts. The site is publicly reachable, but those flows are not represented as verified by this rollout.

## PR #50 TMDB toggle desktop layout — 29 November 2026

- PR #50 merged to `master` as `b29da1df90ad0436c4795e214497c00194f1f545`. At 1175px, the “Close TMDB catalog” button overlapped the film search field because it was absolutely positioned at the bottom of the hero. The toggle now follows the search form in normal flow from 768px through 1399px; mobile and wide-desktop layouts keep their existing positioning.
- Added a Playwright geometry assertion that failed before the CSS/markup fix and passed after it. The complete TMDB disclosure E2E file passed **4/4**; `npm run verify:build` passed typecheck and production Vite build; GitHub Actions CI run [46244495837](https://github.com/anton5267/rewind-letterboxd/actions/runs/46244495837) and GitHub Pages build/deploy run [46244766228](https://github.com/anton5267/rewind-letterboxd/actions/runs/46244766228) both succeeded.
- Read-only browser checks confirmed the updated layout on GitHub Pages and stable Cloudflare Pages at `/uk/films/?sort=rating_desc`; catalog and TMDB discovery rendered. Supabase URL Configuration already contained all four UK/EN login/reset callbacks for `codex-motion-system.rewind-site-preview.pages.dev`, so no Auth configuration or database/data writes were made.
- This is a scoped layout fix, not full release acceptance. Hosted email confirmation/recovery, private two-account flows, and route-by-route Figma parity remain open as documented above.

## PR #48 current head and Ukrainian catalog acceptance — 29 November 2026

- The code/UI candidate `089dc6d587c44d37fdaf0f7183ee71f690ef1d8d` passed GitHub Actions run [46238848710](https://github.com/anton5267/rewind-letterboxd/actions/runs/46238848710). The current PR head `9aabde89cc0b06183a6fb942365e114ab6afca9f` is documentation-only and passed both CI jobs in run [46239319374](https://github.com/anton5267/rewind-letterboxd/actions/runs/46239319374): MySQL backend tests, frontend build/typecheck, Edge API verification, and clean isolated Supabase migration replay. Supabase Preview is skipped because no isolated database branch is configured on the Free plan.
- Read-only UI acceptance on the Cloudflare branch preview selected the Ukrainian Action genre and applied it. The local catalogue changed from 51 to 28 results, while the live TMDB panel loaded Ukrainian results. No imports, account changes, or writes occurred. The accessibility tree marked native `<option>` entries disabled even though the `<select>` remained enabled and keyboard selection worked; this was an accessibility-tree reporting artifact, not a site defect.
- A direct read-only `GET /api/genres` returned 17 mapped genres. An `OPTIONS` preflight from `https://codex-motion-system.rewind-site-preview.pages.dev` returned **204** and the exact matching `Access-Control-Allow-Origin`.
- Supabase's exact redirect allowlist already contained all four current-preview login and recovery callbacks; no callback was added and the canonical Site URL remains GitHub Pages. PR #48 remains draft. Real hosted email delivery, signed-in two-account persistence/isolation, full route-by-route Figma acceptance, and production deployment remain open release gates.

## PR #48 current candidate recheck — 29 November 2026

- At the time of the preview recheck, PR #48 was at `4bb9fea` (documentation-only after code commit `ee2458a`). `verify`, isolated Supabase migration replay, and Cloudflare Pages succeeded on that revision; preview: `https://codex-motion-system.rewind-site-preview.pages.dev/`. Supabase Preview is skipped because no isolated Supabase database is attached.
- The later documentation-only revision `c427e3b` also passed GitHub `verify`, both isolated migration-replay checks, and Cloudflare Pages deployment; application code is unchanged from `ee2458a`.
- On that deployed branch preview, a read-only guest session selected the TMDB History genre (`tmdbGenreId=36`) and received historical film results including Oppenheimer and Schindler's List; Next loaded a distinct second page (`tmdbPage=2`). Guest cards showed a Log in action. No film was imported and no user data changed; authenticated Watchlist persistence remains unverified.
- Focused browser regressions previously passed **8/8** for TMDB search/discovery and Featured-list states; public accessibility passed **5/5** for UK/EN routes, headers, keyboard access, landmarks/image alternatives, and WCAG 2 A/AA.
- The first preview run exposed one test-harness matcher that only recognized root `/api/...` requests. It was updated to also recognize the Supabase Edge-prefixed API path; the focused preview suite then passed 8/8. The production app behavior did not require a change.
- The four approved UK/EN login and recovery callbacks for the current branch preview were already present in Supabase's exact redirect allowlist. The prior approval caused no new production setting change; `Site URL` remains GitHub Pages.
- Supabase Preview was skipped. Supabase's current [pricing](https://supabase.com/pricing) lists Branching as not included on Free; [branch usage docs](https://supabase.com/docs/guides/platform/manage-your-usage/branching) say preview compute is billed by usage. No branch was created and no paid plan was enabled, preserving the owner's free-only constraint.
- Outstanding release gates: real hosted confirmation/recovery email and callback round trips, signed-in persistence/isolation with two controlled accounts, full route-by-route Figma acceptance, and final production host/API acceptance. No account or email was created, no real email was sent, and production Pages, Edge, Auth, schema, and user data remain unchanged.

## Hosting and Supabase account read-only review — 29 November 2026

- The connected Cloudflare account contains Pages project `rewind-site-preview`, linked to `anton5267/rewind-letterboxd`. Build command is `node frontend/scripts/build-cloudflare-pages.mjs`, output is `frontend/dist`, and automatic production deployments track `master`. The project can serve the site's public UI at `https://rewind-site-preview.pages.dev/`; it has no custom domain. Project settings expose a rename control, but renaming changes the Pages hostname and needs coordinated Auth/CORS verification, so it was not changed.
- The stable Pages host and current PR branch preview previously returned HTTP 200 with all five configured security headers; public accessibility passed 5/5 on the branch preview. The project currently calls itself a preview and production still tracks `master`; this is hosting readiness evidence, not authorization to switch the live canonical URL or release the draft PR.
- Supabase project `REWIND` (`cuirmicbzspomijgkkwo`) is `ACTIVE_HEALTHY` on the Free plan, PostgreSQL 17.11.0.011, in `eu-central-1`. Read-only project state shows `rewind-api` ACTIVE v74; the latest production migration is `20261129002220_journal_article_poster_images`.
- Production migration history has 66 versions. The additive `admin_announcement_campaigns` migration was applied as hosted version `20261129075859`; the local migration filename is synchronized to that exact version to prevent replay under a second timestamp. Verification confirmed the new table exists with RLS enabled, two policies, no `anon` SELECT, and the expected FK from notifications. Health advisors returned no findings. Security advisors still report three private RLS-enabled tables without policies and leaked-password protection disabled on the Free plan.
- Supabase advisors returned no health findings. Security findings: leaked-password protection is disabled (WARN); three `rewind` tables have RLS but no policies (`password_reset_tokens`, `refresh_sessions`, `review_archive`, INFO). Direct read-only privilege checks confirmed `anon`, `authenticated`, `service_role`, and `rewind_edge_app` have neither schema `USAGE` nor table access; only `postgres` has owner-level access. Keep RLS enabled and do not add grants/policies without a concrete application access path. Performance advisor reported 21 unused indexes; this is informational and not enough evidence to remove indexes from the live database.
- [Supabase password-security docs](https://supabase.com/docs/guides/auth/password-security) confirm leaked-password protection is Pro+ only; the [current plan comparison](https://supabase.com/pricing) shows it is not included on Free. The REWIND signup, reset, and change-password UI enforces at least 8 characters and a 72-byte UTF-8 maximum. Do not upgrade the plan or weaken existing rules as part of this task.
- Since this read-only account review, the additive admin-announcement migration was applied and its table, grants, RLS, and policies were verified. No user data, Auth callback, CORS, or function deployment was changed during the review. Real production Auth email and two-account acceptance remain release gates.

## PR #48 latest CI and release status — 29 November 2026

- Current PR head `38b464c52de1e15ecb15eae44e0ecc39436fff1c`; GitHub Actions run [46218884131](https://github.com/anton5267/rewind-letterboxd/actions/runs/46218884131) completed successfully. Both `verify` and `supabase-migration-replay` passed, including MySQL backend tests, Edge/PostgreSQL integration, TMDB crosswalk, frontend build/typecheck, HTTPS proxy validation, and clean isolated replay of the candidate migration.
- The admin announcement composer suite passed locally **4/4** against Vite with Auth/API fixtures. It covers UK/EN content, exact character boundaries, cancellation, retry idempotency, duplicate-submit locking, and localized inbox rendering. Edge handler limit assertions passed in the CI run above.
- PR #48 remains open and draft. No candidate migration, Edge function, or frontend was deployed to production. Current release gates remain route-by-route Figma acceptance, real hosted email confirmation/recovery and private two-account flows, plus final production-host/Auth/CORS acceptance.

## Auth registration desktop and mobile acceptance — 29 November 2026

- Reopened Figma desktop Create Account frame `605:2176` in the current Copy file; it renders the expected English registration form and maps to `/register`. This READY frame is the current desktop source and supersedes the earlier transient capture that looked like password recovery.
- Updated the old desktop state checks to match the current layout rather than superseded coordinates, and to intercept both legacy and hosted Supabase signup transports. Geometry checks wait for styles/fonts and use reduced motion so the 480ms card entrance animation cannot shift measurements mid-capture.
- Focused local Playwright passed **11/11 desktop** scenarios (`register-desktop-figma-parity.spec.ts` plus `register-desktop-figma-states.spec.ts`) and **6/6 mobile** scenarios (`register-mobile-figma-states.spec.ts`), covering UK/EN geometry, password byte-limit, request failure, and email-confirmation-required success. These use local UI fixtures; they do not send hosted Auth emails or verify production callbacks.

## READY desktop registration source parity — 30 November 2026

- Captured Figma READY frame `605:2176` directly via the Figma connector and compared its 1440×1752 Create Account composition with the local `/en/register` rendering. The card and fields, heading, submit control, header artwork, and footer align with the source; no product-code layout change was needed.
- Renamed the old “design proposal” geometry test to `register-desktop-figma-parity.spec.ts`, since the frame is designer-authored READY source rather than a proposed screen. Both desktop registration suites passed **11/11** with reduced motion and UK/EN error/success fixtures.
- This closes local desktop layout parity for the READY registration frame. Hosted email delivery and Auth callback completion remain separate release gates; no Supabase, account, or production setting was changed.

## Public stats pooled-role regression and green integration — 30 November 2026

- Extended `scripts/verify-supabase-review-rls.ps1` to call `GET /api/genres` and immediately follow it with `GET /api/stats/watched-films`, asserting HTTP 200 and the seeded aggregate count. This reproduces the production single-connection role transition on the real Edge handler and PostgreSQL 17 grants/RLS.
- Test-first result: with the earlier query lacking a role scope, the disposable integration failed exactly at this assertion (`genres=200/18; stats=500`, “Unable to load public statistics”). With transaction-local `rewind_edge_app`, the stats response returned 200/count 1. The full harness then passed all existing isolated API, ownership, and RLS flows.
- This regression test runs in the existing GitHub `Verify Supabase Edge flows against isolated PostgreSQL` CI step. It only creates and discards its own randomized Docker network/containers and PostgreSQL data directory; no hosted schema, production data, Auth settings, or deployment changed.

## Current Cloudflare branch-preview accessibility recheck — 29 November 2026

- Read-only HEAD requests to `/`, `/uk/films/`, `/en/films/`, `/uk/login/`, and `/en/login/` on `codex-motion-system.rewind-site-preview.pages.dev` returned **200**. Each response included all five configured security headers: `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, strict-origin referrer policy, and disabled camera/microphone/geolocation.
- Set PowerShell `$env:E2E_BASE_URL=https://codex-motion-system.rewind-site-preview.pages.dev` and ran `npm exec playwright test tests/e2e/accessibility.spec.ts -- --reporter=line` from `frontend/`: **5/5 passed** in 58.1s, covering public route controls/responsiveness, headers, keyboard reachability, landmarks/image alternatives, and WCAG 2 A/AA axe audit.
- PR head during the check was `9513ab0af1ba7196f01612855968888f112a3229`, a documentation-only commit; the deployed code equivalence is the previously CI-verified `38b464c` code head. This remains guest/public acceptance and does not test real Auth callbacks, private two-account isolation, or production deployment.

## Current Cloudflare branch-preview TMDB and Films Discovery smoke — 29 November 2026

- Read-only guest inspection of `/en/films/discover/` rendered API-backed REWIND Films Discovery content; six visible film posters loaded from TMDB image URLs. The live database supplied empty “Just reviewed”, “Popular reviews”, and “Crew picks” states, which rendered their localized empty copy rather than sample data.
- On `/en/films/`, the live REWIND catalog reported 51 results. TMDB Popular discovery rendered eight guest-browsable candidates with TMDB detail links and Login actions; page 2 changed all eight visible titles, retained eight loaded posters, and updated the URL to `?tmdbPage=2`. Guest cards exposed no Add-to-Watchlist action. No import, Watchlist write, or Supabase mutation occurred.
- Follow-up read-only check selected the `Action` genre. The control remained selected, the URL updated to `?tmdbGenreId=28`, the TMDB cards and posters finished loading, and there were no browser-visible alerts or stuck loading state.
- This confirms live on-demand TMDB browsing and pagination on the branch preview. It is not a full TMDB catalog import; adding a film to a personal Watchlist requires authentication and an explicit action. Candidate import code remains in PR #48 and is not deployed to production.
- PR head during the smoke was `4fffbf794a848aff1b4bb03510dc2772ccf461ac`; the intervening commits after CI head `38b464c` were documentation-only, so the tested frontend/Edge code is the CI-verified code head.

## PR #48 earlier CI and preview smoke — 29 November 2026

- GitHub Actions run [46216886299](https://github.com/anton5267/rewind-letterboxd/actions/runs/46216886299) for head `09204c28ed34d630553aa080a599923a6960d750` completed successfully: `verify` and `supabase-migration-replay` both passed. The run covered MySQL backend tests, Edge API and isolated PostgreSQL flows, TMDB crosswalk, frontend build/typecheck, HTTPS proxy validation, and a clean 66-migration replay with announcement schema/access assertions.
- Read-only HEAD to `https://codex-motion-system.rewind-site-preview.pages.dev/` returned HTTP 200 with CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict-origin referrer policy, and disabled camera/microphone/geolocation.
- The run and preview prove candidate CI and public static delivery only. Supabase production remains at 65 migrations; the announcement migration and corresponding Edge implementation are not deployed. The canonical URL remains GitHub Pages, and hosted email callbacks/two-account private flows remain unverified.

## Production Supabase Auth configuration recheck — 29 November 2026

- Read-only dashboard inspection confirmed the canonical Site URL remains `https://anton5267.github.io/rewind-letterboxd/` and the exact redirect allowlist contains 16 entries: UK/EN login and reset-password routes for GitHub Pages and three Cloudflare Pages hosts, including all four approved `codex-motion-system.rewind-site-preview.pages.dev` callbacks. No wildcard was added; the Site URL and allowlist were not changed during this inspection.
- New signups and the Email provider are enabled; email confirmation is required. Anonymous sign-ins and manual identity linking are disabled. Custom SMTP is enabled at `smtp.gmail.com:587`, with the configured sender identity and SMTP username masked and the password left untouched. Supabase warns that Gmail is intended for personal rather than transactional use, so public-volume deliverability may be affected.
- This confirms configuration, not a fresh confirmation/recovery email delivery or callback round trip. No email was sent and no account, Auth setting, or production data was changed. Hosted two-account private-data acceptance remains a separate release gate.

## Admin announcement UI and validation boundary coverage — 29 November 2026

- Expanded the local Playwright fixture suite to cover UK `FEATURES` and EN `UPDATES`, exact 120-character titles and 1,000-character bodies, whitespace-only prevention, explicit cancellation with no POST, retry after a simulated 503 using the same idempotency key, disabled/re-entrant duplicate-submit behavior, and UK/EN inbox copy. `npx playwright test tests/e2e/admin-announcement-composer.spec.ts --reporter=line --timeout=30000` passed **4/4** against local Vite with intercepted Auth/API fixtures.
- Extended the Edge route contract assertions to accept exact maximum lengths and reject an over-limit title/body. The local machine does not have Deno installed; fresh CI on the pushed revision is the verification gate for these Edge assertions.
- All email/auth and `/api/*` calls in the browser suite are intercepted; no announcement, account, notification, or production data was created. The isolated PostgreSQL announcement acceptance remains documented above.

## Admin Films paired Figma source/local recheck — 29 November 2026

- Reopened Figma READY catalog `1260:3772` (1440×3352) and Edit Film `1260:4840` (1440×3128); inspected the source renders alongside regenerated local full-page captures at 1440px.
- `npx playwright test tests/e2e/admin-movies-figma-review.spec.ts --reporter=line --timeout=30000` from `frontend/` passed **1/1**. It verifies six ordered source poster fixtures, catalog/search/card/pagination geometry, opening the editor, editor field values and geometry, loaded poster, and footer after the editor.
- This accepts only the paired desktop state. Mobile/intermediate-width parity and live hosted admin records remain unverified; no Supabase or production data was changed.

## Admin announcement isolated acceptance — 29 November 2026

- Added `scripts/verify-supabase-review-rls.ps1` coverage for the authenticated Admin announcement flow against disposable PostgreSQL 17 and local Auth/TMDB mocks. The run passed audience authorization, active-user targeting, non-admin denial, exactly-once delivery, idempotent retry, mismatched-copy conflict, bilingual inbox API response, and audit persistence. The disposable recipient was restored after the run; all containers were removed by the harness.
- Added Playwright coverage for admin copy entry, explicit confirmation (dismissal sends nothing), bilingual payload and receipt, and notification rendering in Ukrainian and English. Both scenarios passed against local Vite with Auth/API mocked.
- GitHub Actions run [46212102127](https://github.com/anton5267/rewind-letterboxd/actions/runs/46212102127) passed full verification and isolated migration replay with the new Edge/PostgreSQL flow included. Cloudflare Pages deployed exact head `f9ab8f7` to [the branch preview](https://codex-motion-system.rewind-site-preview.pages.dev). Read-only `/`, `/uk/admin/`, and `/uk/notifications/` returned HTTP 200 and all five security headers (DENY, nosniff, CSP `frame-ancestors 'none'`, strict-origin referrer policy, and disabled camera/microphone/geolocation).
- No production campaign, message, account, or notification was created. These checks validate the candidate feature; the candidate is still not deployed to production.

## Figma Search Members recheck — 29 November 2026

- Reopened current READY Figma node `1480:7390` in the current Copy file. The live rendered 1440-wide frame shows the centered search field and four member result rows.
- Focused Playwright checks on this checkout passed **2/2** for desktop (`1440×1392`) and phone (`393×852`) Search Members results. This confirms candidate route/layout behavior with deterministic fixture data; member records, avatars and counts remain production API-driven. No data or production setting was changed.

## Figma Search Tags recheck — 29 November 2026

- Reopened current READY node `1480:7445`; the rendered desktop frame is 1440×1024 with 13 chips on two rows.
- Focused local Playwright passed **1/1**, asserting chip count, source-order labels, exact two-row positions and widths/heights within system-font tolerance, and no horizontal overflow. API content remains dynamic; fixture labels are test-only.

## Hidden Figma Search Reviews frame disposition — 29 November 2026

- Current metadata for node `1480:7311` confirms a hidden 1440×2176 frame; the isolated screenshot endpoint returns only 1×1, so this pass makes no visual-parity claim. Prior live prototype-link inspection identifies it as the Reviews-only Search state linked from the shared category menu, rather than a Home composition.
- The local `/search?tab=reviews` implementation remains the route for that category. Focused desktop Playwright passed **1/1** for four API-fixture review cards at the recorded source anchors. No code or production data changed.

## Figma tagged-list source/runtime recheck — 29 November 2026

- Reopened desktop `1480:6898` (1440×2388) and phone `1480:8527` through Figma. Both loaded frames visibly contain five-poster collages; the old blank-preview reading came from incomplete image rendering.
- Local `tagged-lists-ready-layout.spec.ts` passed **3/3**, checking source anchors, poster stacks, UK/EN and intermediate-width containment. Runtime content remains API-driven; Figma list names/posters are test-only. No product or production data changed.

## Figma Dune Review detail artwork recheck — 29 November 2026

- Reopened live READY node `1480:6826` (1440×1905); hero artwork, Dune poster, ratings panel, reviewer portraits and footer art are all rendered. The earlier blank-poster observation is no longer current.
- `review-dune-details-figma.spec.ts` and `review-details-responsive.spec.ts` passed **4/4** for desktop/phone source anchors, review text reachability, unavailable/retryable states and liked-member access. Artwork fixtures remain local test evidence; hosted content is unchanged.

## Figma mobile Search Films artwork recheck — 29 November 2026

- Reopened READY node `1480:8594` at 393×852 after the Figma canvas finished loading. All six Dune posters are visible in a four-plus-two grid; the old blank result area was an incomplete image render.
- The focused `global-search-responsive.spec.ts` scenario passed **1/1**, checking poster order, source-scale geometry and responsive overflow. Live search results remain API-driven; the source images are test fixtures only.

## Public profile Lists artwork recheck — 29 November 2026

- The earlier blank preview observation for READY frames `1480:6383` and expanded tags `1480:6501` was a partial Figma image render. The current loaded source shows overlapping poster stacks in all three cards.
- The recorded `public-profile-crew-lists-figma.spec.ts` run passed **1/1** with all 15 exact source exports, image-load checks, order, desktop/phone geometry, and responsive overflow. The fixture images are local test evidence; actual lists and membership remain API-backed. This resolves the stale blank-art blocker, but does not claim parity for every expanded-state detail.

## Films Discover source recheck — 29 November 2026

- Reopened READY desktop `1480:6235` (1440×2722) and phone `1480:7843` (393×1235). The rendered source nodes and their loaded-source handoff record confirm poster rails and review artwork; the earlier blank/numeric phone capture was premature.
- The recorded local anchor/public-stats fallback suite passed **2/2**. `/stats/watched-films` supplies the aggregate where available; it is omitted on mobile and when unavailable. Exact runtime artwork/order stays API-driven, and no production content was added.
- Live preview review found the singular English aggregate rendered as “1 films watched.” Shared formatting now produces English singular/plural and Ukrainian one/few/many forms on both Films Discovery and guest Home. Regression E2E passed **1/1** across 0/1/2 English and Ukrainian 1/2/5/11/21 locally and against hosted SHA `155849c`; the complete Films Discovery file then passed **3/3** locally and **3/3** against the branch preview, including Figma anchors and API-failure fallback. `npm run verify:build` passed. PR preview only; no production deployment or data change occurred.

## Public list detail artwork recheck — 29 November 2026

- Reopened ranked `1480:6134` and unranked `1480:6071` READY frames; artwork is present after Figma finishes loading. The ranked “My Top” list shows eight numbered selections plus an unranked ninth poster; “Christopher Nolan Best Films” shows 12 posters.
- `public-list-detail-figma.spec.ts` verifies source order/titles and successful image loads from local source-export fixtures. The recorded responsive/detail suite passed **8/8**. This closes the stale blank-canvas discrepancy; fixtures are not published user data.

## Desktop Auth source recheck — 29 November 2026

- Current READY `605:2173` renders the expected welcome/Auth Entry composition; `605:2176` renders the expected English Create Account form. They map to `/auth` and `/register` respectively. Prior screenshots showing overlapping reset/mobile artwork or a recovery form were transient canvas render states.
- The local registration proposal test already matches the 1440×1752 source anchors and covers reduced motion plus localized request-error and confirmation-success states (**5/5** recorded). This closes the source-identity blocker without changing auth or hosted configuration.

## Journal source/API contract recheck — 29 November 2026

- Compared READY mixed overview `604:848` and Christmas Adventures detail `844:1547`: both use the same three-panel cover collage. The local feed and article detail use shared `JournalCover` rendering over API `coverImages`; typed `contentBlocks` support the source's headings, paragraphs, lists and inline full/aside illustrations. `posterImages` separately supplies the overview's right-side film stack. Existing UK/EN fixture coverage verifies the shared media path.
- Read-only public Journal API requests for EN and UK both returned `totalElements: 0`. No published article can serve as a real content/artwork parity sample. No editorial data was created or changed; the public empty state remains correct until real articles are published.

## Hosted Auth callback configuration — 29 November 2026

- Supabase Dashboard read-only inspection confirms Site URL remains `https://anton5267.github.io/rewind-letterboxd/`; the 12 redirect URLs include the four GitHub Pages login/recovery routes, four URLs for `codex-cloudflare-pages-secur.rewind-site-preview.pages.dev`, and four for `rewind-site-preview.pages.dev`.
- Email provider, new-user signup, and email confirmation are enabled. Secure email change is enabled. The app builds login and reset callback URLs from the current page origin.
- After owner approval, added exactly four redirect URLs for `https://codex-motion-system.rewind-site-preview.pages.dev`: `/uk/login/`, `/en/login/`, `/uk/reset-password/`, and `/en/reset-password/`. Dashboard confirmed **16 total URLs** and “Successfully added 4 URLs”; the canonical GitHub Pages Site URL and the existing 12 redirects remain unchanged. No wildcard was added.
- This closes redirect-allowlist configuration only. No real email, account, or callback was exercised; hosted confirmation/recovery delivery and two-account acceptance remain open. The exact preview origin was already permitted by production Edge v74 CORS.
- Supabase Free reports leaked-password protection as unavailable/disabled; this is a plan limitation. The security advisor also reports RLS-enabled service-only tables without policies (INFO), while the `rewind` schema remains outside the Data API. No leaked-password or RLS setting was changed.

## Production poster images migration — 29 November 2026

- Applied the candidate's additive `poster_images` migration to hosted Supabase using the migration connector. Supabase assigned version `20261129002220`; the local PR migration file uses the same version so future replay does not attempt the DDL twice.
- Read-only post-apply inspection confirms `rewind.journal_articles.poster_images` is nullable JSONB with a 1–3 element array constraint. `rewind_edge_app` has SELECT/INSERT/UPDATE column privileges; `anon` has no SELECT privilege. `rewind.journal_articles` still has **0 rows**. The migration changed schema and migration history only; it added no editorial content and updated no records.
- No Edge Function or GitHub Pages deployment was performed in this step. Production `rewind-api` v74 still does not implement PR #48's selected-TMDB Watchlist import.

## Production Edge v74 Cloudflare preview CORS and live API smoke — 29 November 2026

- Read back production `rewind-api` v73 and redeployed its same 89-file bundle as v74 with one reviewed source change: `runtime/allowed_origins.ts` now adds only `https://codex-motion-system.rewind-site-preview.pages.dev`. `verify_jwt=false`, environment secrets, database schema/data and all other function files were preserved. No wildcard was added.
- Live CORS verification: exact branch-origin OPTIONS returned **204** with the matching `Access-Control-Allow-Origin`; GET `/api/tmdb/movies/discover?page=1&language=en` returned **200** with eight real TMDB candidates. Existing GitHub Pages and stable Cloudflare origins still returned 204. An unrelated `https://another-branch.rewind-site-preview.pages.dev` remains rejected with **403** and no allow-origin header.
- Headless Chrome on the branch preview then loaded live catalogue, genres and TMDB discovery successfully: Films heading visible, **8 live TMDB cards**, first result Iron Man, all three Supabase endpoints returned 200, and zero page errors. This was read-only; no import, sign-in or account write was performed.
- This is a narrow CORS and guest-read fix, not deployment of the PR Edge candidate. Production v74 still does not accept `addToWatchlist`. At this checkpoint the additive `poster_images` migration was not yet applied; see the later [production migration checkpoint](#production-poster-images-migration--29-november-2026). No migration or production row changed as part of the v74 deploy.

## TMDB continuous 8-card pagination candidate — 29 November 2026

- Fixed public TMDB title search and discovery so REWIND pages of eight map continuously across TMDB pages of twenty. App page 2 now returns provider results 9–16; app page 3 joins results 17–24 across provider pages 1 and 2. Filters, locale, adult exclusion, and unique film IDs remain intact.
- The public route and Films UI now accept pages through 1,250, derived from TMDB's documented 500-provider-page cap. `totalResults` and `totalPages` describe only the first 10,000 results reachable through that cap; when TMDB reports more, the UI does not claim it can page through the inaccessible remainder. Search/discovery stays server-side, and selected imports still add only the film a signed-in user chooses to their Watchlist.
- TDD evidence: five new Edge assertions failed against the old implementation for the exact skipped-window and page-limit defects. After the fix, the focused Deno suites passed **96/96**; a Playwright navigation test passed **1/1** through page 1,250; `npm run verify:build` passed; and `scripts/verify-supabase-review-rls.ps1` passed its disposable PostgreSQL 17/Auth/TMDB-mock migration, privacy, import/idempotency, and cleanup flows.
- Pushed to PR #48 as commits `0a3ff8c`, `a1f5f39`, and `4e3b1a3`; GitHub `verify` and isolated Supabase migration replay passed. Supabase Preview was skipped because the branch has no Supabase preview database. The focused UI fixture test passed **1/1** against Cloudflare Pages; after the separate CORS-only v74 update above, a live browser smoke also loaded the catalogue, genres and 8 TMDB cards. This proves the live preview API connection but **not** the new continuous page mapping: production v74 still runs the pre-candidate TMDB implementation. No import, schema migration, bulk Watchlist operation, or production pagination update occurred.

## Local Supabase Auth confirmation and recovery — 28 November 2026

- Started the repository's disposable Supabase stack from all checked-in migrations with local email confirmation enabled and Mailpit as the mail sink. A one-off Playwright browser flow passed UI registration, received the confirmation email, completed its explicit confirmation callback, requested password recovery, followed the recovery email, and changed the password successfully.
- The first attempt exposed that the local Auth `site_url` lacked a trailing slash, producing malformed email callback URLs because the versioned email templates append `/uk` or `/en`. The local-only `supabase/config.toml` now ends `site_url` with `/`; the generated callback routes then resolved and both confirmation and recovery worked. Keep the hosted Supabase Auth Site URL slash-terminated to match the templates.
- Playwright bypassed the app's production CSP only in its local test context so the local browser could contact `127.0.0.1:54321`; no CSP or production setting was loosened. Temporary `example.invalid` test accounts were deleted and Mailpit messages purged after the run.
- This validates local implementation and callback behavior only. It does not verify hosted Auth Site URL / redirect allowlist / email templates, real email delivery, two-account privacy flows, hosted database changes, or deployment. No production data or settings changed.

## GitHub Actions validation for PR #48 — 28 November 2026

- Latest candidate commit `23236e3f8abdf646bfcaa14aa5dbf4e09598e819` passed GitHub Actions run [46167097791](https://github.com/anton5267/rewind-letterboxd/actions/runs/46167097791): backend/frontend verification and isolated Supabase migration replay both succeeded. This includes MySQL backend tests, Deno Edge API checks, frontend build/typecheck, published-writer route generation, TMDB crosswalk structure, HTTPS proxy configuration, and replay of every migration from a clean baseline.
- The run follows a fixture-only correction that supplied `publishedAt` in the public-list detail API test fixture. Local Deno verification also passed **200/200 tests** and `deno check index.ts`.
- This is candidate/CI evidence only. The PR remains a draft and this run did not deploy Edge Functions or Pages, modify hosted database records, import films, or test live user callbacks/private account flows.

## Journal Awards poster stacks candidate — 28 November 2026

- Added optional `posterImages` to the journal article contract, Admin editor, Edge API parser/repository, and Journal Awards feed. Admins can set up to three image URLs per story; old rows and clients that omit this field remain compatible, and explicit `null` clears a stack. The feed renders the source poster stack only when the API supplies it.
- Added local migration for a nullable JSONB column, a 1–3 image-array constraint, and column-level app-role grants. It was applied to hosted Supabase later under connector-assigned version `20261129002220`; see the current [production migration checkpoint](#production-poster-images-migration--29-november-2026). At the earlier candidate checkpoint no hosted data or production settings had changed.
- Exported and mapped 15 poster images from the five READY Figma Awards stories into local Playwright fixtures. The desktop acceptance checks the stack count, asset order, dimensions and placement; the mobile check verifies hidden stacks do not cause horizontal overflow. These are source-art fixtures, not production article content.
- Local verification: `npx --yes deno check index.ts` and the full Deno suite **201/201**; `npm run verify:build` passed; `tests/e2e/journal-media.spec.ts` **4/4** on the Supabase-Auth-enabled local preview; `tests/e2e/journal-design-flow.spec.ts` **9/9**. Running the media suite against the default auth-disabled local server first failed because the legacy admin form intentionally lacks the hosted-auth content editor; it passed against the correct local auth-enabled server.
- Both push and PR GitHub Actions runs for commit `8602fb9e2ce4836daf7a8e5e3f09866922a73d65` passed `verify` and isolated PostgreSQL migration replay: runs [46181663481](https://github.com/anton5267/rewind-letterboxd/actions/runs/46181663481) and [46181668567](https://github.com/anton5267/rewind-letterboxd/actions/runs/46181668567). Cloudflare branch preview [deployed](https://codex-motion-system.rewind-site-preview.pages.dev) and `tests/e2e/accessibility.spec.ts` passed **5/5** against it, including security headers and WCAG 2 A/AA.
- After deployment, `tests/e2e/journal-design-flow.spec.ts` also passed **9/9** against the branch preview, including all five Awards Figma poster stacks. This test intercepts Journal data with fixture responses; it performs no live editorial write and does not prove that production Awards articles have poster data.
- The work is still a release candidate in draft PR #48. Live content parity, production migration, Edge deployment and GitHub Pages deployment remain open. The live Awards feed is empty; no examples or records were added to production.

## PR #48 Cloudflare preview acceptance — 28 November 2026

- The current PR branch preview `https://codex-motion-system.rewind-site-preview.pages.dev` passed `frontend/tests/e2e/accessibility.spec.ts`: **5/5 scenarios**, including named controls/responsive layout, security headers, keyboard access, landmarks and image alternatives, and WCAG 2 A/AA checks across the public UK/EN routes.
- The live preview exposed a stale assertion: Cloudflare's response policy is `X-Frame-Options: DENY` plus HTTP `frame-ancestors 'none'`; the app's meta CSP supplies `object-src 'none'`. The test now checks each policy at its actual enforcement layer. Nginx was aligned to the same no-iframe policy. This keeps framing protection at the HTTP header, where browsers enforce it.
- This is read-only preview acceptance. No production deployment, hosted Supabase data, user account, or database record changed.

## Cloudflare branch preview Supabase CORS recheck — 28 November 2026

- Historical checkpoint before the production CORS-only `rewind-api` v74 update recorded above.
- The branch URL returns HTTP 200 with the five security headers, but its browser preflight to `rewind-api` v73 returned **403 `Origin is not allowed`** on 28 November at 20:45 UTC. Supabase function logs confirmed the same `OPTIONS /api/users/me` request and status. This means the earlier guest-route/axe preview checks do not prove that live catalogue/API calls work from this branch origin.
- Added only `https://codex-motion-system.rewind-site-preview.pages.dev` to the candidate Edge origin resolver. The test asserts that this exact host is allowed and another `pages.dev` branch stays denied. The focused origin suite passed **2/2**, the full Edge suite passed **201/201**, and `deno check index.ts` passed with Deno 2.9.6.
- The candidate is not deployed: production Edge v73 still rejects this branch origin. No hosted CORS/Auth settings or user data changed. After design acceptance, deploy the reviewed Edge candidate and add/verify the exact UK/EN preview Auth callbacks before claiming signed-in preview acceptance; do not add a Pages wildcard.

## Stable Cloudflare Pages alias recheck — 28 November 2026

- Read-only `HEAD` checks returned HTTP 200 from GitHub Pages and the stable Cloudflare project alias `https://rewind-site-preview.pages.dev`. GitHub Pages still returns none of the five target security headers; the Cloudflare alias returns `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict-origin referrer policy, and a restrictive Permissions Policy.
- The stable Cloudflare alias passed `frontend/tests/e2e/accessibility.spec.ts` **5/5**, including the public UK/EN route/layout checks, keyboard navigation, landmarks/alt text, response headers, and WCAG 2 A/AA audit. This is read-only public acceptance.
- The stable alias and PR branch preview serve distinct entry bundles (`index-BCGErKVV.js` vs `index-BGVLGiXO.js`); therefore this run does not verify or deploy the current PR candidate. Hosted Auth callbacks, private user flows, source bundle parity, and production host selection remain open. No database, user, Supabase setting, or production host was changed.

## Revalidation of TMDB Watchlist and public lists — 28 November 2026

- Re-ran the focused local Playwright suites for TMDB discovery/add-to-Watchlist, public-list publication time, featured-list empty/error states, poster/layout parity, and share fallback: **18/18 passed**. `npm run verify:build` passed TypeScript and Vite production build.
- Re-ran `scripts/verify-supabase-review-rls.ps1` using disposable PostgreSQL 17 and local Auth/TMDB mocks. TMDB import transaction/idempotency/quota/rollback, public-list publication timestamp lifecycle, and the broad Edge API/RLS flows passed. Containers and temporary mocks were cleaned up by the script.
- The host environment has no local `deno` executable; the repository's verification script ran the Edge function in the official Deno container successfully. These are local candidate checks only: no hosted Supabase changes, production data, user accounts, or deployment were changed.
- Re-ran all **39** E2E tests affected by the worktree changes. Local Auth suites used a test-only publishable-key placeholder with Auth requests intercepted; the GitHub Pages static-route smoke ran separately against production and passed **1/1**. The first local run used the legacy Spring-mode Vite server and caused environment-only failures; the correctly configured hosted-mode Auth fixtures then passed.

## Production list publication migration — 28 November 2026

- Applied `20261128163602_list_publication_timestamp` to project `cuirmicbzspomijgkkwo` after the focused browser suite, frontend build, and disposable PostgreSQL 17 Edge/RLS rehearsal passed. The newest recorded encrypted backup artifact `14823687186` has a successful restore and is retained through 23 December 2026.
- The migration adds nullable `rewind.lists.published_at`, backfills currently public lists from `created_at` as the only available historical estimate, and adds a database-owned visibility-transition trigger plus consistency constraint. It does not alter list visibility, insert films, or change other production data.
- Post-migration checks confirm the migration appears in hosted history; zero public rows lack a timestamp and zero private rows contain one. No Edge Function or Pages deployment occurred in this step. A local copy was synchronized to the hosted migration version `20261128163602` for future parity checks.

## Oppenheimer Figma READY artwork fixture — 28 November 2026

- Corrected the desktop READY-frame E2E to render the public guest state and use exact Figma exports for the backdrop, six related-film posters, and seven cast/crew portraits. The focused suite passes **2/2**, covering UK/EN desktop geometry and responsive widths from 320px through 1440px.
- Assets live only in the local E2E fixture directory. Production has no Oppenheimer row, so this does not prove live artwork parity or add runtime data. No Supabase, production content, Figma file, or deployment changed.

## Oppenheimer reviewer avatars match READY frame — 30 November 2026

- Extended the existing movie-review response mapping to render optional `userAvatarUrl`; the initials fallback remains for users without a working avatar URL. The existing Edge/Spring DTO already supplied this field, so no backend, migration, or Supabase update was needed.
- Added exact Figma exports `48:225` and `48:253` as test-only assets. All 17 Oppenheimer READY artwork fixtures match their source nodes byte-for-byte. Focused Playwright passes **2/2**: 60×60 avatar sources/positions, 315px cards, 3579px page height, and UK/EN responsive widths.
- GitHub Actions run [46345647819](https://github.com/anton5267/rewind-letterboxd/actions/runs/46345647819) passed both `verify` and isolated migration replay for head `2f55e14`. Cloudflare Pages deployed the PR preview successfully at [branch preview](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).
- This is preview/local UI acceptance only. Oppenheimer is absent from hosted data; production media parity, signup/recovery email callbacks, and cross-account private-flow acceptance remain open. No production deployment or data change occurred.

## Scoped Figma Inter typography — 28 November 2026

- Figma reference `5321:9094` specifies Inter for updated screens. Applied it to the full Admin dashboard, mobile movie-detail routes and the mobile Create List form while preserving the legacy SF-first stack elsewhere and on desktop film details.
- Matched mobile Dune review-card typography to Figma (18px padding, 35px avatar, 13px reviewer/score, 10px date, 12px copy). Inline comment controls are hidden on mobile movie cards; the linked reviewer page retains the full comment thread. The fixture uses Figma sample review text only for wrapping/geometry; hosted records remain API-driven.
- Targeted fixture tests cover Inter on header/main/footer for Admin and mobile lists, Inter only below the movie-detail breakpoint, and legacy typography outside the specified screens. The selected Admin/list/Dune suite passed **4/4**; `npm run verify:build` passed TypeScript and Vite production build. No Figma, Supabase, production data, or deployment changes.

## Mobile search film results and TMDB entry — 28 November 2026

- Compared READY Figma frame `1480:8594` (393×852) with `/en/search?q=dune&tab=films`. The six-poster 4-column grid now begins at the Figma y=267 anchor. A TMDB-search CTA previously inserted above the results and shifted the grid down 48px; moved this action into the accessible result-category picker so the source composition remains intact. Selecting “Search all TMDB films” opens `/films?q={query}` without importing data.
- On keyboard focus, the mobile horizontal poster rail previously clipped the focused card's 3px motion lift. Disabled only that lift inside the clipped rail; the focus outline and motion on other surfaces remain.
- `global-search-responsive.spec.ts` + `global-search-alignment.spec.ts`: **28/28 passed**. Targeted global-search and empty-film scenarios in `search-controls.spec.ts`: **6/6 passed**. `npm run verify:build` passed typecheck and Vite production build. These used intercepted local fixtures; no production account, TMDB import, database row, or Figma source was changed.

## Full Films catalogue production smoke — 28 November 2026

- Read-only Playwright against GitHub Pages confirmed `/en/films/` and `/uk/films/` return HTTP 200, render the localized Films heading, load 50 catalog records, and have no JavaScript errors. Desktop page 1 shows 36 catalog posters and offers 2 pages; all 44 images in the page DOM (36 catalog plus 8 TMDB discovery) loaded successfully. At 1440px, the grid begins at x=120.5/y=607 with 1199px width and 174×260 first poster; filters remain at x=989/y=294 (331×49), pagination at y=2502.
- At 393px, the Ukrainian catalog shows 24 cards per page and 3 pages. The Next action changes the URL to `?page=1` and announces page 2 of 3. The document has no horizontal overflow. The route also has no overflow at 1440px.
- Axe WCAG 2 A/AA on both locales at 393×852 and 1440×900 reported zero violations; all four route/viewport checks had zero page errors.
- At the production checkpoint, the Figma full-catalog frame ended with its footer at y=2691 while the footer began around y=3891 because the app appended TMDB discovery after the 50-record REWIND catalog. A local-only follow-up below collapses discovery and loads it on demand; production still reflects the published version until a later approved release. Live poster identities also differ from the Figma sample. No production writes, imports, or Supabase changes were made. The earlier runtime smoke used the direct GitHub Pages project path; the repo's root-relative local E2E helper is intended for the local Vite origin and cannot target that subpath unchanged.

## TMDB discovery and title-search pagination — 28 November 2026

- On production `/en/films/`, TMDB discovery returned 8 results on page 1; Next changed the URL to `?tmdbPage=2`, loaded 8 different results and updated the page indicator. No JavaScript errors occurred.

- On production `/en/films/?q=Dune`, live TMDB search returned 8 results per page and 57 pages; the first results were Dune, Dune: Part Two, and Dune: Part Three. The public search route works without importing or copying the entire TMDB catalog into REWIND.
- These checks were read-only. No “Add to REWIND” action, account mutation, or database write was performed; signed-in import acceptance remains open.

## Current worktree TMDB live API mobile smoke — 28 November 2026

- Served the current branch from local Vite at 393×852 with the published client-safe Supabase configuration held in process memory only. The current UI fetched the catalog, genres and TMDB discovery from the production Edge API; the TMDB endpoint returned HTTP 200 with 8 cards. Next changed the route to `?tmdbPage=2` and returned 8 different cards; all 8 poster images loaded. This exercised the current candidate UI against live read-only API data, not a fixture.
- Browser document width stayed 393px, the five-item navigation remained fixed within the viewport at y=760–852, and there were zero JavaScript errors. Network inspection found only GET/OPTIONS requests; no import button was activated and no production rows were written. This does not verify hosted sign-in or authenticated import.

## Local All Films discovery disclosure — 28 November 2026

> Superseded by [TMDB auto discovery user default](#tmdb-auto-discovery-user-default--28-november-2026) below; this entry preserves the earlier implementation checkpoint.

- Changed `/films` TMDB discovery from an always-expanded feed to an accessible native disclosure. The film catalog remains the main content; users can expand the TMDB section to apply genre/year/rating filters and import selected titles. Discovery requests now start only when the section is expanded. Title search still queries TMDB for terms of at least two characters, and imports remain an explicit signed-in action.
- The initial local browser pass, without API environment settings, confirmed the collapsed state and showed the expected unavailable-API errors after expanding. A later process-local Supabase configuration verified populated catalog/discovery reads (details below); import behavior was not exercised. `frontend/npm run verify:build` passed. No automated browser/E2E suite was run. No production deployment, import, or data mutation occurred. The local footer position still needs a browser geometry capture before claiming exact Figma parity.

## Local Vite backed by hosted Supabase — 28 November 2026

- Verified the local React app can use the same hosted API configuration as GitHub Pages without a local MySQL/Spring service. A client-safe Supabase publishable key was read from the published browser bundle into the Vite process environment only; it was not printed or saved in the worktree. Local `/en/films` returned 50 records, the Action genre filter returned 27, expanding TMDB discovery returned eight titles, and searching “Dune” returned eight TMDB matches on page 1 of 57. The session remained signed out; no import, mutation, or production write was performed.
- Added `frontend/.env.example` with the non-secret API endpoint and Auth settings plus a publishable-key placeholder, and documented the local Supabase-first workflow in `README.md` and `docs/operations/RUN_LOCAL.md`. `.env.local` remains ignored by Git. No key or local environment file was committed.
- Evidence is limited to the guest catalog, genre filtering, TMDB discovery, and title search. Signed-in local actions, account flows, full-route parity, and production deployment of the recent UI changes remain unverified. No test suite was run in this check.

## Local private-action fixture acceptance — 28 November 2026

- `profile-media.spec.ts` passed **5/5** and `profile-email-change.spec.ts` passed **2/2** on an isolated Vite process with `VITE_SUPABASE_AUTH_ENABLED=true` and a fixture-only publishable key. Supabase Auth and application API requests were intercepted. Coverage includes invalid-file rejection, upload/retry/remove, retained drafts during upload, user-switch protection, confirmation-only email change, and UK/EN behavior.
- `content-report-action.spec.ts` passed **2/2** (UK/EN), `admin-review-report-dismiss.spec.ts` **1/1** (UK/EN), messages keyboard focus specs **3/3**, and notification feed loading/error/empty states **6/6**. `list-comments.spec.ts` passed **12/12** on the isolated hosted-auth Vite mode, covering comment loading/retry/create/edit/delete/failure states, reply preference save/reload/reset, and stale-response protection when switching accounts. Combined local fixture result: **31/31**.
- An earlier media run against the default legacy-auth Vite instance timed out because that mode intentionally renders the URL-avatar editor instead of hosted-auth file uploads. The hosted-auth tests pass when run against the separate configured Vite process; this was a test-mode mismatch, not a confirmed product failure.
- These are frontend fixture checks, not live storage/Auth/Edge integration. They do not prove two-account message delivery, notification delivery, comment persistence against the hosted API, or a signed-in production media upload. No production account, database, Supabase, or hosted file was changed.

## Films discovery and TMDB preview acceptance — 28 November 2026

- Fixed Films Discovery search so submitted title search preserves the selected year, minimum rating, and genre in the `/films` URL. Search results therefore use every selected filter instead of silently dropping rating and genre. Updated the retry fixture to include the actual poster-preview film rendered by the Crew Picks rail, and changed the stale result assertion to match the current Films results card.
- The full public Films/TMDB fixture group passed **9/9** against the Cloudflare branch preview, including automatic paginated discovery, close/reopen state, keyboard behavior, responsive Figma geometry, filter carry-through, and authenticated Add-to-Watchlist. `tests/e2e/films-discovery-recovery.spec.ts` also passed locally, and `npm run verify:build` passed.
- The hosted-auth scenario uses the repository's mocked Supabase Auth fixture and intercepts `/api/tmdb/movies/import`; it does not sign into or write to a production account. Earlier preview failures showed that this scenario used a legacy Spring-auth fixture and that the crew retry fixture had no preview movies. Both test mismatches were corrected; the discovery-filter failure was a product bug and is now fixed.
- Candidate commit `4b7e4cd61fdfb648f529a3d81a97f4833495fb1a` passed push and PR runs [46183020884](https://github.com/anton5267/rewind-letterboxd/actions/runs/46183020884) and [46183024629](https://github.com/anton5267/rewind-letterboxd/actions/runs/46183024629), including isolated migration replay, and the Cloudflare branch preview deployed successfully. Production GitHub Pages, hosted Supabase, and user data were not changed.

## Guest Home Figma header parity — 28 November 2026

- Compared current READY desktop `472:492` (1440×4934) and mobile `1411:3473` (393×2265) sources with the local fixture render. The guest “Just reviewed” header has only its title and watched-film count at both sizes; mobile “Popular Lists” has no “More” link, while the desktop list and other source-backed “More” links remain.
- Removed the unsupported “More” link from “Just reviewed” and hid the “Popular Lists” link only at the phone breakpoint. The regression first failed on the visible link, then `home-guest-hero-figma.spec.ts` passed **1/1** across UK/EN and 320/393/768/1024/1440 widths; the 393×2265 capture matches the reviewed phone frame with no horizontal overflow. `npm run verify:build` and `git diff --check` passed.
- This is local fixture-backed UI evidence. It does not validate live feed records or constitute a Pages deployment; no production content or Supabase data changed.

## Supabase Edge suite and runtime snapshot — 28 November 2026

- `npx --yes deno test --frozen --config deno.json` passed **200/200** in `supabase/functions/rewind-api`; `npx --yes deno check --frozen --config deno.json index.ts` also passed. These are local Edge unit/handler tests and type checking, not a disposable PostgreSQL/Auth integration run.
- Read-only Supabase metadata confirmed project `REWIND` is `ACTIVE_HEALTHY` on PostgreSQL 17.11 and `rewind-api` is **v73 ACTIVE**, `verify_jwt=false`, bundle SHA-256 `59bfe9e2b2412e2fdcd15fc34dc4fad79e0e5e86d52fa6ad5ba01366dd79baf2`. No Edge deployment, migration, setting, or data change occurred.

## Motion system candidate — 28 November 2026

- Added shared CSS motion tokens and a reusable card interaction for Home films, Global Search films/lists/articles, and public-list cards. Pointer hover and keyboard focus use a restrained 3px lift and shadow without changing layout dimensions; reduced-motion explicitly disables transforms, shadows, and transitions.
- `frontend/tests/e2e/motion-surfaces.spec.ts`: **3/3 passed** against fixture-intercepted local Vite. It covers Home pointer/keyboard/reduced-motion behavior, phone-width overflow, public featured-list hover, and Global Search film-card hover/focus/reduced motion. `npm run verify:build` passed TypeScript and Vite production build; `git diff --check` passed.
- This is a local candidate check only. No production deployment or live Figma visual acceptance was performed; whole-site Figma and release gates remain open.

## GitHub Pages public-route accessibility smoke — 28 November 2026

- Ran `frontend/tests/e2e/accessibility.spec.ts` against the published GitHub Pages base URL with the already-known static response-header test excluded. **4/4** tests passed: named controls and horizontal containment across 18 public UK/EN routes at 320/768/1280px; keyboard reachability on Home, Films, and Help; page landmarks, heading order, image alternatives and valid links across 18 routes; and axe WCAG 2 A/AA with zero violations across those 18 routes.
- This was a read-only guest smoke. It does not cover signed-in/private actions, all Figma states, runtime page errors, security response headers, or every viewport. No production setting, deployment, database, or content changed.

## TMDB live catalog, attribution, and RLS policy cleanup — 28 November 2026

- TMDB search and discovery use the hosted Supabase Edge Function on demand. Production GETs from `https://anton5267.github.io` returned HTTP 200 with eight search/discovery results and `Cache-Control: public, max-age=120, stale-while-revalidate=300`; no import button was used and no catalogue/user rows were added. The app imports an individual title only after a signed-in user selects it. TMDB's daily exports contain valid IDs and summary attributes rather than a full data export, and TMDB cautions against needlessly high-volume bulk requests ([exports](https://developer.themoviedb.org/docs/daily-id-exports), [rate limiting](https://developer.themoviedb.org/docs/rate-limiting)).
- PR #42 fixed the desktop watched-film metric contrast from 4.06:1 to an AA-passing value. CI [`46120952153`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46120952153) and Pages deployment [`46121195163`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46121195163) succeeded. The live `/rewind-letterboxd/uk/films/discover` route returned HTTP 200; Playwright axe reported zero WCAG 2 A/AA violations and the browser logged zero page errors.
- PR #43 made the TMDB About/Credits section visible on desktop and retained its mobile layout; it shows the official TMDB logo and the required non-endorsement notice. CI [`46121532397`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46121532397) and Pages deployment [`46121728263`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46121728263) succeeded. Live production Playwright confirmed About renders and the official logo image loaded (`naturalWidth > 0`); four local UK/EN About/Figma checks passed.
- PR #44 applied `20261128074726_consolidate_edge_policy_duplicates` to hosted Supabase after clean replay/CI passed in [`46122623705`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46122623705). The migration OR-composes existing permissive `USING`/`WITH CHECK` predicates for `rewind_edge_app`; it did not change rows. Read-only checks confirmed all 22 expected combined policies exist, duplicate groups fell from 24 to 0, and performance advisor findings `multiple_permissive_policies` and `auth_rls_initplan` are both 0. The hosted migration history and local SQL source now match 63/63 `(version, name)` entries.
- The latest performance advisor now reports only 22 `unused_index` INFO notices; no index was removed. Security advisories remain 3 `rls_enabled_no_policy` INFO notices on private tables and one leaked-password-protection WARN associated with the Free plan. The three private tables have no application-role grants, as recorded in the earlier privilege audit.
- Full Figma parity, authenticated multi-user acceptance flows, GitHub Pages response headers, and comparison with the lost local MySQL rows remain open release gates.

## Authentication and community accessibility — 28 November 2026

- PR #32 ([`db39a9a`](https://github.com/anton5267/rewind-letterboxd/commit/db39a9ab12e09fff3bac2e1fd7940eaf80cdbb30)) raises the UK/EN login recovery link contrast to `#999` at mobile and desktop breakpoints and removes the generated `aria-label` that masked visible community member-link text. Explicit caller-provided labels remain supported.
- Before the fix, Playwright regression checks observed mobile recovery-link color `rgb(130,130,130)` instead of the expected `rgb(153,153,153)` and axe reported three `label-content-name-mismatch` community links. Both targeted tests passed after the fix; `npm run verify:build` passed.
- CI run [`46112636772`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46112636772) passed both `verify` and isolated migration replay. GitHub Pages deployment [`46112826612`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46112826612) succeeded for `db39a9ab12e09fff3bac2e1fd7940eaf80cdbb30`.
- Read-only live Playwright+axe audit returned HTTP 200 and zero WCAG 2 A/AA violations on `/uk/login/`, `/en/login/`, and `/uk/community/`; browser JavaScript errors were zero. These three route checks do not establish whole-site accessibility or authenticated/private flow acceptance.

## Profile media responsive fixes — 28 November 2026

- Fixed the mobile profile settings regression that hid the remove-avatar/remove-banner actions. The buttons now remain visible with a 44px minimum touch target; preview dimensions and the primary upload controls remain unchanged.
- Fixed mobile public-profile hero styling so a user-uploaded banner remains visible under a dark readability overlay instead of being discarded by the phone breakpoint background shorthand. The no-banner fallback remains the intended gradient-only composition.
- `frontend/tests/e2e/profile-media.spec.ts`: **5/5 passed**, covering UK and EN media upload/retry/persistence/removal, the phone metadata draft, and own/public banner behavior at tablet/phone widths. `npm run verify:build` passed typecheck and production build; `git diff --check` passed. Only fixture-intercepted requests were used.
- PR #37 ([`bccaaff`](https://github.com/anton5267/rewind-letterboxd/commit/bccaaff30217abda0e8d2004c283b18ba627e855)) merged to `master`. Post-merge CI run [`46116039433`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46116039433) passed; GitHub Pages deployment [`46116039418`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46116039418) succeeded. The project-prefix route shell `/rewind-letterboxd/uk/home/` returned HTTP 200. This verifies publication, not a full live profile interaction/a11y audit. No production Auth, database, or user data was changed.

## Film comment reporting visibility — 28 November 2026

- Found two responsive CSS rules hiding the existing collapsible comment thread inside film review cards. This prevented people from opening comments and reaching the report action on both phone and desktop. Removed those hiding rules while keeping threads collapsed by default.
- Extended `frontend/tests/e2e/content-report-action.spec.ts` to report a comment at 393px and verify the collapsed control remains visible at 1280px before continuing the public-list report flow.
- UK/EN Playwright fixture tests passed **2/2**; `npm run verify:build` and `git diff --check` passed. All API responses are intercepted by local fixtures; no production report was submitted.
- PR #38 ([`059beaf`](https://github.com/anton5267/rewind-letterboxd/commit/059beafb43751fdafb5c663fcd0f2f4d61f58df1)) merged to `master`. PR CI runs [`46117709256`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46117709256) and [`46117704862`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46117704862) both passed, including clean PostgreSQL migration replay; post-merge CI [`46117901290`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46117901290) and GitHub Pages deploy [`46117901278`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46117901278) also succeeded.
- Read-only production Playwright+axe WCAG 2 A/AA smoke for `/rewind-letterboxd/{uk,en}/films/1/` at 393px and 1280px returned HTTP 200, zero violations, zero horizontal overflow, and zero JavaScript errors. The deployed `MovieDetails` CSS bundle returned 200 and no longer applies `display:none` to the review comment thread. Film 1 currently has no public review/comment, so the actual report interaction is fixture-verified, not production-submitted. No user report, Auth setting, database, or production content was changed.

## Mobile guest Home contrast and route sweep — 28 November 2026

- PR #34 ([`95fa5f1`](https://github.com/anton5267/rewind-letterboxd/commit/95fa5f1ed096419bbe4cb285a0dc1d61b09434c4)) raises muted mobile guest Home text colors while preserving layout geometry. It adds a fixture axe `color-contrast` check at 320px for both UK and EN. The regression failed before the CSS change and passed afterward; `npm run verify:build` and `git diff --check` passed.
- The PR CI and Cloudflare Pages preview checks passed; post-merge CI run [`46113833034`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46113833034) and GitHub Pages deployment [`46113833028`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46113833028) succeeded.
- Read-only production Playwright+axe WCAG 2 A/AA at 320px returned HTTP 200, zero violations, zero horizontal overflow, and zero JavaScript errors on UK Home, Films, Search, Lists, Community, Login, Journal, and Help, plus EN Home. A 1440px audit returned zero WCAG 2 A/AA violations on those eight UK routes. This route/viewport matrix is not a complete locale, account-state, private-action, or Figma-frame acceptance.
- A follow-up 768px read-only audit returned the same result for the eight UK routes: HTTP 200, zero WCAG 2 A/AA violations, zero horizontal overflow, and zero JavaScript errors.

## Read-only production smoke — 28 November 2026

- PR #20 ([`c1bf668`](https://github.com/anton5267/rewind-letterboxd/commit/c1bf668c9c89c7a30082a58fe3431f7e1369f1e3)) adds a btree index on `rewind.tmdb_user_imports(movie_id)`. Both `verify` and PostgreSQL migration-replay checks passed for the PR head, and its Cloudflare Pages preview deployed successfully; Supabase Preview was skipped because PR branches are disabled. The PR was squash-merged into `master`.
- The migration was applied to hosted Supabase. A read-only `pg_indexes` check confirmed `tmdb_user_imports_movie_id_idx`; the fresh performance-advisor response no longer contains an `unindexed_foreign_keys` finding for that FK. The newly created index is currently listed as unused, which can remain until workload uses it; no rows were changed.
- The hosted migration history now has 61 versions, with the index recorded as `20261128033623_index_tmdb_user_imports_movie_id`. PR #21 aligned the filename with that hosted timestamp and was merged; a fresh read-only comparison confirmed exact 61/61 `(version, name)` parity on `master`. Post-merge CI run [`46104823492`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46104823492) passed both `verify` and PostgreSQL migration replay. No duplicate migration or production DDL was applied.
- A read-only browser visit to GitHub Pages `/uk/films/discover/` rendered the current catalogue. Searching `Dune` showed eight live TMDB results on page 1 of 57, with explicit “Add to REWIND” controls. No import control was activated and no movie or user data was changed.
- Supabase Edge logs recorded the public `GET /api/genres` response as HTTP 200 and its preflight as 204; the live `rewind.genres` table contains 17 rows. This verifies the API and genre source are available, not pixel-level filter parity.
- PR #23 (`9b55d04`) added the exact stable Cloudflare Pages API origin to the CORS allowlist; CI verification and clean migration replay passed. Read-only preflight returned 204 for both Cloudflare Pages and the existing GitHub Pages origin; public genres returned 200/17. Auth redirect configuration now has 12 exact URLs, including UK/EN login and reset-password callbacks on Cloudflare; the existing GitHub Pages Site URL was preserved. No database/data mutation was part of this change.
- Full Figma visual acceptance, authenticated import with a controlled account, and private two-account flows remain open. GitHub Pages still lacks project-level response security headers. Cloudflare Pages has the five documented headers, but its sitemap and robots file currently point to a deployment-specific URL; stable-host correction is in progress, so neither host has passed final canonical-host acceptance.

## Supabase RLS optimization and live route smoke — 28 November 2026

- PR #40 optimized the transaction-local `current_setting(...)` checks in 27 existing Edge RLS policies, without changing policy names, target roles, row predicates, grants, or data. Its clean Supabase migration replay and catalog assertion passed in GitHub Actions run [`46119502788`](https://github.com/anton5267/rewind-letterboxd/actions/runs/46119502788); both migration-replay and full `verify` jobs passed.
- Applying the migration through Supabase assigned version `20261128071028`. Read-only migration metadata shows 62 applied versions. The policy catalog confirms all 27 targets exist and 0 retain unwrapped `current_setting(...)` expressions; the `auth_rls_initplan` performance finding is now absent. The `multiple_permissive_policies` finding (24 policy groups) and 22 unused-index INFO notices remain separate follow-ups.
- A read-only Playwright/axe smoke on GitHub Pages at 393×852 covered 26 UK/EN guest routes; all 26 returned HTTP 200 and there were no JavaScript page errors. Sixteen primary routes had zero WCAG 2 A/AA axe violations. The direct person routes `/uk/people/director/6/` and `/en/people/director/6/` also returned HTTP 200; the initial `directors` plural URL was not an application route and was excluded from the corrected 26-route count. Other viewport sizes, signed-in states, private actions, and full Figma parity were not covered by this pass.

## Current production snapshot

| Area | Last verified evidence |
| --- | --- |
| Frontend | Full UK/EN React application. Dated release/acceptance proofs are retained in the November archive. Current publication is tracked by the [Pages workflow](https://github.com/anton5267/rewind-letterboxd/actions/workflows/deploy-pages.yml). |
| Edge API | `rewind-api` v73 ACTIVE; PostgreSQL 17.11. Read-only Supabase function metadata on 28 November reports bundle SHA-256 `59bfe9e2b2412e2fdcd15fc34dc4fad79e0e5e86d52fa6ad5ba01366dd79baf2` and `verify_jwt=false`. Current source and hosted-file parity were not re-read in this snapshot. |
| Database | Private `rewind` schema and RLS. On 21 November, read-only catalog queries confirmed `movie_crew_credits` columns/types/defaults, four constraints, its primary/person indexes, RLS enabled (not forced), four expected edge-role policies, and SELECT/INSERT/DELETE grants for `rewind_edge_app` plus SELECT for `rewind_edge_reader`. The live migration history has 62 versions; latest is `20261128071028_cache_edge_policy_settings`. The 27-policy catalog assertion passes and `auth_rls_initplan` is absent after PR #40. The separate `multiple_permissive_policies` advisory has 24 groups and `unused_index` has 22 INFO notices. The earlier 61/61 migration parity check and PostgreSQL 17.11 replay passed in CI run `46104823492`; a fresh read-only comparison of this PR branch with production confirms exact 62/62 version/name parity. PR #41 also reruns clean PostgreSQL migration replay after renaming the source file to the hosted timestamp. Backup run `45186202919` and source-aware disposable restore run `45186518604` passed. The workflow compared hosted rowset manifests before and after export (refusing artifact upload if the source changed), then compared the pre-export manifest to restored rows; tables/FK/sequences were verified without logging private row counts or hashes. Encrypted artifact `14823687186` expires 23 December 2026. This proves hosted snapshot/restore integrity, not current hosted-to-local row reconciliation. The reconstructed migration remains non-original SQL and its source bytes cannot be recovered. |
| Auth | Confirmation, recovery/reset and sign-in exercised with disposable identities. Profiles map by Supabase UUID. The current `+rewindtest` ADMIN identity remains protected from automatic cleanup. Cloudflare login and forgot-password pages load; no credentials were entered and no email was sent in the 28 November smoke. Four exact Cloudflare Auth callbacks were added; the current Site URL remains GitHub Pages. |
| Local environment | The owner reports the local MySQL dataset is lost and has asked that it not be searched for again. No confirmed source is available, so exact local-to-hosted row reconciliation cannot be completed on current evidence. The encrypted hosted backup and disposable restore passed; no production import or overwrite was performed. |

## Recent release coverage

Counts below belong to their recorded release and test scope. Full details, failures corrected during implementation, and read-back limits are retained in [November evidence](../archive/RELEASE_EVIDENCE_2026_11.md).

| Block | Recorded checks and live boundary |
| --- | --- |
| Live Journal authoring and reader | Production plain/rich create/edit/reload, media clear, publish/unpublish and UK/EN reader passed. Anonymous draft reads returned 404, published reads returned 200, and anonymous Admin access returned 401. QA article cleaned up, delivery count 0 and audit retained. Three structural-action focus losses fixed, two extended editor flows passed. Release 87926bf completed CI/Pages and live unsaved-form keyboard checks. |
| Journal article source alignment | Separate Header/Skeleton, exact existing background, original breadcrumb/divider SVGs, 1126×642 rounded cover and reader columns. Five reader/media/audio/error cases passed, followed by the updated header geometry/clearance case. Typecheck and 393/320px visual checks passed. Fonts and complete frame parity remain open. |
| Shared navigation Figma assets | Original logo verified against both exports. Original search/social SVGs, desktop border, nav slots/opacity, search focus and legal links checked across 10 UK/EN viewport combinations. Desktop background and scroll contrast passed five focused scenarios and production menu/keyboard checks. Typecheck passed. SF-first stack was added; Apple-device visual acceptance and full-frame parity remain open. |
| Admin queries and metadata compatibility | Request/role guards, localized genre choices, field-specific labels/errors and original-language omission have dated fixture coverage. Review editor styles use a dedicated module; two focused tests cover UK desktop/EN phone editing, focus and delayed errors. New cast-order fixtures passed 6/6 in each checkout across sparse/removed/null/empty/boundary cases and native validation. Both source typechecks passed. TOML explicitly excludes rewind, matching the denied live anon/authenticated schema grants. Protected GET details and unpublished-film editing passed focused API, SQL and browser fixtures. Production EN save/reload and UK reopen passed on one hidden QA record. Cleanup restored all 50 existing rows by full-row hash. Broader catalogue mutations remain open. |
| Profile settings and website link | Production UK save/reload and EN clear/reload passed for display name, names, bio, location, pronoun and all three reply preferences. Public reads omit names/email. Website save/reload/public-read/clear passed and baseline was restored. Media upload awaits Chrome extension file-URL permission. |
| Favorites ordering | Edge v62 owner-only move endpoint and React settings component. Four focused browser flows passed across UK keyboard/mouse, EN phone touch, viewer switch and late failure. Production keyboard reorder persisted as positions 1/2; a fresh public profile load showed the saved order. The two exact QA entries were removed, Favorites returned to empty and the protected Admin profile remained active. |
| Owner lists and profile navigation | Production create/order/rank/reply, description clear, pin/save/reload, comment create/edit/reload/delete and public→private acceptance passed. Privacy removed the pin and anonymous reads returned 404. Temporary data was cleaned up. Admin feature/unfeature/hide/publish and a populated featured feed passed live. Edge v61 removes list feed/detail caching after a reproduced stale browser card; four focused API tests and the configured entrypoint check passed. Two-list ordering passed through EN/UK Admin controls, persisted SQL positions and anonymous feed order. Reload and lower-boundary focus passed. The public reader showed the next order immediately after a normal reload once the v60 cache window expired. Both QA lists were cleaned up and the baseline was restored. Two UK/EN navigation fixtures and the existing Retry/focus scenario passed. |
| Viewer isolation and source reconciliation | Hosted migration versions/names currently cover 56/56 local files; the reconstructed latest file passed isolated replay on PGlite PostgreSQL 17.4 and the complete clean baseline replay on Supabase PostgreSQL 17.11 (run `45180339021`). Home and Header reset by viewer ID and ignore late previous-viewer responses. Expired-session bootstrap waits for the REWIND profile before Admin routing, with ADMIN/USER and existing Header switch fixtures. Six focused Header scenarios passed across UK desktop and EN phone, covering loaded counters and late success/error. Earlier six UK/EN Home and six favorite scenarios passed after shared Auth-fixture extraction. Two original-checkout Home controls and both source typechecks passed. Exact hosted/local row/ID/NULL reconciliation is still separate and open. |
| Person biographies `645dbd7` / v59 | New provider/HTTP 7/7, existing TMDB 7/7, six scoped browser flows, targeted follow-up after phone CSS change. Four live API samples preserved prior fields and returned biographies. Actual Amanda Seyfried More/Less expanded and collapsed. |
| Related filmographies `cf4373d` / v58 | Deno 3/3, isolated SQL 10 assertions, six browser flows. Four live responses preserved previous fields; Amanda showed separate acting/producing sections. Detailed job/written credits remain open. |
| Person decades `3ea1218` | Two UK/EN flows and existing primary-grid geometry passed. Live David Bradley decade selection passed. Date-boundary coverage used fixtures. |
| Notifications `6fac660` | Six hosted and six local-Auth fixture flows passed. Live authenticated empty feed/preferences loaded. Real two-account delivery and local SSE reconnect remain open. |
| Messages `9135406` | Six hosted and three existing send/Retry flows passed. Live authenticated empty page loaded. Real two-account delivery remains open. |
| Community `abb7659`, `794ddf6` / v57 | Targeted API/SQL/UI and responsive geometry passed. Live public counts displayed; populated favorites remain open while public favorites are empty. |
| Journal media `bfb8bbd` / v56 | Deno 6/6, SQL 34 assertions, four new and three existing browser flows. Live editor displayed new controls. Later production acceptance is recorded above. |
| Profile/list settings / v49–55 | Targeted API, RLS/SQL, fixture and build checks recorded for reply rules, email change, comments, names, media and pin. Live forms loaded. Remaining mutations are listed in PLAN. |
| Source organization and README | Published `176ae26`, `b2552db`, `3338691`. Structural/API/JSX/CSS comparison and 19 focused browser scenarios passed. README is English with three architecture diagrams. |

## Live read-only reconciliation — 20 November 2026

- Supabase project status is `ACTIVE_HEALTHY`, PostgreSQL 17.11.0.011. `rewind-api` v66 is ACTIVE. The hosted read-back was compared against the local runtime source at that checkpoint; 8 existing files were updated, 4 v66 runtime modules were added, and a second normalized comparison found **80/80 hosted runtime files matching the local working tree**. Later local writer-credit reviews added exclusions for non-writing storyboard/script-supervision/script-coordination jobs and separated career-job aggregation from the genre-filtered film query. The subsequent read-back documented below confirms both corrections are still absent from hosted v66; these runtime changes also remain absent from `HEAD`/`origin/master`, so master-level reconciliation remains open.
- The live `rewind.movie_crew_credits` table has RLS enabled. Hosted v66 stores TMDB crew credits and exposes writer filmographies and movie writer details. The local frontend now links writers from movie details and renders writing jobs on person pages. `npm run verify:build` passed; no Playwright/E2E suite ran and the frontend was not published.
- The live `rewind.tmdb_refresh_state` read-back shows the latest attempt and success at `2026-11-20 03:00:47 UTC`, 49 linked movies, 0 linked movies missing `original_language`, 1 movie without a TMDB ID, and 0 current refresh errors. The unmatched movie was not changed.
- Historical check, superseded by provider search on 28 November: official [Miraculous release materials](https://miraculous.com/disney-to-premiere-miraculous-world-tokyo-stellar-force/) confirmed the special but did not publish a TMDB ID, and indexed search did not expose a confirmed listing at that time. The later TMDB-backed endpoint search is recorded below.
- A separate read-only lookup of the hosted catalogue found producer `Adam Sidman` (REWIND person ID `159`, TMDB person ID `1347824`) with the published crew jobs `Executive Producer` and `Unit Production Manager`. An anonymous GET to `/api/producers/159?language=en` returned those career jobs and the same two detailed jobs for `War of the Worlds`. No production data was changed.
- Database queries were read-only. No Auth, Storage, production rows, migrations, Edge deployment, or Pages deployment were changed.

## Hosted Person role/job samples — 21 November 2026

- Read-only anonymous GETs to hosted `rewind-api` v66 returned HTTP 200 for `GET /api/directors/6?language=en` (Chloé Zhao: `Director`, `Editor`, `Executive Producer`, `Screenplay`), `/api/producers/304?language=en` (Alex Garland: `Producer`, `Writer`), `/api/actors/5?language=en` (Ahn Hyo-seop: two films and no crew jobs), and `/api/writers/4858372?language=en` (Freida McFadden: `Book`). This adds live contract evidence for a multi-job director, a producer without an executive credit, an actor without crew jobs, and a non-screenplay writer credit.
- These responses extend read-only API coverage only. They do not prove the local UI renders each state correctly, production Pages is current, or all role/job variants match Figma. No production data or configuration was changed.

## Local Person UI against hosted role/job samples — 21 November 2026

- Ran the current local Vite candidate in Chrome against the read-only hosted API for the same four profiles in both English and Ukrainian. The UI displayed Chloé Zhao's `Director | Producer | Executive` / `Режисер | Продюсер | Виконавчий продюсер` summaries and four detailed jobs in the `Hamnet` link name; Alex Garland's `Producer` / `Продюсер` summaries and `Producer, Writer` in his film link name; Ahn Hyo-seop's `Actor` / `Актор` role and character name without crew jobs; and Freida McFadden's `Producer | Writer` / `Продюсер | Сценарист` summaries with the `Book` credit in the `The Housemaid` link name.
- All eight person GETs returned HTTP 200. At 320, 393, 768 and 1440px, each page had no horizontal overflow. No browser page errors were recorded. This is local UI acceptance using real read-only API responses, not acceptance of the published Pages bundle, complete Figma parity, or all 451 hosted job labels. The temporary Vite server was stopped; production data/configuration was not changed.

## Hosted migration source reconciliation — 20 November 2026

- Fresh Supabase registry read returned 56 hosted migration versions/names; the local `supabase/migrations` directory initially had 55 SQL files. The sole missing version was `20261116144505_movie_crew_credits`; GitHub `master`, five advertised GitHub branches, and the supplied recovery archive did not contain its SQL body.
- Read-only catalog inspection captured the live columns/defaults, primary and check/foreign-key constraints, the `tmdb_person_id,movie_id` index, RLS state, four policies, and exact role grants. A local SQL source file was reconstructed from that metadata and the earlier archive note that the migration had been applied; it is not represented as byte-for-byte recovery of the original SQL.
- Rechecking the registry against local filenames now yields **56/56 matching versions and names**. Replayed the reconstructed file on an isolated in-memory PostgreSQL **17.4** database using PGlite 0.3.0, with the preceding `rewind` schema, `movies(id)` FK target and Edge roles/USAGE grants prepared. The assertions passed: RLS enabled, 4 policies, 2 indexes, 1 FK, expected app/reader privileges, no anon/authenticated SELECT, valid insert/read/delete, reader insert denied, blank job/non-positive TMDB ID/missing movie rejected, and movie-delete cascade. This validates this migration's SQL and access behavior against its known preconditions; it does not replay the full baseline or exactly match hosted PostgreSQL 17.11. No package or script was added to the repository. No production migration was applied. Full baseline replay on PostgreSQL 17.11 remains open; there is no installed `psql`, `postgres`, `initdb`, Supabase CLI, or running Docker engine for that broader check.

## Supabase encrypted backup and disposable restore — 16–17 November 2026

- GitHub Actions backup run `43932021794` completed successfully on 16 November. It exported the production `rewind` schema with PostgreSQL 17, validated the archive, encrypted it with GPG AES256, and uploaded the ciphertext and checksum. Artifact `14259805831` was still unexpired when checked on 20 November (scheduled expiry: 16 December 2026).
- Restore run `44040026836` completed successfully on 17 November using the backup artifact. The workflow decrypted and restored it to an ephemeral PostgreSQL 17 service, scanned rows in every restored table, and verified that tables, foreign keys, and sequences were present. Its log explicitly withheld private row counts.
- This is evidence of encrypted archive creation and disposable restore only. It does not establish exact per-table source-versus-restore counts/IDs/NULL comparisons or cover Auth identities, Storage bytes/settings, Edge secrets, or Dashboard configuration. No production import/overwrite was run.

## Writer-credit v66 local acceptance — 20 November 2026

- Ran `npx --yes deno check index.ts` against the synchronized local Edge source and `npx --yes deno test`: **165 passed, 0 failed**. Initial runs surfaced three outdated test doubles missing the new required `writers` response field and one shared-detail assertion still expecting seven SQL queries. Updated the fixtures and asserted the eighth writing-credit query. Added route and repository tests for writer filters, cache headers, errors, response shape, SQL published/genre filters, nullable fields and grouping multiple jobs by film; the full suite then passed.
- Ran `npm run verify:build` from `frontend/`: TypeScript passed and Vite produced a production build (**407 modules**).
- Added and ran `npm run test:e2e -- tests/e2e/person-writer-filmography.spec.ts` against a local Vite server: **2/2 passed** across UK/EN and 320, 393, 768 and 1440px. The tests verified writer identity, localized section heading, career job, writing-credit label, narrow-screen overflow, and navigation from a movie's writer credit to its writer page. The initial run exposed an ambiguous accessible-label locator; after making it exact, both flows passed.
- Added `tests/e2e/person-career-jobs.spec.ts` using hosted producer/actor responses as fixtures and ran it together with the writer scenarios: **4/4 passed**. The UI renders aggregate and film-level jobs, orders related ACTOR/PRODUCER roles, and displays the localized `Executive` summary while preserving the full `Executive Producer` credit. This is local browser acceptance backed by live read-only API samples; it is not production Pages UI acceptance or full Figma parity.
- Re-ran the existing `person-filmography-responsive`, `person-decade-filter`, `person-related-filmographies`, and `person-biography` suites after the role-summary change: **11/11 passed**. The local Vite proxy logged `ECONNREFUSED` for optional `/api/auth/csrf` requests because the Spring API is not running; those mocked Person scenarios completed successfully and do not cover Spring/Auth integration.
- Updated `.github/workflows/ci.yml` locally to pin Deno 2.9.6 and run the Edge check/test suite on CI. This workflow change has not been pushed, so there is no GitHub Actions result for it yet.
- Deno lint passed on the 10 changed Edge runtime files and the new writer test. The optional repository-wide `deno lint` command is not a CI gate and reports **344** diagnostics across 116 files (336 `require-await`, 7 `no-unused-vars`, 1 `no-import-prefix`), concentrated in test doubles and existing source style. This does not affect the passing typecheck/test/build evidence above.
- These checks cover local source, not a new deployment or live frontend release. Hosted Edge remains v66; no Edge or Pages deployment occurred.
- Reviewed the current Person source frames `545:676` and `721:1085`. They show actor/producer filmography sections; no writer-specific frame is identified in the current handoff. The Playwright coverage proves the local writer route and content contract, not a visual match for an unconfirmed writer frame. Full Figma acceptance remains open.
- The desktop Person reference visibly summarizes the example as `Actor | Producer | Executive`. Updated local role-summary ordering to ACTOR/DIRECTOR/PRODUCER/WRITER and append a localized executive role when TMDB supplies `Executive Producer`; detailed full jobs remain on the corresponding film cards. The `Amanda Seyfried` live API fixture verifies the same English summary and its Ukrainian equivalent across 320, 393, 768 and 1440px. This closes the confirmed role-summary text gap for that state; full frame geometry, other jobs and production Pages acceptance remain open.

## Live Figma Person-frame review — 20 November 2026

- Created a Figma review session and read current design context plus screenshots for desktop frame `545:676` and phone frame `721:1085` in file `BDO9GO1oscOeUTcu4VXVKA`. Both currently show Brad Pitt with actor and producer filmographies; the phone frame contains a large photographic `Poster Back` layer behind the profile identity.
- Source inspection of `frontend/src/pages/Person.module.css` confirms the mobile `.hero` currently paints a teal/dark gradient and hides the desktop `::before` image. `frontend/src/api/people.api.ts` exposes no Person backdrop field. This is a source/code difference, not a same-viewport runtime screenshot comparison.
- The raw `Poster Back` image is not among the approved assets listed in `frontend/src/assets/figma/home-person/README.md`; the current handoff says Figma references remain outside production code until approved as product assets. It was not added to the repository. Resolve with an approved source/asset and then verify the rendered phone state. No code or production data changed during this review.

## Person credit hierarchy and live-data screenshots — 20 November 2026

- Read-only public `GET /api/actors/11?language=en` returned Amanda Seyfried, her related PRODUCER role, one film and `Executive Producer` as a career job. Brad Pitt is not present in the hosted actor catalog, so no data was fabricated for the Figma example.
- Rendered the local Person source against that live API response at 1440×900 and 393×852. Before the fix, CSS flex ordering placed the full career-job line above the name. At that checkpoint `.careerJobs` was moved after the heading and concise role summary. The refreshed screenshots showed `Amanda Seyfried` → `Actor | Producer | Executive` → `Executive Producer`; page width equaled the viewport at both sizes. This intermediate layout was superseded by the 21 November Figma recheck above, which removed the aggregate hero row because it is absent from both current frames. Screenshots remained in the temporary directory and were not added to the repository.
- Added a geometry assertion to `person-career-jobs.spec.ts` for the heading/summary/credit order at 393 and 1440px. All six Person E2E specs then passed: **15/15**. `npm run verify:build` also passed; TypeScript succeeded and Vite transformed **407 modules**.
- The test Vite server logged expected `ECONNREFUSED` for optional `/api/auth/csrf` because the Spring API on port 8081 was not running; the tests mock the Person API paths and all assertions passed. No Pages/Edge deployment or production mutation occurred. The phone `Poster Back` mismatch remains open.

## Person data-backed mobile backdrop — 21 November 2026

- An initial implementation added an optional `backdropUrl` to the Person API and correlated actor/writer SQL. It was exercised in isolated PGlite and then discarded: hosted v66 already exposes the public movie backdrop through `GET /api/movies/{id}/details`, so another Edge contract/query is unnecessary. The current local Person page requests details for its initial newest film; no Edge source, schema, or production data was changed for this feature.
- Read-only hosted `GET /api/actors/11?language=en` returned Amanda Seyfried and film ID 12; `GET /api/movies/12/details` returned the real TMDB backdrop URL. A local browser run through the Vite proxy received **200** from both routes, found the backdrop image by its stable accessibility attributes (CSS Module class names are hashed), verified its exact URL and `naturalWidth > 0`, and confirmed no horizontal overflow. The 393×852 screenshot `%TEMP%\rewind-person-current-live-393x852.png` visibly shows the movie image, dark fade, and profile hierarchy. The earlier failed locator was a test-selector issue, not a missing UI element.
- The same hosted movie details response listed writers Rebecca Sonnenshine (`82665`) and Freida McFadden (`4858372`). Read-only `/api/writers/82665?language=en&sort=newest` returned `WRITER`, the published `The Housemaid` writing credit (`Screenplay`), and career jobs. Browser acceptance through the same-origin proxy passed on the real Rebecca response: localized Writer UI, credit, linked film, live Movie Details backdrop load (`naturalWidth` 3840), and no horizontal overflow at 393×852. Screenshot: `%TEMP%\rewind-writer-live-393x852.png`. An initial test assertion incorrectly expected the detailed job label to be `Writer`; corrected it to distinguish role summary `Writer` from actual credit `Screenplay` before acceptance.
- Mobile CSS places the backdrop above the hero background and uses opacity without the mask that obscured the image in Chromium. The design reference shows Brad Pitt, absent from the hosted actor catalogue; the Amanda state verifies live rendering but cannot prove same-state Figma parity.
- Re-ran all six local Person E2E suites on 21 November: **15/15 passed**. The frontend typecheck/build also passed on 21 November (407 Vite modules); Edge check/tests passed **165/165**. These prove current local source/unit/browser behavior but do not establish deployment. Full phone frame parity and production Pages UI acceptance are open. No Edge or Pages deployment, production data change, or import occurred.

## Release candidate recheck — 21 November 2026

- Fetched the current hosted `rewind-api` v66 source read-only and compared normalized SHA-256 digests with the local Edge runtime: **80/80 files match**. Independently compared the live Supabase migration registry with local filenames: **56/56 version/name pairs match**. The migration body for `20261116144505_movie_crew_credits` remains a reconstruction from production metadata, not recovered original source.
- Re-ran `npx --yes deno check index.ts` and `npx --yes deno test` against the current working tree: **168 passed, 0 failed**. `npm run verify:build` also passed TypeScript and Vite (**407 modules**). The first Playwright attempt could not connect because Vite was not running (`ERR_CONNECTION_REFUSED`); after starting Vite on the configured port, all six Person E2E suites passed: **15/15**. The optional proxy logs `ECONNREFUSED` for Spring `/api/auth/csrf`, which those mocked Person cases do not require.
- Read-only `get_design_context` screenshots for phone `721:1085` and desktop `545:676` showed that the local hero's extra aggregate `careerJobs` row was not present in either reference. Removed that row while keeping `Executive` in the concise Figma-matched summary and crew credits in each film card's metadata. The later visual audit below clarifies that this metadata is not visually rendered; the Figma frames show poster-only cards. No deploy occurred.
- Confirmed read-only that `master` and `origin/master` still point to `2e40ce394bb28c847c0501399682c972fa8e7779`. Candidate changes remain local and uncommitted; hosted source parity therefore does not mean Git-master parity. No commit, push, Edge deployment, Pages deployment, or production data write occurred.
- Rechecked public GitHub Actions runs: the latest Pages run (`44045725215`) and CI run (`44045725169`) are successful on the same 17 November master commit; there is no newer run containing the local candidate. Supabase still reports Edge `rewind-api` v66 ACTIVE.
- After removing the aggregate hero jobs row, the focused `person-career-jobs.spec.ts` passed **2/2**. Its Amanda fixture checks name → localized role summary → biography geometry at **320, 393, 768, and 1440px**, absence of a separate hero credits row, and the full `Executive Producer` credit in the film link's accessible name.
- Rechecked GitHub backup artifact `14259805831`: present and unexpired, scheduled to expire **16 December 2026**. Existing disposable restore run `44040026836` succeeded; exact row-level comparisons, Auth/Storage/config coverage and local MySQL reconciliation remain open.

## Published Pages vs local release candidate — 21 November 2026

- Read-only browser navigation to `https://anton5267.github.io/rewind-letterboxd/en/people/actor/11` loaded the currently published bundle and called hosted `/api/actors/11` and `/api/producers/111` successfully (**200** each) through direct Pages-origin CORS. The production screenshot at `%TEMP%\rewind-published-actor-393x852.png` still shows the older teal gradient and `Actor · Producer` summary; it does not render the live backdrop or the local executive-job summary.
- Read-only navigation to `/rewind-letterboxd/en/people/writer/82665` returned the GitHub Pages SPA fallback (**HTTP 404**), loaded the old bundle, and rendered `Invalid person link.` No `/api/writers/82665` request occurred. Screenshot: `%TEMP%\rewind-published-writer-393x852.png`.
- This confirms the hosted API and CORS are reachable, while the published UI is behind the local working tree. The writer/backdrop source changes remain uncommitted and undeployed. No production change was made; Pages UI acceptance remains open pending authorized release publication and post-deploy verification.

## Person film-card visual and accessibility audit — 21 November 2026

- Compared the current desktop Person Figma frame `545:676` with a local Chrome render. The source frame shows poster-only film cards; local poster visuals follow that pattern. The accompanying `.filmInfo` DOM is clipped to a 1×1px box and is not visible to sighted users, so earlier wording that jobs were “visible” on film cards was inaccurate.
- The film-card link's prior explicit `aria-label` contained only the title and year, overriding its nested metadata and omitting the detailed crew jobs from the accessible name. Updated `PersonFilmographyGrid` to include year, actor character name, and crew job labels in each link's accessible name without changing the visual card. Focused career-job and writer E2E checks now assert the accessible names; both files passed **4/4** on the local candidate. This is an accessibility correction; no new visible text was added, in keeping with the poster-only Figma frame.
- Repeated the hosted-data Chrome check after the change for all four role/job samples in both UK and EN: **8/8** person API requests returned HTTP 200, each accessible link name included its actual source credit/character as applicable, and all pages had zero horizontal overflow and no browser page errors. The temporary Vite server was stopped afterward.
- Re-ran all six Person E2E suites after the accessible-name change: **15/15 passed**. TypeScript typecheck and production Vite build also passed (**407 modules**). The optional local `/api/auth/csrf` proxy logged `ECONNREFUSED` because Spring API on port 8081 was not running; the mocked Person flows do not depend on it. No production deployment or data change occurred.
- A fresh high-fidelity read of Person frame `545:676` confirms its text styles use SF Pro Display. Updated the global font stack to select SF Pro Display or the platform system SF font where available, retaining the bundled Inter fallback on other platforms. Current TypeScript/Vite build passes (407 modules). Apple-device font selection and resulting full-frame typography have not been visually accepted; no font files or Figma assets were copied into the product.
- Accessibility review found the role-summary `<p>` used `aria-label` as a test selector, potentially replacing its visible role text in assistive-technology output. Removed that label and switched tests to a stable test ID while preserving plain paragraph text. Playwright accessibility snapshots contained the full localized role string; producer/actor executive-summary and writer routes passed **4/4** focused UK/EN E2E cases. TypeScript/Vite build passed (**407 modules**); no production mutation was involved.

## Writer mobile header integration — 21 November 2026

- Source review found `Header`'s mobile Person route matcher covered actor/director/producer but omitted the new writer route. Since the Person screen supplies its own Back/Filters toolbar and the mobile global header is hidden for recognized Person routes, the omission left an extra global header on phone writer pages.
- Added `writer` to the route matcher and extended the writer E2E to assert the global header is hidden at 320/393px and visible at 768/1440px. All six Person suites passed **15/15** after the change; TypeScript/build passed with **407 modules**. The local Spring `/api/auth/csrf` proxy logged the expected connection refusal; these fixtures do not require Spring. No production change occurred.

## Writer-credit classification review — 21 November 2026

- Source review found that fallback matching by job text could classify storyboarding, script supervision, and script coordination as writing credits. Tightened the shared SQL predicate to exclude those job labels while continuing to match the canonical Writing department and screenplay/screenstory/teleplay/story/writer/script labels. Added a Deno assertion for the generated predicate clauses.
- Review also found that writer `careerJobs` were derived from the genre-filtered film query and only included writing-classified jobs. Split career-job aggregation into its own query over all crew credits for published films; the repository test verifies that it has no genre or writing predicate, preserves the `Executive Producer` role signal, and retains a `Book` job absent from the genre-filtered film rows.
- Read-only aggregate queries over the hosted `rewind.movie_crew_credits` table confirmed that the previous predicate included non-writing jobs such as `Script Supervisor`, `Storyboard Artist`, `Additional Storyboarding` and `Script Coordinator`. The revised predicate returns only `Writing` department jobs. The queries returned aggregate job categories, not records or identifiers; no production data changed.
- Restricted to published movies, the previous predicate also produced false-positive writer identities and Movie Details entries from records containing only excluded jobs. This means the current hosted Writer API and Movie Details writer lists can expose those entries until a reviewed release updates the function. Aggregate row/person totals are omitted from this public evidence; no names or IDs were queried.
- Strengthened repository tests to assert that all three exclusions are propagated into both the Movie Details writer query and the Writer identity/filmography queries, while the separate career-jobs query stays unfiltered. Re-ran `npx --yes deno check index.ts` and the full Edge suite: **166 passed, 0 failed**. A fresh read-only `get_edge_function` confirmed hosted `rewind-api` remains **v66 ACTIVE**. Direct normalized source comparison of the two affected files confirms local/hosted differences in both `repositories/shared/writing_credit.ts` and `repositories/shared/writer_filmography.ts`; hosted versions lack the three exclusions and separate career-jobs query. These are explicit local/hosted source differences; no hosted API, migration, production data, or deployment was changed.
- Release-review follow-up added explicit assertions for TMDB crew mapping and SQL replacement: person IDs, names, nullable photos, departments and jobs stay index-aligned; an empty snapshot issues only the prior-snapshot DELETE. Full Deno check and suite now pass **168/168**. These mocked tests verify mapping/query construction, not execution against PostgreSQL 17.11; the hosted database and production data were not changed.

## Backup artifact and disposable restore recheck — 21 November 2026

- Read-only GitHub Actions metadata confirmed encrypted artifact `14259805831` for backup run `43932021794` remains unexpired, created 16 November 2026 and scheduled to expire 16 December 2026. Restore run `44040026836` remains completed successfully; its restore job and every listed setup, artifact-download, restore, and cleanup step concluded successfully.
- No archive bytes were downloaded or decrypted in this recheck, and no production or disposable database was started or changed. This confirms artifact availability and the existing restore execution only; exact row/ID/NULL comparison and Auth/Storage/settings/secrets recovery remain open.

## Person film-card rating accessibility — 21 November 2026

- The film-card anchor's explicit accessible name overrode its clipped nested metadata and omitted rating values. Added the localized rating label and locale-formatted score to the accessible name while keeping the visible Figma-matched poster-only card unchanged. Updated EN/UK E2E expectations for `Rating: 4.5` and `Рейтинг: 4,5`.
- `npm run verify:build` passed TypeScript and Vite (**407 modules**). Re-ran all six Person Playwright suites: **15/15 passed**. The first focused run exposed an E2E expectation that incorrectly assumed the EN label on the UK route; the assertion now checks each locale's label. The optional `/api/auth/csrf` Spring proxy logged `ECONNREFUSED` on port 8081; Person tests use fixtures and passed. No production data or deployment changed.

## Local MySQL availability check — 20 November 2026

- Started the installed Docker Desktop only to inspect the existing local environment. Docker Engine 29.9.3 responded, but it contained no containers or named volumes matching the REWIND database. The repository root has no `.env`, and `compose.yaml` requires that file for database passwords. No Compose services or database were created or started. Docker Desktop was stopped again after the inspection.
- A further read-only WSL check found only the `docker-desktop` distribution, stopped; the checked legacy Docker WSL data directories under `%LOCALAPPDATA%\Docker\wsl` are absent. This rules out another registered WSL distribution as an obvious local source, but does not establish whether deleted files are recoverable.
- The user reports the local MySQL database was lost. The supplied `Кодекс інформація (2).zip` has an empty `DatabaseSnapshots` directory and explicitly says it contains no active database snapshot or dump. Its recovered file evidence belongs to a separate `rewind-master` checkout, not this `rewind-letterboxd` repository.
- A read-only filename search of the existing `C:\Users\anton\Downloads` and `C:\Users\anton\Documents` folders found no matching REWIND/MySQL backup, dump or database files. `C:\Users\anton\Desktop` and the archived `C:\Users\Legion\Downloads` path are absent on this PC. Only paths/names were inspected; no backup contents or configuration files were read.
- Additional read-only checks on 21 November found no MySQL/MariaDB service and no files matching common database/dump names in the standard MySQL, XAMPP, WAMP, Laragon or per-user MySQL folders. The current user's Recycle Bin contained 136 `$I` metadata entries; none named REWIND, MySQL/MariaDB, InnoDB files, SQL dumps or PostgreSQL dumps. Only recycle-bin metadata paths were inspected; nothing was restored or removed. These checks do not rule out other disks, cloud backups or forensic recovery.
- No confirmed local MySQL data source is currently available. Do not initialize an empty REWIND database and treat it as the user's local source; local recovery/reconciliation needs a newly located data source or a recovery copy supplied by the user.

## Open release gates snapshot — 21 November 2026 (historical)

The bullets below describe the release status on 21 November and are retained as a dated audit snapshot; subsequent dated evidence later in this ledger supersedes host, response-header, and deployment statements. For the current release view, use [PLAN.md](../../PLAN.md).

- **Hosted-to-local row reconciliation is unavailable.** Exact local MySQL rows/IDs/NULL cannot be compared because the owner reports that dataset lost and asked not to search for it again. Hosted export/restore integrity is accepted; it does not substitute for local comparison or recover Auth/Storage/settings/secrets. No production import/overwrite is permitted by the current instruction. [Recovery procedure](DEPLOYMENT_POSTGRESQL.md#supabase-free-backup-and-recovery--partially-accepted).
- **GitHub Pages response headers remain absent; Cloudflare Pages is a preview candidate, not yet accepted as production.** Production GitHub Pages still lacks `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`. The stable Cloudflare Pages alias serves the REWIND app and all five headers, and a read-only Edge API call from that origin returns 200. The current Edge API exact-origin policy rejects the tested branch preview (`codex-motion-system.rewind-site-preview.pages.dev`) with 403; do not infer branch-preview CORS acceptance from the stable alias. Cloudflare documents a Free plan with up to 500 builds/month and unlimited free static-asset requests; Pages Functions would count toward Workers quotas. Confirm the account's plan/usage and whether the deployment invokes Functions before any production move. [Pages limits and pricing](https://developers.cloudflare.com/pages/platform/limits/). Cloudflare has not replaced GitHub Pages in production. No production host or data was changed in these checks.
- Controlled private account flows and remaining Figma/layout gaps remain mandatory completion work, not accepted or waived. Their detailed status is retained in [requirements](../project/PROJECT_REQUIREMENTS.md#implementation-status), [design handoff](../frontend/FIGMA_HANDOFF.md), and [work plan](../../PLAN.md#наступна-робота).
- The 20 November 2026 03:00 UTC TMDB refresh succeeded: all 49 formerly linked movies have `original_language`, and no current row had a refresh error. The official TMDB-backed API has now confirmed the missing #36 mapping to `1147411`, but hosted `rewind.movies.tmdb_id` remains NULL pending controlled Admin sync after the UX/release gates. The crosswalk now contains 50 pairs. No direct SQL update or production import was performed. [Worker procedure](SUPABASE_OPERATIONS.md).
- Current advisor baseline: security reports three private RLS-enabled tables without policies and leaked-password protection disabled; direct grants checks found no SELECT for the client/app/reader roles on those tables. The organization is Free; leaked-password protection is a known plan limitation. Performance reports three profile-media RLS initplan warnings and 20 unused-index notices; health has no findings. No security setting, policy, grant, or index was changed. See the [dated advisor evidence](../archive/RELEASE_EVIDENCE_2026.md#pg_net-extension-registration-migration-isolated-verification--13112026-0516-utc).
- Advisor remediation references: [RLS advisor](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) · [initplan advisor](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan) · [dated historical evidence](../archive/RELEASE_EVIDENCE_2026.md#pg_net-extension-registration-migration-isolated-verification--13112026-0516-utc).

## Git/Supabase alignment accepted — 23 November 2026

- Focused PR [#4](https://github.com/anton5267/rewind-letterboxd/pull/4) merged into `master` as commit `fd35dc0220246db27a3057424ffe44ba36ef43fc`. Post-merge CI run [45234092522](https://github.com/anton5267/rewind-letterboxd/actions/runs/45234092522) passed both `verify` and isolated PostgreSQL 17.11 migration replay.
- Production `rewind-api` remained ACTIVE v67. Fresh source read-back confirmed all 80 deployed files match the merged master source after CRLF/LF normalization; all 56 hosted migration `(version, name)` pairs match files in master. No deployment, migration, setting, privilege, or data change was part of the Git merge.
- Encrypted backup artifact `14823687186` was downloaded from successful backup run `45186202919` to a separate local backup folder. The ZIP SHA-256 matched GitHub's artifact digest `76bd81d2c4ae42e2f09cdf48081931c5d18f6be7c824ec83b159f7d26734bee0`; both encrypted payloads also passed their included SHA-256 sidecar checks. Only encrypted dump and encrypted rowset-manifest files are present. GitHub artifact retention remains until 23 December 2026; the local copy provides a separate copy.

## Restore-target safety and post-merge release recheck — 23 November 2026

- PR [#6](https://github.com/anton5267/rewind-letterboxd/pull/6) merged as `581cd305aaa7fd420ed64242934ea680ba34aa70`. `scripts/restore-supabase-backup.sh` now refuses any target other than the disposable workflow database at `127.0.0.1:5432/rewind_restore`; the workflow supplies exactly that target. This prevents a misconfigured invocation from restoring into a hosted database.
- Both pre-merge CI runs passed `verify` and isolated PostgreSQL 17.11 migration replay. Post-merge CI run [45237431703](https://github.com/anton5267/rewind-letterboxd/actions/runs/45237431703) also passed both jobs. The Pages workflow's source-path filters exclude this script-only change, so no Pages deployment ran.
- Fresh read-only Supabase checks report project `ACTIVE_HEALTHY` on PostgreSQL 17.11.0.011, `rewind-api` ACTIVE v67 with 80 files and bundle SHA-256 `3b9fcc28a495d96c027da4d91b4c975faf1cea1f99c4b390c7cf94e10d2068c2`, and 56 hosted migrations. No production migration, function deployment, setting, privilege, or data write occurred.
- Read-only live acceptance from `https://anton5267.github.io` returned HTTP 200 for writer IDs `4858372` and `1293082` with matching response IDs and `type=WRITER`; counts were 2 career jobs/1 film and 2 career jobs/2 films. CORS preflight returned HTTP 204 with the exact origin and expected methods. An initial PowerShell probe returned HTTP 400 because `$id?language` was parsed as a variable; the URI was rebuilt with format substitution and the same API paths then passed. This was local command interpolation, not an API failure.
- Fresh advisors at 18:22 UTC: three RLS-enabled private tables without policies (INFO; prior direct-privilege evidence confirms no client/app/reader access), leaked-password protection disabled (WARN; Free-plan limitation), three profile-media RLS initplan warnings, 20 unused-index notices, and no health findings. No advisor remediation or production setting change was made.
- Local MySQL-to-hosted row reconciliation remains impossible because the owner reported that the local dataset was lost and instructed not to search for it. Backup and disposable restore prove snapshot integrity, not equivalence to the lost source. Pages response-header and UI/Figma acceptance remain outside the current Git/Supabase focus and open for a full website release.

## Hosting scope clarification — 23 November 2026

- The owner confirmed the intended architecture is GitHub Pages + Supabase only. The Cloudflare Pages account opened during troubleshooting is unrelated; its lack of a REWIND project is expected. Do not request Cloudflare project access or create/migrate hosting there.
- Cloudflare's earlier `_headers` preflight remains historical candidate evidence only. It did not test the chosen GitHub Pages host, change Supabase Auth/CORS, or deploy anything. Current production remains GitHub Pages + Supabase; the separate response-header gap is documented as an existing full-website acceptance issue, not as a requirement to add Cloudflare.
- The available GitHub Pages-to-Supabase acceptance remains positive: public writer GETs returned HTTP 200 and the exact Pages origin; CORS preflight returned HTTP 204. This does not imply acceptance of the missing HTTP security response headers.

## GitHub Pages ↔ Supabase live recheck — 23 November 2026

- The latest successful Pages deployment is run [`44911998564`](https://github.com/anton5267/rewind-letterboxd/actions/runs/44911998564), built from commit `ae7c2d80642d3f03b11b36be8ed5673c3f6674a4`. A source comparison from that commit through current `master` `eba89e2d442a3ada6c99ca32346afbb95378bfa0` found no frontend-file changes, so the published frontend source matches the current master frontend.
- Read-only GETs to the published root, `/uk/home`, and `/en/home` returned HTTP 200 with localized page titles. The deployed writer deep link `/rewind-letterboxd/en/people/writer/82665` still returns HTTP 404; the live bundle lacks the writer-route code, so this is an unshipped frontend gap while its separate Supabase writer API remains available. No frontend change or Pages deploy was made.
- A GET to the public Supabase `/api/genres?language=en` endpoint with `Origin: https://anton5267.github.io` returned HTTP 200 and 17 rows, with the exact origin allowed. Its OPTIONS preflight returned HTTP 204 and allowed GET/POST/PUT/PATCH/DELETE/OPTIONS. This confirms the public GitHub Pages-to-Supabase cross-origin API path only; it does not verify Auth sign-in or private actions.
- The API/Pages integration works for these public requests. The missing GitHub Pages response headers and the writer UI route remain separate website acceptance gaps. No production write, CORS change, or Auth setting change occurred.

## GitHub Pages policy recheck — 23 November 2026

- A fresh anonymous `GET` to the published root returned HTTP 200. The response still has no `Content-Security-Policy`, `Referrer-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, or `Permissions-Policy` header.
- The returned HTML contains CSP and referrer `<meta>` elements. The CSP meta content has no `frame-ancestors` directive; CSP Level 3 also disallows `frame-ancestors` in a `<meta>` policy ([W3C CSP3](https://www.w3.org/TR/CSP/#meta-element)). The observed HTML therefore does not establish an anti-framing policy; the missing response headers remain a host-level gap. The local `frontend/index.html` matches `master`, and no hosting or production configuration was changed.

## Writer frontend candidate verification — 23 November 2026 (pre-deploy)

- The candidate was based on `master` `2c02384`, which contained the deployed writer API source but not its frontend route. The frontend-only change added the writer route and localized movie-detail links, writing credits in accessible film cards, and responsive UK/EN role-summary coverage. It carried over the reviewed frontend changes from candidate commit `319cd04`; no Edge or migration files were included.
- Before merge, `npm ci` completed from the committed lockfile with 0 reported vulnerabilities. `npm run verify:build` passed TypeScript and Vite (**407 modules**). All six `person-*.spec.ts` Playwright suites passed **15/15**, including writer navigation, UK/EN labels and narrow-screen overflow. These tests used intercepted API fixtures.
- A local-browser check used the real production Edge v67 public API, with Vite at `127.0.0.1:5173` and no Auth session. Writer ID `82665` returned HTTP 200 in EN/UK, rendered `Rebecca Sonnenshine` with localized `Writer` / `Сценарист` role summaries, received the exact localhost CORS origin, and had zero overflow at 393px.
- A production-base static-host simulation (`/rewind-letterboxd/`) matching the Pages workflow's `index.html` → `404.html` fallback returned HTTP 404 for direct writer URLs, then loaded app assets and rendered the page with live API data. This was candidate evidence before the actual Pages deployment below.

## Writer route production Pages acceptance — 23 November 2026

- PR #12 merged as `4dfcb139b077fbf88ce0f61a0f15963c66869bef`. Pages workflow run [`45253250235`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45253250235) completed successfully, including production build, static catalogue generation, SPA fallback, artifact upload, and deployment.
- Post-deploy Playwright navigation to `/rewind-letterboxd/en/people/writer/82665` and `/uk/people/writer/82665` returned the Pages fallback HTTP 404, loaded the deployed app, and rendered `Rebecca Sonnenshine` with `Writer` / `Сценарист`. The real Supabase writer API returned HTTP 200 with `Access-Control-Allow-Origin: https://anton5267.github.io`; both pages had zero overflow at 393px and no failed requests. The deep-link HTTP 404 status is the static Pages fallback behavior; the SPA route itself is now functional.
- Live flow from a movie detail page also passed: movie-details API returned HTTP 200, its `Rebecca Sonnenshine` link pointed to `/rewind-letterboxd/en/people/writer/82665`, and clicking it rendered the writer page. These checks were public and read-only; no Auth/private action, Supabase schema/data/configuration, or Edge deployment was involved.
- GitHub Pages response-header limitations, full Figma parity, private-action acceptance, and lost-MySQL reconciliation remain open. No production or Supabase database write occurred.

## Post-merge CI retry — 23 November 2026

- The first post-merge CI attempt for `master` commit `4dfcb139b077fbf88ce0f61a0f15963c66869bef` completed `verify` successfully but the isolated Supabase job failed while starting Docker: host port `54322` was already occupied. Migration replay did not start in that attempt.
- Re-ran only the failed job as attempt 2 of Actions run [`45253250301`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45253250301). The Supabase stack started, all migrations replayed from a clean baseline, and the migration-history/PostgreSQL runtime verification passed. The `verify` job remained successful. No source change was made for the retry.
- This re-run exercised the CI disposable stack only; it did not alter the hosted Supabase project, schema, settings, or data.

## Evidence rules

- Identify source review, isolated SQL, fixture, CI, production read or authenticated live action explicitly.
- Record successful, failed, skipped and canceled attempts accurately. Link assertions to the paths they exercised.
- Keep secrets and one-time Auth URLs outside documentation and logs.
- Update this snapshot when production state or a release gate changes. Add detailed dated investigations to the archive.

## Hosted Edge/source comparison refreshed — 23 November 2026 (historical pre-deploy checkpoint)

- Read-only Supabase metadata reports project `REWIND` as `ACTIVE_HEALTHY` on PostgreSQL 17.11.0.011 and `rewind-api` v66 ACTIVE, with 80 deployed files and bundle SHA-256 `d957d8851adf30cdd96500051bbf75dc77843c3371670d024ec9373c9604bcd3`. The hosted migration registry still contains all 56 expected versions, including `20261116144505` (`movie_crew_credits`).
- Fresh read-back of the two relevant hosted files reconfirmed the known source gaps: `repositories/shared/writing_credit.ts` omits the storyboard, script supervisor, and script coordinator exclusions; `repositories/shared/writer_filmography.ts` builds `careerJobs` from genre-filtered writing-credit rows instead of all published crew jobs. The local candidate contains the exclusions and a separate all-crew career-job query. This confirms the production/runtime delta; the broader 80/80 source comparison remains the earlier checkpoint and has not been repeated in this read-back.
- `git ls-remote` found `origin/master` advanced from `2e40ce3` to `74f8018` (commits `ae7c2d8` and `74f8018`, both dated 21 November). Fetched the branch and created isolated worktree `codex/release-reconcile` from `74f8018`; the candidate patch applied to all tracked files except `docs/project/PROGRESS.md`, which was merged manually, and untracked candidate files were copied. The new worktree preserves upstream Java 25 and Crew Picks changes. It was tested after integration as recorded below. The original worktree remains available with its pre-existing local changes.
- This was metadata/source inspection and local Git worktree preparation only. No function deploy, migration, or production data change was made.

## Candidate on current master — local verification, 23 November 2026

- Integrated the preserved candidate changes in isolated worktree `codex/release-reconcile`, based on `origin/master` `74f8018`. The upstream Java 25 CI/runtime updates and Crew Picks implementation/localization remain present. Source docs now identify the new base commit and the current hosted API discrepancies.
- `npm run verify:build` passed TypeScript and Vite (**407 modules**). `npx --yes deno@2.9.6 check index.ts` passed and Deno tests passed **170/170**.
- Six scoped Person Playwright files passed **15/15** in 26.3s after the local Vite server was started. The initial attempt before Vite was available failed with `ERR_CONNECTION_REFUSED`; it was rerun successfully. Vite logged optional `/api/auth/csrf` proxy connection refusals because the local Spring service was not running; the mocked Person cases do not require it. The temporary server was stopped.
- GitHub read-only Actions shows current master `74f8018` CI run [`44913091857`](https://github.com/anton5267/rewind-letterboxd/actions/runs/44913091857) succeeded. Its Pages deployment predecessor `ae7c2d8` completed successfully in [`44911998564`](https://github.com/anton5267/rewind-letterboxd/actions/runs/44911998564). Candidate commit `319cd04` was pushed only to `codex/release-reconcile`; its CI run [`45174443013`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45174443013) completed successfully, including Java 25/MySQL backend tests, Deno 2.9.6 check/tests, TMDB crosswalk verification, frontend build/typecheck and HTTPS proxy validation. Pages deploy did not run for the feature branch.
- `git diff --check` passed with only existing LF-to-CRLF notices. The feature branch has not been merged into `master`; no Edge deploy, Pages deploy, migration, or production data write was performed.

## Current GitHub Pages bundle — read-only check, 23 November 2026

- The site root returned HTTP 200 and the writer deep link `/rewind-letterboxd/en/people/writer/82665` returned HTTP 404 with the SPA title and JS asset. The deployed bundle `index-DZzxK-6b.js` was fetched read-only (590,847 characters) and contains none of `/api/writers/`, `people/writer`, or `personExecutiveRole`. This confirms Pages is still serving a bundle predating the local Person writer/executive-summary candidate, even though the upstream Crew Picks deployment succeeded.
- Both root and writer-route responses still lack `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` response headers. No Pages or hosting configuration was changed.

## Historical Cloudflare Pages preview candidate — superseded, 23 November 2026

- This section records a preview-host candidate that was evaluated before the owner clarified the intended architecture is GitHub Pages + Supabase only. It is historical evidence, not an action plan. No Cloudflare project is expected; do not create a remote preview, change hosting, or change Supabase origins for this candidate.

- Added a candidate `frontend/public/_headers` rule set for CSP (`frame-ancestors 'self'`), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a restrictive `Permissions-Policy`. A root-base Vite production build completed (407 modules transformed).
- Ran Wrangler Pages local preview against the built `dist`: `GET /` and `GET /uk/home` both returned 200 and the same SPA HTML. Both responses carried all five configured policy headers. This confirms local Pages header parsing and client-route fallback only; it is not a deployed `*.pages.dev` preview or proof of hosted Auth/CORS behavior.
- A fresh read-only `HEAD` to production `https://anton5267.github.io/rewind-letterboxd/` returned HTTP 200 with no `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy` response header. The production header gap remains open; this request did not change the deployment.
- Sent a read-only `OPTIONS` preflight to the hosted public `/api/genres` endpoint with test origin `https://rewind-letterboxd-preview.pages.dev`; hosted API returned HTTP 403 without `Access-Control-Allow-Origin`. This confirms the tested Pages origin is not currently allowlisted; it does not claim that an actual Cloudflare project URL exists.
- Cloudflare Pages documents that it automatically serves the SPA root for unmatched routes when the publish root has no top-level `404.html`; the committed `_redirects` fallback was removed from the candidate because it creates an infinite-loop warning in Wrangler. Cloudflare Pages also supplies `nosniff` and `Referrer-Policy` defaults, while the candidate explicitly declares them. See [Pages serving behavior and headers](https://developers.cloudflare.com/pages/configuration/serving-pages/) and [Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/).
- The API's current `REWIND_ALLOWED_ORIGINS` default includes GitHub Pages and localhost only; the test `*.pages.dev` origin returned 403 and is not part of the chosen architecture. No wildcard origin was added. Supabase Auth redirect settings, hosting, production CORS, and production data were not changed. This candidate was not remotely deployed and has been superseded; the missing response headers remain a separate acceptance gap on the existing GitHub Pages host.

## Community favorite poster live-data check — 23 November 2026

- Read-only `GET` requests to the public hosted community API returned HTTP 200. `/api/users/hq?page=0&size=12` returned one showcase member with zero favorite movies; `/api/users/popular-reviewers?size=6` returned an empty array. The public directory had only two members, so these live responses supplied no populated showcase to verify the API-fed poster row against the Figma frame. The check recorded counts only, not usernames or profile details.
- The isolated fixture E2E `community-member-details.spec.ts` passed **2/2** in UK/EN against a separate local Vite server. It verifies four poster images, favorite-collection link/name, desktop row geometry, 768/393/320px responsive sizes and overflow, localized metrics, and empty/legacy data states. All API calls were intercepted; no live data was written. This accepts fixture rendering and geometry only.
- The community card's populated favorite-poster state therefore remains unaccepted. Existing fixture coverage is not live-data evidence. No test account or favorite was created and no production write was made; accept this state when an authorized public profile with favorites is available.

## Journal article desktop frame recheck — 23 November 2026

- Re-read the current Figma desktop article frame `844:1547` and its rendered image. Its excerpt starts at x137px while the reader rail starts at x133px. Added the source's 4px excerpt offset on desktop and kept the phone excerpt on its x16px content rail. `journal-design-flow.spec.ts` and `journal-media.spec.ts` then passed **7/7** together; assertions cover the 1200px article frame, breadcrumb/divider, 1126×642 rounded hero, three equal collage panels, heading/byline/excerpt positions, reader-content flow and no horizontal overflow at 1440px/393px.
- This accepts the tested structural geometry and responsive fit only. The source title node is 845px wide and fits on one line in SF Pro Display; Windows Inter needs more than 845px for the fixture title, so enforcing that source text-box width would wrap it and shift the hero about 65px. Keep the wider responsive title container until typography can be accepted on supported devices. Figma's article copy and collage are dynamic API content; the fixture does not prove same-content visual parity. No mobile article frame is confirmed, and typography/full-frame parity remain open. No Figma reference assets were copied into the product.

## Journal media/admin fixture recheck — 23 November 2026

- Re-read article hero layers from current Figma frame `844:1547`: three adjacent panels are each about 375px wide inside the 1126×642 rounded frame. `journal-media.spec.ts` passed **4/4** in UK/EN with isolated fixture routes, covering three-panel geometry, responsive fit, legacy single-cover content, safe rich text, aside image behavior, admin create/retry/reorder/clear, and expected payloads. All auth, media, and API routes were intercepted; the Supabase-auth UI mode used only a dummy test publishable key. No live account or production API was used.
- The test intentionally exercises the hosted-auth Admin rich editor, so the first run in default Spring-auth mode failed to locate the hidden editor toggle. Rerunning in the workflow's hosted-auth build mode passed both locales. This was environment selection, not a product defect. It verifies the tested content structures but does not close full article-page visual parity or confirm that production authoring/uploads work for a real owner.

## Mobile navigation frame check — 23 November 2026

- Compared the current Figma Home/guest frame `1411:3473` navigation against the local component screenshot at 393×852. The five icon order, labels, dark surface and rounded upper corners match the visible source. CSS keeps the 92px viewport-wide rail, 5px top padding, 34px safe-area floor, 53px targets, 70px columns and 20px upper radius; at 320px the columns shrink evenly without horizontal overflow.
- The existing `mobile-navigation.spec.ts` passed **4/4** UK/EN guest/member cases in 9.7s. It verified 393/320 geometry, all five loaded original image/SVG assets and their display sizes, route destinations, keyboard focus/Enter navigation, and no API writes. The screenshot stayed in ignored Playwright output; no Figma export or proprietary reference was added to Git. This accepts the bottom navigation only, not the remaining full-frame typography/mobile-header gaps.

## TMDB mapping read-back — 23 November 2026

- Read-only SQL against the active REWIND Supabase project selected `rewind.movies` rows where `id = 36` or `tmdb_id = 1147411`. The sole result was REWIND #36, `Miraculous World: Tokyo, Stellar Force`, with `tmdb_id = NULL` and release date `2025-12-07`; no movie row currently uses candidate ID `1147411`.
- This confirms the current catalog state only; at the time, TMDB identity was unverified and no production data was changed. The official provider-search confirmation is now recorded in [TMDB movie 36 official search confirmation](#tmdb-movie-36-official-search-confirmation--28-november-2026).

## Release candidate pull request — 23 November 2026

- Opened draft PR [#3](https://github.com/anton5267/rewind-letterboxd/pull/3) from `codex/release-reconcile` at `c45ca82` to `master` at `74f8018`. GitHub's current PR read reports `mergeable: true`; its initial `mergeable: false` response was transient while GitHub calculated the merge result.
- PR CI run [45176380213](https://github.com/anton5267/rewind-letterboxd/actions/runs/45176380213) completed successfully. The job covered Java 25/MySQL backend tests, Deno 2.9.6 Edge checks/tests, TMDB crosswalk, frontend build/typecheck and HTTPS proxy validation. The branch-push docs CI [45175943480](https://github.com/anton5267/rewind-letterboxd/actions/runs/45175943480) also completed successfully.
- Confirmed `.github/workflows/deploy-pages.yml` triggers on `push` to `master`, not `pull_request`; creating the draft PR did not publish Pages. This PR has not been merged, and no Edge deployment, migration, or production data write was performed. Remaining release gates are listed in the PR body and this plan.

## Shared desktop Header/Footer frame check — 23 November 2026

- Re-read live Figma frames `251:612` (Header) and `251:625` (Footer), and compared their source geometry with a local Chrome render at 1440×900 on `/en/about`. Header's source frame explicitly offsets its 1440px navigation group by −2px; local logo/nav/search were initially at x324/583/1069 and were 2px right of source. Applied the offset in the desktop shared Header styles. The post-change measurements are logo x322 at 184×30, nav x581 at 411×44, and search x1067 at 47×44, matching source.
- Footer measured 1440×265; its logo is x143 at 184×30 and its original social group is centered at x657.5 with size 125×24. The five 24px navigation labels and their 44px targets align closely. Fallback Inter yields small label-width/placement differences from Figma SF Pro. The footer retains dynamic year, correct TMDB attribution, Credits route and Privacy/Film data/Delete account destinations; Figma's old `2025` and IMDb copy were not reintroduced.
- Responsive read-only browser measurements at 320, 393, 768, 1024 and 1440px showed no document overflow or nav/search overlap. The CSS change affects only the desktop shared Header, not mobile navigation or Lists discovery. No API writes were made. Local screenshots were kept outside the repository under `%TEMP%\rewind-release-review`.

## Focused shared/mobile Header regression recheck — 23 November 2026

- Re-ran `mobile-navigation.spec.ts`, `detail-header.spec.ts`, and `list-mobile-header.spec.ts` locally against the candidate: **21/21 passed**. Coverage includes UK/EN guest/member bottom navigation, original icon dimensions and routes, mobile list contextual controls at 320/393/600/720px, tablet transition at 768px, and desktop Header backdrop behavior.
- The first combined run exposed a stale test fixture allowlist, not an application failure: Home requests the legitimate read-only `/api/lists/public/featured` and `/api/activity/following` resources when navigation returns there. Added those response-only endpoints to the fixture; the test continues to fail on any unapproved GET and aborts every write request. The final rerun passed all 21 scenarios. No production requests or writes were made.
- Current Figma Home navigation instance `1411:3497` was re-read. Its 393px source render shows five icons with labels in Home/Search/Add/Journal/Profile order, consistent with the previously recorded local 393/320 asset-and-geometry acceptance. This does not close Apple-device typography, remaining route-state/icon parity, or full-frame parity.

## Upstream master CI and Pages — 17 November 2026

- GitHub Actions CI run [`44045725169`](https://github.com/anton5267/rewind-letterboxd/actions/runs/44045725169) for master `2e40ce394bb28c847c0501399682c972fa8e7779` completed successfully. Its `verify` job passed backend tests against the workflow's MySQL service, curated TMDB crosswalk validation, frontend build/typecheck and HTTPS proxy validation.
- GitHub Pages run [`44045725215`](https://github.com/anton5267/rewind-letterboxd/actions/runs/44045725215) for the same commit completed successfully, including static catalogue route generation, root route checks, artifact upload and the deploy job.
- The repository's local edits are uncommitted and are not part of that CI or deployment evidence. No new GitHub workflow run or Pages publish was started for them.

## Hosted RLS advisory access check — 21 November 2026

- Read-only Supabase project metadata still reports `ACTIVE_HEALTHY`, PostgreSQL 17.11.0.011, and `rewind-api` v66 ACTIVE. Security advisories report three private RLS-enabled tables without policies (`password_reset_tokens`, `refresh_sessions`, `review_archive`) and leaked-password protection disabled; performance reports three profile-media RLS initplan notices and 20 unused-index notices, while health reports none. The latest advisor observations are timestamped 23 November 2026 16:15 UTC. The 21 November direct `has_table_privilege` checks remain the evidence that `anon`, `authenticated`, `rewind_edge_app`, and `rewind_edge_reader` cannot SELECT from the three no-policy tables. Do not remove indexes solely from unused-index notices.
- Direct read-only `has_table_privilege` checks confirmed `SELECT` is denied to `anon`, `authenticated`, `rewind_edge_app`, and `rewind_edge_reader` for all three no-policy tables. These roles therefore do not gain table reads from the advisor finding. The check does not review owner/bypass-RLS access or all function behavior. No grants, policies, data, or project settings were changed; do not drop indexes solely from the unused-index notices.

## Release-candidate gates rechecked — 21 November 2026

- `npm run verify:tmdb-crosswalk` passed: the curated mapping has 49 rows for REWIND IDs 1–35 and 37–50, with unique positive IDs. The command verifies structure only; it does not independently verify IMDb↔TMDB identity.
- Fresh local rerun after the latest Edge mapper fixes: `npm run verify:build` passed TypeScript and Vite (**407 modules**); all six scoped Person Playwright files passed **15/15** in 23.5s. The local Vite proxy logged `ECONNREFUSED` for optional Spring `/api/auth/csrf` because the local API was not running; these Person scenarios use fixtures and passed. The temporary Vite process was stopped. This does not cover the full 578-test collection, the Spring integration, or published Pages.
- After the role-summary accessibility change, reran all six scoped Person Playwright suites: **15/15 passed**. The result covers those six local UI suites only; it does not cover the full 578-test Playwright collection or production Pages.
- The broader Playwright run was attempted against the local Vite server. It exposed two environment/scope failures: the security-header test does not receive response headers from Vite, and the public film detail page entered its error state because the local Spring API at `127.0.0.1:8081` was unavailable. The run was stopped after 7 tests; this is recorded as incomplete, not passed. A separate read-only Pages request confirmed HTTP 200 but lacked the four expected security response headers, so the hosting-level gate remains open.
- The supplied recovery ZIP's README confirms that its `DatabaseSnapshots` folder is empty and that active SQLite databases were intentionally not copied; the ZIP contains no local MySQL backup for REWIND. Its recovery report concerns an older, separate `rewind-master` folder and does not establish a recoverable local REWIND dataset. The archive was inspected without importing its private chat exports into the repository.
- Rechecked GitHub Actions read-only: backup run `43932021794` remains successful; artifact `14259805831` is present, unexpired, and scheduled to expire **16 December 2026 18:45 UTC**. Disposable restore run `44040026836` remains successful. This confirms artifact availability/status, not recovery of the missing local MySQL source or exact row/ID/NULL reconciliation.
- Read-only `git ls-remote origin refs/heads/master` still returns `2e40ce394bb28c847c0501399682c972fa8e7779`, matching local `HEAD`; the candidate remains uncommitted. `git diff --check` passes with only existing LF→CRLF conversion warnings on changed TypeScript files.
- Review found an arbitrary `slice(0, 500)` in the TMDB mapper that silently discarded any crew credits after the first 500, which could produce incomplete writer filmographies and career-job summaries. Removed the cap and added a 501-credit regression fixture. `npx --yes deno check index.ts` and `npx --yes deno test` now pass **169/169**; the fixture confirms the final 501st job survives mapping. This verifies mapper behavior for a large payload, not the size distribution returned by TMDB for every movie. No production write or deployment occurred.
- The same mapper review found that a finite but negative, fractional or unsafe numeric TMDB person ID could be accepted as a catalogue identity. Person IDs now require a positive JavaScript safe integer, and blank names are omitted; a focused fixture covers negative, fractional, unsafe, blank-name and valid inputs. Full Deno check/tests pass **170/170**. The first focused lint run reported eight `require-await` findings in existing test fetch stubs; replaced the unnecessary `async` wrappers with explicit `Promise` responses, after which targeted `deno lint tmdb.ts tmdb_test.ts` passed cleanly. Earlier production aggregates showed no nonpositive stored TMDB person IDs; this validation also guards against malformed future provider rows reaching writes. CI currently runs Edge typecheck/tests, not lint.

## Full migration baseline replay — 23 November 2026

- Added a separate `supabase-migration-replay` job to `.github/workflows/ci.yml`; it starts only an isolated Supabase local stack, runs `supabase db reset --no-seed`, lists local migration history and reads `version()` from the local database. The workflow has no project ref, Supabase access token or production connection string.
- CI run [`45180339021`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45180339021) completed the clean-baseline replay successfully. Pinned Supabase CLI 3.0.0 with `supabase/config.toml` `db.major_version = 17` reported **PostgreSQL 17.11**. The migration list returned **56/56 distinct local versions**, including reconstructed `20261116144505_movie_crew_credits`; `db reset` finished successfully. The migration-replay job conclusion is success.
- This proves the full committed chain applies from an empty Supabase local baseline on the hosted project's PostgreSQL 17 minor version. It does not recover the original bytes of the reconstructed SQL or prove exact hosted/local catalog and data equality. No production data, migrations, settings or Edge functions were changed.

## Profile Settings desktop alignment — 23 November 2026

- The focused UK/EN layout fixture found the Location input 15.8px above the Replies control, although both labels belonged to the same Figma row. The desktop Location field now uses a 17px CSS grid gap, which aligns its control with the neighboring Replies select while leaving phone rules unchanged.
- Re-ran `npm run test:e2e -- tests/e2e/profile-settings-layout.spec.ts` in the candidate worktree with its hosted-auth fixture harness: **2/2 passed**. This covers desktop column geometry, responsive draft/save behavior and keyboard order. The test now explicitly verifies Location → Website → Bio; the previous assertion skipped the Website input added to the form.
- Removed temporary coordinate logging/selectors from the test. This closes the measured desktop row-alignment gap and fixes the fixture's tab-order expectation; full settings Figma parity remains open. No production data or deployment was touched.

## Supabase Edge v66 source parity recheck — 23 November 2026

- Read-only Supabase function metadata and source read-back still report `rewind-api` **ACTIVE v66**, 80 files, source SHA-256 `d957d8851adf30cdd96500051bbf75dc77843c3371670d024ec9373c9604bcd3`.
- Compared each hosted file with `supabase/functions/rewind-api/` using UTF-8 content hashes after normalizing CRLF/LF. All 80 hosted filenames exist locally; **77/80 contents match**. Only `tmdb.ts`, `repositories/shared/writing_credit.ts` and `repositories/shared/writer_filmography.ts` differ.
- Candidate `tmdb.ts` validates positive safe-integer person IDs and removes hosted v66's 500-crew-credit truncation; the 501-credit regression confirms the last credit survives mapping. Candidate `writing_credit.ts` excludes storyboard, script-supervisor and script-coordinator jobs from writer identity/filmography. Candidate `writer_filmography.ts` derives career jobs from all published credits without applying the selected genre filter; hosted v66 derives them from the genre-filtered writing-credit query. These are intentional candidate changes; they are not live yet.
- No Edge deployment, database migration or production write occurred during this recheck. The other 77 hosted source files are byte-identical after newline normalization.

## Hosted migration and crew table schema parity — 23 November 2026

- Read-only Supabase migration metadata returned 56 applied migrations. The local `supabase/migrations` directory contains the same 56 `(version, name)` entries in the same sorted order, including latest `20261116144505_movie_crew_credits`.
- Read-only verbose catalog metadata for `rewind.movie_crew_credits` matched the reconstructed migration's columns, defaults, checks, composite primary key, and `movie_id` foreign key. A separate read-only catalog query confirmed `movie_crew_credits_person_movie_idx`, all four expected `edge_app_catalog_*` / `edge_reader_catalog_select` policies with their roles and predicates, and the expected SELECT/INSERT/DELETE grants for `rewind_edge_app` plus SELECT for `rewind_edge_reader`; no direct grants to `anon` or `authenticated` appeared. This is live catalog metadata confirmation, not proof of the original historical SQL bytes or equality of the full database schema. The source SQL remains explicitly labeled reconstructed because the original applied SQL body was unavailable.
- No production changes were made.

## Git and Supabase release recheck before Edge deployment — 23 November 2026, 16:53 UTC

- Scope clarification is committed in `f147558236b19aa38c20f5e5ae16d52f885cf86a`: current work is limited to Git and Supabase. The branch is pushed, worktree is clean, and `origin/master` remains `74f80187b5f53c5c25f80521081f5551cf1ddc55`.
- CI run [`45220666026`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45220666026) passed both `verify` and isolated Supabase migration replay on PostgreSQL 17.11 for the scope-note commit.
- Fresh read-only Supabase metadata reports project `REWIND` as `ACTIVE_HEALTHY`, `rewind-api` ACTIVE v66 with 80 files, and 56 applied migrations. A fresh source comparison confirms the same 77/80 file parity and the same three intentional candidate differences recorded above.
- Security advisors at 16:53 UTC still report three RLS-enabled private tables with no policies and leaked-password protection disabled; performance advisors still report three profile-media initplan findings and 20 unused-index notices; health advisors report no findings. A read-only organization check confirms the subscription is `free`/`tier_free`. Supabase documents leaked-password protection as available on Pro and above, so the disabled state is a Free-plan limitation rather than an unremediated toggle; no upgrade or settings change was made. [Supabase password security](https://supabase.com/docs/guides/auth/password-security)
- No settings, schema, privileges, data, or Edge deployment were changed. Existing direct privilege evidence confirms the no-policy tables are not readable by the application/API roles.
- PR #3 remains open, draft and unmerged. No production deployment or data reconciliation was performed.

## Authorized Supabase Edge v67 deployment — 23 November 2026

- The owner explicitly authorized production deployment of the verified `rewind-api` candidate. Before deployment, the function was ACTIVE v66 with 80 files and `verify_jwt=false`. The deployment used the complete v66 read-back bundle with only the three reviewed Git candidate files overlaid; the other 77 files were carried forward unchanged. CI for candidate commit `a1dbe502f9125f60729440e9b16462135cc9166a` passed `verify` and isolated PostgreSQL 17.11 migration replay.
- Supabase reports `rewind-api` **ACTIVE v67**, 80 files, SHA-256 `3b9fcc28a495d96c027da4d91b4c975faf1cea1f99c4b390c7cf94e10d2068c2`, `verify_jwt=false`. Post-deploy read-back confirms `tmdb.ts`, `repositories/shared/writing_credit.ts`, and `repositories/shared/writer_filmography.ts` exactly match the Git candidate after newline normalization.
- Full source comparison of the focused PR #4 branch against the hosted v67 read-back confirms **80/80 files match** after CRLF/LF normalization.
- A fresh read-back after commit `b832be0337f1ae9ccc4960c5f8e55fe4858e00ea` again reports v67 ACTIVE and confirms that every one of the 80 deployed files matches its corresponding branch source after CRLF/LF normalization. The repository runtime directory contains additional non-deployed tests/helpers; this check asserts hosted-to-branch parity for all deployed files.
- Anonymous read-only GETs to `/api/writers/4858372?language=en` and `/api/writers/1293082?language=en` both returned HTTP 200, `type=WRITER`, matching TMDB IDs, career-job and film counts, and the expected public cache header. No database migration, Auth setting, privilege, or data change occurred.
- For writer TMDB ID `1293082`, the unfiltered GET returned two films and two career jobs; `?genreId=18` returned zero films but the same two career jobs. This live check confirms career-job aggregation is independent of the selected genre filter.
- Using the published app origin `https://anton5267.github.io`, preflight returned HTTP 204 with the exact `Access-Control-Allow-Origin`; the subsequent writer GET returned HTTP 200 with the same origin allowed.
- A fresh read-only recheck after the documentation sync commit again returned HTTP 200 for writer IDs `4858372` and `1293082`, each with the matching response ID, `type=WRITER`, and the published Pages origin allowed. Counts were 2 career jobs/1 film and 2 career jobs/2 films respectively. A new `OPTIONS` request from `https://anton5267.github.io` returned 204 with the exact allowed origin and GET/POST/PUT/PATCH/DELETE/OPTIONS methods. No authenticated request or production write was made.
- This deploy reconciled the hosted Edge behavior with the candidate source. PR #4 subsequently merged the matching source into `master` as `fd35dc0220246db27a3057424ffe44ba36ef43fc`; post-merge CI passed in run `45234092522`. Local-to-hosted row reconciliation remains impossible because the local MySQL dataset is lost.

## Local MySQL recovery filename search — 23 November 2026

- Expanded the read-only filename scan to `OneDrive`, `Documents`, `Downloads`, `DataGripProjects`, and `source` for SQL dumps, MySQL/PostgreSQL dump extensions, MySQL physical files (`.ibd`, `ibdata1`) and SQL Server physical files. Excluding repository/worktree source, the scan found no candidate backup or physical database files. It inspected filenames and file metadata only; it did not read arbitrary document/archive contents. The recovery ZIP and Docker WSL image were inspected separately as documented above.
- Also scanned mounted `D:\` for the same database/dump extensions. Its only matching file was an unrelated Steam `dbghelp.bak`; no MySQL/PostgreSQL backup or physical database file was found.
- The missing local MySQL dataset remains a hard reconciliation gate. No services were started and no filesystem artifacts were changed.

## Hosted `rewind` schema privilege audit — 23 November 2026

- Read-only effective-privilege checks on hosted PostgreSQL confirmed `anon` and `authenticated` have no `USAGE` or `CREATE` on schema `rewind`, no effective `SELECT`/`INSERT`/`UPDATE`/`DELETE` on its tables, and no sequence `USAGE`. This matches `supabase/config.toml`, whose Data API schemas are limited to `public` and `graphql_public`.
- Both client roles report `EXECUTE` on one function in `rewind`: `rewind_full_touch_updated_at`, which returns `trigger` and is attached to enabled triggers. It is not an RPC-returning function, and the client roles lack `rewind` schema `USAGE`. The application roles `rewind_edge_app` / `rewind_edge_reader` have their intended schema/table privileges; this audit did not evaluate every RLS policy predicate or function behavior.
- No production privileges or data were changed.

## Writer route release and live Supabase recheck — 28 November 2026

- PR #46 (`be03804`) was merged to `master` as `717e9ec`. CI and the GitHub Pages build/deploy workflow run `46125853099` completed successfully.
- Before deployment, the production Edge v72 read-back was compared against the candidate. Only the three writer-search runtime files were overlaid onto the hosted bundle; all other hosted files and `verify_jwt=false` were preserved. Supabase now reports `rewind-api` ACTIVE v73 with SHA-256 `59bfe9e2b2412e2fdcd15fc34dc4fad79e0e5e86d52fa6ad5ba01366dd79baf2`.
- Post-merge read-back matched all 89 deployed Edge files against the `master` source after CRLF/LF normalization. The public writer search returned HTTP 200, 180 published writer identities across four pages, `Cache-Control: public, max-age=300, stale-while-revalidate=600`, and the exact GitHub Pages CORS origin. These GET checks did not modify production data.
- Direct production navigation to `/uk/people/writer/1293082/` and `/en/people/writer/1293082/` returned HTTP 200 and localized route shells with the Kim Byung-woo title. Headless Playwright confirmed the writer name and filmography render in both locales with no JavaScript page errors. `/sitemap.xml` returned HTTP 200 and includes both localized writer URLs.
- A fresh read-only schema check confirmed `rewind.lists.featured_category` exists and hosted migration history contains 63 entries, including `20261127174731_featured_list_categories`. `/api/lists/public/featured` responds HTTP 200, but currently has zero published featured lists. No sample lists were inserted; this content state is separate from the fixed endpoint/schema contract.
- Playwright MCP is already configured in the Codex user config as `@playwright/mcp@0.0.86`; its tools require a Codex restart to load into a session. The project-local Playwright package was available for this published-site smoke check.

- Remaining release gates: full Figma/READY-screen visual acceptance, authenticated multi-account private flows, GitHub Pages response security headers, and local-to-hosted row reconciliation (the owner reported the local MySQL dataset lost and instructed not to search for it).

## Cloudflare Pages preview and Supabase origin acceptance — 28 November 2026

- The stable `https://rewind-site-preview.pages.dev/uk/home/` and deployment preview `https://codex-cloudflare-pages-secur.rewind-site-preview.pages.dev/uk/home/` both returned HTTP 200. The stable response includes CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`. The preview app was also opened in a browser and rendered the localized home page with film links.
- Cloudflare dashboard identifies `anton5267/rewind-letterboxd` as the connected Git repository, with automatic deployments enabled. Its `rewind-site-preview.pages.dev` Production deployment follows `master` at commit `fa24bd9682f816ebdc2039d69f564fdf7f77550d` (`docs: record writer route release evidence (#47)`). The current `codex/motion-system` worktree is 13 commits ahead of that `master`; those local commits are not yet on the public Cloudflare Pages build.
- Supabase Edge API CORS `OPTIONS` for the TMDB discovery route returned HTTP 204 and the exact allowed origin for both `https://anton5267.github.io` and the deployment preview domain. The Supabase Auth URL Configuration was inspected read-only: the existing GitHub Pages Site URL is unchanged; UK/EN login and password-reset callbacks exist for GitHub Pages, `rewind-site-preview.pages.dev`, and the deployment-preview hostname.
- Fresh direct recheck of the stable alias `https://rewind-site-preview.pages.dev/uk/home/` returned HTTP 200 and all five configured security headers: `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`. An exact-origin Supabase CORS preflight from `https://rewind-site-preview.pages.dev` returned HTTP 204. These are read-only preview checks; the actual Auth login and password-reset callbacks remain untested.
- The old `rewind-letterboxd.antonlistvat47.workers.dev` address does not resolve; it is not the current Pages project. No Auth/CORS setting, production service, database, or user content was changed during this check. Guest rendering, CORS preflight, callback allow-list presence, and headers are accepted for the preview only. Actual sign-in/password-reset completion, private flows, full Figma parity, final host choice, and production deployment remain open.

## All Films TMDB disclosure and Figma geometry — 28 November 2026

- Added a compact UK/EN TMDB discovery control inside the Films hero. On the default route, the panel is hidden and the browser issues no TMDB discovery request. Opening it loads the existing read-only Supabase Edge endpoint; candidates still enter a user's REWIND catalogue only through the explicit authenticated add action. TMDB page/filter links reopen the panel, while title queries retain their existing TMDB text-search flow.
- Focused Playwright test `films-tmdb-disclosure.spec.ts` passed 1/1, including lazy loading, one request on open, panel close/focus return, four deep-link parameters, same-page discovery → title-search → browser Back/Forward transitions, guest login instead of import action, a 44px mobile target, and zero horizontal overflow at 393px.
- At 1440px, the fixture measured and asserted filters y=294, first poster y=607, pagination y=2502, and footer y=2691. Combined `films-desktop-catalog-figma.spec.ts` and `films-tmdb-disclosure.spec.ts` passed 2/2. `npm run verify:build` passed TypeScript and Vite production build.
- A separate legacy runtime-only browser test did not reach its pagination assertion because it calls the configured live backend without fixture interception. The deterministic Figma catalog fixture and new focused discovery fixture both passed. No production write, Supabase change, Git push, or deployment occurred.

## Featured Lists empty production state — 28 November 2026

- Hosted schema and API follow-up confirmed migration `20261127174731_featured_list_categories` is applied, `rewind.lists.featured_category` exists, and `/api/lists/public/featured` returns HTTP 200. This closes the previously recorded schema/endpoint gate; production still has no published featured lists, so populated 9/6/6 source membership remains unverified.
- Read-only aggregate SQL against the active `REWIND` Supabase project found exactly six rows in `rewind.lists`: two each of `WATCHLIST`, `WATCHED`, and `FAVORITES`; all six are private and have no `featured_category`. There are no public or featured lists. The result contains no usernames or row-level user data.
- Fixture-backed E2E first failed because the page repeated generic empty text and retained empty categories; independent review also found a transient false empty status on landing-to-featured navigation. Results are now bound to the current feed/page/locale/navigation key. UK/EN empty-state, partial-category, transition, error/retry, and desktop/phone Figma tests pass **6/6**. `npm run verify:build` passed typecheck and Vite production build.
- Loading skeletons and API error/retry behavior retain the prior three-category rendering; a transition regression confirms the skeleton stays visible until the current feed responds. Populated-category card layout and order are unchanged. The change is local only; there were no Supabase writes, schema changes, Git push, or deployment.

## Public list publication timestamp — local implementation, 28 November 2026

- Added local migration `20261128143356_list_publication_timestamp.sql`: current public rows are backfilled from `created_at` because historical visibility transitions were not stored; a database trigger sets the timestamp on public insert, refreshes it on republish, and clears it when a list becomes private. A check constraint enforces `is_public` iff `published_at` is non-null.
- The public list detail Edge response now includes ISO `publishedAt`; the UK/EN page renders the translated relative time in a semantic `<time datetime>` element. Private list responses remain unavailable.
- The complete public-list detail Playwright spec passed 9/9, including EN and UK wording and the source `datetime`; `npm run verify:build` passed; Deno typecheck passed using the repository's `deno.json` in the official Deno container. The disposable PostgreSQL 17 + local Auth/TMDB mock rehearsal passed the complete Edge/RLS flow, including public timestamp serialization, unpublish clearing the field and hiding the list, then republishing. `git diff --check` passed (Git reports existing LF/CRLF normalization notices only).
- Local-only evidence: no hosted Supabase migration, user data, production Edge Function, Git push, or deployment was changed. The `created_at` backfill is only an estimate for lists that were public before this migration.
- This local implementation was later applied to hosted Supabase as a separate schema release; see [production list publication migration](#production-list-publication-migration--28-november-2026). Edge and Pages still require a separately reviewed release.

## Film share native-sheet fallback — local implementation, 28 November 2026

- On supported browsers, the film action sheet still invokes the native `navigator.share` flow. If that flow fails for a non-cancellation reason, the page copies its URL to the clipboard and confirms success; user cancellation keeps the sheet open without copying. Browsers without the native share API go straight to clipboard fallback, and unavailable clipboard access shows localized guidance.
- Added a fixture-backed Playwright scenario for a rejected native share sheet and successful URL copy. It passed 1/1 on local Vite; TypeScript/build verification is recorded after the change. The existing real-action-sheet scenario separately covers a successful native-share call, cancellation, and the no-native-share clipboard path.
- Local-only change: no hosted Supabase, production data, GitHub, Figma, or deployment state was changed. Physical iOS/Android share-sheet acceptance remains open.

## Supabase advisor and internal-table access recheck — 28 November 2026

- The active `rewind-api` Edge Function is ACTIVE v73 with `verify_jwt=false`, SHA-256 `59bfe9e2b2412e2fdcd15fc34dc4fad79e0e5e86d52fa6ad5ba01366dd79baf2`.
- The security advisor reports three `RLS Enabled No Policy` informational findings for `rewind.password_reset_tokens`, `rewind.refresh_sessions`, and `rewind.review_archive`, plus the existing `auth_leaked_password_protection` warning. Direct privilege checks confirm `anon` and `authenticated` have no `USAGE` on schema `rewind` and no `SELECT` on those tables; all three tables have RLS enabled. No grant or policy changes were made. Leaked-password protection remains a Supabase Free plan limitation.
- The health advisor has no findings. Performance advisor currently reports 21 unused indexes; none were dropped because the project is new and those indexes support infrequently used user/admin/reporting flows.
- This was read-only inspection. Database, Auth configuration, Edge Function, user data, GitHub, and deployments were unchanged.

## TMDB auto discovery user default — 28 November 2026

- Changed the local `/films` candidate so it opens and fetches the first page of TMDB popular movies on initial empty-query load. The visitor can close the feed; title search continues using the existing TMDB search flow. Deep links still restore the relevant TMDB filter/page state.
- The feed uses the existing read-only Supabase Edge endpoint. Guest cards link to login, and only the existing explicit authenticated Add action imports a selected movie into REWIND. No bulk import or Supabase data write occurred.
- TDD evidence: the updated Playwright test first failed at `aria-expanded` (`false`, expected `true`) before the implementation change. Review then exposed that Back/Clear after a title search left the feed closed, while local catalog pagination could reopen a manually dismissed filtered feed; isolated regressions failed before their fixes and passed afterward. The final `films-tmdb-disclosure.spec.ts` plus `films-desktop-catalog-figma.spec.ts` suite passed **4/4**. Coverage includes automatic request/render, guest login instead of Add, explicit close/focus restoration, close persistence through local pagination, TMDB deep links, title-search Back and Clear transitions, unchanged 1440px catalogue anchors, 44px mobile target and zero horizontal overflow at 393px.
- `npm run verify:build` passed TypeScript and Vite production build. Automatic page load does not move keyboard focus; only visitor-opened transitions use the existing focus/scroll behavior. The visible feed intentionally extends page height beyond the Figma source footer, while closing it restores the shorter page. This is a local-only change; no Git push, Supabase change, production write, or deployment occurred.

## Production TMDB discovery and pagination — 28 November 2026

- A fresh read-only Playwright visit to the published GitHub Pages `/en/films/` returned HTTP 200 with no JavaScript errors. The visible “Popular films on TMDB” section loaded eight candidates automatically, exposed genre/year/rating filters, and showed a separate TMDB pagination control. Guest cards offered sign-in to add a selected title.
- Clicking “Next” made a read-only discovery request and rendered eight different movies on page 2. No account, Watchlist, shared catalog, or Supabase content was changed. This verifies on-demand browse access across pages, not an exhaustive local copy of the entire TMDB database or a signed-in import.
- From production Global Search, the “Search all TMDB films” action for `Dune` opened `/en/films?q=Dune`; TMDB returned eight candidate cards on page **1/57** with no JavaScript errors. The query stays on the read-only API path until the visitor explicitly signs in and adds a chosen title.
- The matching local candidate's fixture acceptance is recorded in [TMDB auto discovery user default](#tmdb-auto-discovery-user-default--28-november-2026). Hosted Auth callbacks and real signed-in import remain separate release gates.

## Host/header and TMDB discovery accessibility recheck — 28 November 2026

- Fresh read-only `HEAD` to `https://anton5267.github.io/rewind-letterboxd/` returned HTTP 200, with no `X-Frame-Options`, CSP, `X-Content-Type-Options`, or `Referrer-Policy` headers. A later repeat had a connection reset, so this is an observed response, not a transport reliability claim.
- Fresh `HEAD` to `https://rewind-site-preview.pages.dev/` returned HTTP 200 with `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Supabase Edge CORS `OPTIONS` for `GET /api/tmdb/movies/discover` returned HTTP 204 and the exact requested `Access-Control-Allow-Origin` for both `https://anton5267.github.io` and `https://rewind-site-preview.pages.dev`.
- Local fixture E2E now runs axe WCAG 2 A/AA while the automatically loaded TMDB section is visible. The combined discovery/accessibility and desktop catalog suite passes **4/4**, including clear/back restoration, guest Login/no-Add, persistent manual close, and Figma catalog anchors. No production setting, database data, GitHub branch, or deployment changed.

## Cloudflare Pages preview — full public guest-route retest — 28 November 2026

- Against the live `https://rewind-site-preview.pages.dev` host, Playwright passed the named-control and responsive-overflow check for all 18 public UK/EN routes at 320px, 768px, and 1280px. No unnamed visible interactive controls or horizontal overflow were found.
- The same 18 routes passed the one-header/main/footer, one-H1, image-alt and link-href checks, plus the WCAG 2 A/AA axe audit with no violations. Combined live preview result: **3/3 E2E scenarios passed**.
- This validates guest routes on the current Cloudflare deployment from `master`; it does not validate unpushed local UI changes, actual sign-in/password callbacks, private actions, or canonical-host migration. No account, Supabase setting, data, GitHub branch, or deployment was changed.

## Auth fixture isolation correction — 28 November 2026

- A legacy `supabase-auth-redirects.spec.ts` suite was mistakenly run against the live Cloudflare preview. Its `/api/auth/...` mocks did not intercept the hosted build's direct Supabase Auth requests. Trace review confirmed one `signup` request for `newmemberen@example.invalid` and one `recover` request for `member@example.invalid`.
- The signup request created one unconfirmed Auth user with no sign-in. I deleted only that exact row after matching its email, creation timestamp, and null confirmation/sign-in fields. A follow-up read-only count confirmed zero rows for either fixture address. The recovery address had no Auth user; no database or application data was changed.
- The suite now intercepts all `/auth/v1/**` calls by default and supplies explicit signup/recovery fixtures where needed, so unmocked test requests fail closed even when the base URL points at a hosted build. Local legacy-auth redirects passed **11/11**; separate hosted email-action and signup-locale fixtures passed **10/10** against local Vite with a dummy publishable key. No further Auth test was run against production.
- Historical status at the time of this correction: the legacy reset-fragment and successful-PKCE fixtures failed because they did not establish the session/verifier. This was superseded later on 28 November 2026 by the synthetic fixtures and recovery-session fix documented in [Auth recovery and PKCE fixture update](#auth-recovery-and-pkce-fixture-update--28-november-2026). Real hosted callbacks remain unverified.
- The live run was not valid release evidence. Production config, Edge Functions, user data (apart from the temporary test account created and then removed), GitHub, and deployments were not changed.

## Auth recovery and PKCE fixture update — 28 November 2026

- The local hosted-auth redirect and signup-locale suites passed **13/13** with fake publishable credentials and intercepted `/auth/v1/**` calls. The recovery-fragment case now establishes a synthetic session, exercises password update, and confirms the expected Auth request. The successful PKCE case uses a JSON-serialized verifier and confirms the token exchange payload and in-app continuation.
- Reproducing the recovery flow exposed a real startup race: `ResetPassword` removed the recovery fragment before Supabase could establish a session. It now installs the URL-provided session first, clears the fragment only after setup completes, and enables password validation after the session is ready. The targeted E2E verifies the local client/UI flow against mocked Auth endpoints.
- `frontend/npm run verify:build` passed TypeScript and Vite production build. No hosted Supabase, user data, GitHub branch, Pages, or production deployment was changed.
- This is synthetic local acceptance, not proof that real hosted confirmation/recovery email callbacks work end-to-end. Those callbacks and private two-account production flows remain release gates.

## TMDB add to personal Watchlist — local candidate — 28 November 2026

- Global Films TMDB result buttons now say “Add to my Watchlist” / “Додати до мого списку перегляду”. The request imports a missing movie into the shared catalog and appends it to the initiating user's Watchlist in the same user-scoped transaction. Existing published movies skip the new-import quota; `(list_id, movie_id)` conflict handling keeps repeat selections idempotent.
- The custom-list editor keeps its previous import behavior and does not additionally mutate Watchlist. Guests still browse without writes and are directed to login from the global catalog action.
- `frontend`: `npm run verify:build` passed TypeScript and Vite production build. Deno 2.9.8 `deno check repositories/tmdb_catalog.ts http/routes/tmdb_catalog.ts` passed when run in `supabase/functions/rewind-api` so the checked-in `deno.json` import mapping was loaded. `git diff --check` passed with only the repository's CRLF normalization notices.
- Read-only production schema inspection confirmed `lists` and `list_items` have RLS enabled; the `rewind_edge_app` role has the required SELECT access plus column-level INSERT on `list_items.list_id`, `movie_id`, and `position`; the existing `list_items_list_id_movie_id_key` constraint supports the idempotent insert. This checks compatibility only, not runtime writes.
- The focused Playwright suite `films-tmdb-disclosure.spec.ts` passed **4/4** on a separate local Vite server with Supabase Auth disabled and API fixtures. Its authenticated UI case confirms the selected TMDB ID is sent with `addToWatchlist: true` and the user is navigated to the canonical REWIND film page. **Superseded by the next 28 November section:** a later PostgreSQL 17 Edge rehearsal covers the transaction, rollback, idempotency, and quota. Hosted signed-in behavior remains unverified. No schema/migration, hosted Supabase data, GitHub, Pages, or production deployment changed at this checkpoint.

## TMDB Watchlist transaction and moderation response regression — 28 November 2026

- `pwsh -NoProfile -File scripts/verify-supabase-review-rls.ps1` passed against an isolated Docker PostgreSQL 17 database with local Auth/TMDB mocks. The rehearsal applied the local application migrations; only Supabase infrastructure migrations for scheduled `pg_cron`/Vault refresh and moving `pg_net` were excluded because those services are not present in the disposable image. Supabase Storage's bucket metadata was represented by a local fixture table. Containers and the temporary Auth mock are removed by the script.
- Authenticated TMDB import now has PostgreSQL-backed evidence for: new movie + metadata + import quota + Watchlist in one transaction; repeated add idempotency; adding an already published movie without another quota row; and full rollback if Watchlist is missing. Fixture writes were cleaned up before the broader HTTP checks. No hosted Supabase, production content, or account was touched.
- The full local Edge/RLS HTTP rehearsal completed its remaining global search, profile, moderation, notifications, messaging, journal, catalog, and privilege checks. It exposed a separate admin review hide/unhide 500: the response mapper requires like/comment counts, but the post-update SELECT omitted them. `admin_moderation.ts` now selects both counts. The same PostgreSQL-backed flow passed after the fix.
- Frontend Playwright fixture coverage remains 4/4, including authenticated add request and canonical movie-page redirect. This local rehearsal does not establish real hosted Auth callback behavior or production account acceptance.

## All Films direct Figma source recheck — 28 November 2026

- The connected Figma MCP successfully reopened READY desktop full catalogue `1480:4797` (1440×2956) and mobile full catalogue `1480:9187` (393×1215). The direct source screenshots match the existing local desktop source-art capture and its 36-poster order.
- REWIND's API-backed catalog is dynamic; its current records/posters do not need to copy Figma's static sample data. The local candidate automatically loads a public, read-only TMDB discovery page with query/filter/pagination support. Only the visitor's explicit signed-in Add action imports a TMDB movie into the shared REWIND catalog and their Watchlist.
- `films-tmdb-disclosure.spec.ts` and `films-desktop-catalog-figma.spec.ts` passed **5/5** together. `npm run verify:build` passed TypeScript and Vite production build. These are local fixtures/build checks, not a hosted signed-in transaction or a production deployment; no hosted Supabase, Figma, GitHub or production content changed.
- A follow-up review run passed **8/8** across `films-tmdb-disclosure.spec.ts` and `public-lists-featured-empty-state.spec.ts`. It covers browser Back/Forward and clearing a title query, keeping a closed TMDB panel closed during local-catalog pagination, delayed Featured loading, and error/retry without a premature empty announcement. These are local API fixtures; they do not prove hosted TMDB/Auth behavior.
- This closes the source comparison for the Films full-catalogue frames only. Whole-site READY/DRAFT visual acceptance, real auth/email callbacks, private two-account flows and final host selection remain open.

## GitHub Pages accessibility and responsive recheck — 28 November 2026

- Against the canonical `https://anton5267.github.io/rewind-letterboxd/` site, three read-only Playwright scenarios passed for 18 public UK/EN routes: named interactive controls and no overflow at 320/768/1280px; keyboard reachability on the primary routes; and one main/header/footer, one H1, image alternatives, and valid link targets. The WCAG 2 A/AA axe audit passed for all 18 routes. Combined result: **4/4 E2E scenarios passed**.
- The known security-header scenario was deliberately excluded from this run; GitHub Pages does not return the required response headers, as recorded in the host/header check above. Guest-route checks do not establish real Auth callbacks, private actions, local unpushed UI, or complete Figma parity. No account, Supabase setting/data, GitHub branch, or deployment was changed.

## GitHub Pages public catalog and person flow — 28 November 2026

- The live read-only Playwright smoke passed **1/1** for the canonical GitHub Pages site. It verified sitemap and robots routes, UK/EN home, year/rating/genre filters, a film detail page and its credits, global search for a film and a person, actor filmography, and guest redirection from Profile/Messages to Login. All requests/actions in this scenario were reads; no account, production content, or Supabase data was changed.
- Updated the smoke to match the current UX: the desktop Figma catalog intentionally hides its inline title input, so free-text titles are searched through Global Search; cast selection now targets a person route of type `actor` instead of assuming the first credit is an actor. This corrects stale test assumptions, not production application code.

## Local Search, motion, and Figma acceptance — 28 November 2026

- The combined local Playwright suites `global-search-alignment.spec.ts`, `global-search-responsive.spec.ts`, `motion-surfaces.spec.ts`, `search-controls.spec.ts`, and `home-guest-hero-figma.spec.ts` passed **44/44** on a local Vite server. Coverage includes UK/EN global search, responsive READY result layouts, keyboard navigation, loading/error/retry states, filters and URL normalization, reduced-motion interactions, and guest Home.
- Updated `search-controls.spec.ts` to provide deterministic movie/genre/TMDB fixtures for the local Supabase-first frontend. Its film query/year, poster-rail, invalid-page, and valid-page cases no longer depend on an unavailable Spring API at `localhost:8081`. The test run made no backend or production writes.

## Dune member review composer — Figma follow-up — 28 November 2026

- Compared READY desktop frame `61:244` with the signed-in local detail page. The source frame does not show a permanently expanded review textarea, so the member composer now opens only after the “Review” action; existing-review edit remains directly open. The action focuses the textarea, and a new draft resets when the account or film changes or publish/delete succeeds.
- `movie-details-dune-layout.spec.ts` and `review-reply-preference.spec.ts` passed **6/6** with hosted-auth fixtures. `movie-my-review-retry-focus.spec.ts` passed **6/6** in legacy-auth fixture mode, including keyboard focus recovery, preserving a manual Tab during delayed retry, and rejecting whitespace-only reviews. No live account or hosted data was used.
- This closes one specific desktop detail-state mismatch only. Whole-site Figma parity, hosted Auth callbacks, private two-account flows, and final release/host acceptance remain open. The candidate is local and has not been deployed.

## All Films Figma poster fixtures — 28 November 2026

- Exported all 36 poster assets from READY desktop catalogue frame `1480:4797` in Figma file `BDO9GO1oscOeUTcu4VXVKA`; source-size exports are 174×260. A contact sheet verified the image sequence against the frame. Test-only files live under `frontend/tests/e2e/fixtures/films-catalog-figma/` with a title-to-order manifest.
- `films-desktop-catalog-figma.spec.ts` now checks the exact ordered 36 film titles and waits until all 36 poster images load at the source width. The first RED run failed because the fixture still contained generic `Catalog fixture N` titles; after adding the source-backed movie and image fixtures, the focused Playwright scenario passed **1/1**.
- `npm run verify:build` passed TypeScript and Vite production build; `git diff --check` passed. GitHub Actions push run `46176786478` and pull-request run `46176789959` both completed successfully for commit `1dd3b93abec64b7af2064065d20b94e4a7861a41`. PR #48 remains open as a draft. The PNGs are only read by the test route and are excluded from production frontend assets. No Figma design, production data, Supabase, GitHub Pages, or production deployment was changed.

## Email-change local Auth fixture recheck — 28 November 2026

- On the correctly configured isolated local Vite server (`VITE_SUPABASE_AUTH_ENABLED=true`, fixture-only publishable key), `profile-email-change.spec.ts` and `supabase-email-action.spec.ts` passed **10/10**. This covers the UK/EN settings UI, confirmation-only email request, intermediate/final email-change callbacks, signup confirmation, and password recovery; every Auth/API request was intercepted by Playwright.
- An initial run against the already-running auth-disabled Vite server failed six cases before the expected authenticated state. Process inspection confirmed that server had no Auth-enabled fixture configuration. Re-running on a separate isolated auth-enabled port passed all ten cases. The failure was test-environment mode mismatch, not a product-code regression.
- These are local synthetic fixtures only. They do not verify real hosted email delivery, callback allow-list behavior, or production email change. No hosted account, Supabase data/configuration, GitHub Pages, or production deployment was changed.

## Journal Awards Figma main-cover artwork — 28 November 2026

- Reopened READY Figma frame `604:967` and downloaded five rendered cover layers directly through the connected Figma MCP. Source-order exports are 515×296, 444×407, 444×407, 442×408, and 442×408. The files and title mapping are in `frontend/tests/e2e/fixtures/journal-awards-figma/`.
- Added a fixture-backed regression that checks all five Awards titles and cover URLs in source order, scrolls each lazy-loaded cover into view, and confirms all five images load at their Figma export dimensions. The initial RED check confirmed the existing media-free feed fixture returned zero cover images; `journal-design-flow.spec.ts` then passed **9/9** with the exact source exports.
- The five main covers and separate right-side stacks now have fixture-backed support: the candidate Journal API/Admin contract carries up to three `posterImages` per article, and the Awards feed renders those images independently of the main cover. This supersedes the older note that the Journal API had no stack field. The local `journal-design-flow.spec.ts` suite verifies source art and rendering; the live published Awards feed remains empty, so hosted content parity is unverified. No sample article data was added. GitHub push run `46178586258` and PR run `46178591006` both completed successfully for commit `f8775dd16f58f9c999fe6065773c983a784a5580`. Follow-up documentation commit `889494031b85b6bb6ab6665a576845683504ab9e` also passed both GitHub Actions push run `46178978992` and PR run `46178984040`. PR #48 remains a draft and production was not deployed. No production assets, Figma source, Supabase data, or published site changed.

## Cloudflare Pages live API origin check — 28 November 2026

- Read-only `GET /movies/search` against the hosted Edge API returned **200** with six catalogue records when sent from `https://rewind-site-preview.pages.dev`, the stable Cloudflare Pages alias. The same request with `Origin: https://codex-motion-system.rewind-site-preview.pages.dev` returned **403 `Origin is not allowed`**. The current exact-origin policy includes the stable alias but not branch-specific Pages previews; no wildcard or new production origin was added.
- The earlier `home-live-catalog.spec.ts` smoke did not establish signed-in behavior: it mocked `/api/users/me`, while `AuthContext` determines sign-in from Supabase Auth. Its branch-preview run also could not load the live API because that origin is intentionally outside the allowlist. A synthetic Auth fixture needs isolated API routing before this can be treated as a valid member-home acceptance. No production user, data, or setting was changed.
- The branch-preview asset and stable alias remain distinct builds. A candidate release must still be accepted on the stable alias after it receives the approved build; the branch-preview 403 alone does not show that the stable production origin is broken.

## TMDB movie 36 official search confirmation — 28 November 2026

- Queried the app's public TMDB-backed search endpoint from the approved stable Cloudflare origin with the exact title and year. The response returned TMDB ID `1147411`, title `Miraculous World: Tokyo, Stellar Force`, and release date `2025-12-07`, matching REWIND movie #36. This is provider-search evidence; prior third-party-only candidate evidence has been superseded.
- A read-only Supabase query for `id = 36 OR tmdb_id = 1147411` still returns only #36 with `tmdb_id = NULL`; no production record currently uses candidate ID `1147411`.
- Added `36,1147411` to `docs/project/TMDB_VERIFIED_CROSSWALK.csv`. Updated the structural verifier to require all IDs 1–50 and enforce the confirmed mapping for movie #36. The verifier first failed as expected at 49 rows, then passed with 50 rows and unique IDs. No production SQL, Admin sync, migration, or import was run. The eventual production update remains a controlled Admin-sync step after UX/release gates.

## Auth registration mobile Figma follow-up and stable geometry checks — 28 November 2026

- Compared READY mobile registration frame `944:1828` (393×852) with the local form. The account prompt's text was 13px too low because its 44px login hit target centered the label vertically. The prompt now aligns with the Figma y=650 anchor while the link retains its 44px target; success-state messaging is unaffected.
- Added a geometry regression that separately checks prompt text, link text and hit target. `auth-responsive.spec.ts` plus `auth-figma-geometry.spec.ts` passed **5/5**; the geometry suite passed **6/6** across three repeated runs. `npm run verify:build` and `git diff --check` passed.
- Stabilized existing Figma geometry checks by waiting for web fonts, finite entry transitions and two layout frames before measuring. This removed intermittent false 8px overflow/position failures without changing page dimensions.
- Pushed commits `579de80` and `bb5b876` to `codex/motion-system`. For `bb5b876350f1450d4ee7314cea68762b8c5f6b53`, GitHub verify and isolated Supabase migration replay succeeded in both push and pull-request workflows (`46192833061`, `46192838337`); Cloudflare Pages generated branch preview `https://codex-motion-system.rewind-site-preview.pages.dev`. Supabase Preview was skipped because Supabase branches are disabled for this repository. GitHub Pages, hosted Edge, production Auth settings and user data were not changed. PR #48 remains a draft; the branch preview is not production acceptance.
- Read-only browser check of the deployed branch preview `/en/register` returned HTTP 200 at 393×852. After font/layout settling, account prompt text was y=650, login link hit target 44px, document width 393px, and page errors/overflow were 0. `/api/*` and `/auth/v1/*` calls were mocked as unauthenticated; no form submission or write request occurred. This confirms preview rendering only, not hosted Auth delivery/callbacks.

## Production Supabase Auth URL and SMTP configuration review — 28 November 2026

- Read-only inspection of the hosted production dashboard confirms the Site URL is the canonical GitHub Pages origin. The redirect allowlist has 12 exact URLs: UK/EN login and password-reset routes for GitHub Pages, plus those routes for two Cloudflare Pages domains. No branch-specific Codex preview URL is allowlisted. Signup is enabled, Email provider is enabled, email confirmation is required, anonymous sign-ins/manual linking are disabled.
- Custom SMTP is enabled at `smtp.gmail.com:587`. The sender identity and SMTP username are not recorded here; the password remained masked. Supabase displays a warning that this provider is oriented to personal rather than transactional use and deliverability may be affected. The dashboard's email/hour value was redacted in the browser accessibility output, so no exact production email quota is asserted.
- Hosted signup and reset subjects contain UK/EN copy; the reset subject selects locale from the requested reset redirect. No settings were edited, no SMTP credentials were viewed, and no email was sent. These checks confirm configuration presence, not mailbox arrival, spam placement, end-to-end callback behavior, or email-change delivery.
- The live signup-confirmation body routes signup tokens to the GitHub Pages `email-action` fragment handler with `token_hash`, matching the repository's `supabase/templates/confirmation.html`. The production Site URL matches this link base. The URL/subject are aligned; live link consumption remains unverified.
- Real hosted confirmation/recovery/email-change acceptance remains open and requires a controlled QA inbox. Consider a transactional SMTP provider if the owner needs stronger deliverability at public scale. Supabase's current [custom SMTP guidance](https://supabase.com/docs/guides/auth/auth-smtp) says the built-in mail service is best-effort and recommends custom SMTP for production; the project already has custom SMTP, but its dashboard warning still applies to the configured Gmail service.

## Frontend dependency audit — 28 November 2026

- Ran `npm audit --omit=dev --audit-level=low` and full `npm audit --audit-level=low` from `frontend/` against the checked-in lockfile. Both reported **0 vulnerabilities**; the commands made no dependency or lockfile changes. This covers the npm frontend dependency tree, not Supabase/Deno imports or the separate Spring/MySQL application.

## History

- [Consolidated 2026 evidence](../archive/RELEASE_EVIDENCE_2026.md).
- [November release details](../archive/RELEASE_EVIDENCE_2026_11.md).
- [Preserved published variants](../archive/PUBLISHED_DOC_VARIANTS_2026.md).

## Targeted candidate E2E and full-suite environment — 28 November 2026

- On the current `codex/motion-system` worktree, `npm run verify:build` passed (TypeScript and Vite production build). With a test-only Supabase publishable key, the real project's allowed origin, and Playwright interception of every `/auth/v1/*` request, the focused About/Figma, TMDB discovery/import fixture, and motion suites passed **9/9**. This confirms local candidate behavior only; the Auth fixture did not contact hosted Supabase or write user data.
- The repository-wide frontend E2E command enumerates **885 tests**, including API mutation and integration scenarios that require a Spring API on `127.0.0.1:8081` plus isolated disposable test data. This environment has no local API or database, so the broad run was stopped after its first 20 cases and is not a full-suite result. No production endpoint or account was used for writes.
- The `static app sends baseline browser security headers` assertion expects hosting headers, while the Vite development server does not emulate a deployed host. This local-dev assertion is not evidence that GitHub Pages has the headers; production GitHub Pages still lacks them as recorded in the host acceptance above.
- GitHub Actions check-runs for candidate `e870c747de8581a4ba18f8f39c8e74d029a100f0` were rechecked: `verify`, isolated Supabase migration replay, and Cloudflare Pages all succeeded; Supabase Preview was skipped because repository Supabase branches are disabled. PR #48 remains open as draft. No production deployment, Supabase setting, or hosted data changed.
- After the documentation-only candidate update deployed, `tests/e2e/accessibility.spec.ts` passed **5/5** against `https://codex-motion-system.rewind-site-preview.pages.dev`, including configured CSP/frame/nosniff/referrer headers, keyboard access, named controls, mobile widths, landmarks and image alternatives, and WCAG 2 A/AA axe checks. This is public guest-preview acceptance only; it does not verify hosted Auth callbacks, CORS-dependent signed-in API flows, private user actions, or production hosting.

## Admin Edit List centered identity and full navigation dock — 28 November 2026

- Revisited READY frame `1344:6018`. Added a route-scoped desktop hero for `view=list-detail`: avatar 272×277 at x=584/y=292, dock 746×96 at x=354/y=772, all 12 current destinations visible and named, heading y=1074, and editor card x=120/y=1218 at 1200×1019. Admin Activity, Moderation, and Settings follow the six core destinations; other links remain available after them. Styles are limited to widths >=1200px; the existing mobile presentation remains in place.
- TDD: the new geometry assertion first failed on the existing left-aligned 80px avatar (x=120 vs expected x=584). After implementation, `E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test tests/e2e/admin-list-detail-figma.spec.ts --grep "Admin list editor matches Figma" --reporter=line` passed **1/1**. The flow covers the regular and reported list editor, moderation actions, poster geometry, save/error behavior, and mobile no-overflow.
- `frontend/npm run verify:build` passed TypeScript and the Vite production build. A fresh fixture-backed screenshot is at `artifacts/visual-audit-20261126/admin-list-moderation/edit-list-en-desktop-1440.png`; the avatar/list/account artwork shown there is test fixture content, not hosted user data.
- GitHub CI run `46197589643` passed the complete `verify` job and isolated Supabase migration replay for commit `fa2a5a144b95da29ae858291e7d7e80b24455681`. This remains a candidate on PR #48; production deployment is not included. Figma, Supabase settings/data, production Pages, and production Edge were not changed. Full Figma and release acceptance remain open.

## James Cameron READY source artwork fixtures — 28 November 2026

- Exported original Figma artwork from READY frame `547:904`: the portrait and 15 unique posters used in both filmography sections. Stored these solely in `frontend/tests/e2e/fixtures/james-cameron-figma/` with a README mapping filenames to frame nodes. No fixture image is referenced by app runtime or copied into production catalog data.
- Updated `director-ready-figma.spec.ts` to map the source poster order into fixture-backed API responses and verify each poster/portrait request uses the PNG artwork. The original generic SVG image route failed this assertion first; serving the exact Figma assets made it pass.
- Direct screenshot inspection found the original portrait was center-cropped with its forehead cut. Added director avatar `object-position: center 25%`, confirmed the face crop visually, and pinned the computed value in the same E2E.
- Seven relevant person specs passed **16/16**; they cover READY director/person frames, biography expand/collapse, career roles, responsive filmography, delayed related requests, and writer-route links. Geometry stayed within 1px of the source and horizontal overflow was 0. `npm run verify:build` passed TypeScript and Vite build.
- This accepts local fixture art and a portrait crop improvement. Production portrait/poster data remains API-driven and was not inspected or changed. No Supabase, Figma source, GitHub deployment, or production state changed.

Mobile follow-up baseline, 29 Nov: the initial focused desktop/mobile test confirmed that the Figma viewport `731:1085` is 393×1601 and clips scrolling content; full document height is not comparable. Hero (499.28px), first heading (y542.28), and first grid (y581.88) match the source within 1px; overflow is zero. At this checkpoint the Writer heading was y1000.88 versus Figma y1058 because the page correctly omitted controls when there were no extra films. The later 57px spacing correction supersedes that observation; see `James Cameron mobile filmography spacing — 29 November 2026` below. Screenshot: `artifacts/visual-audit-20261125/people/james-cameron-uk-mobile-393.png`.

Figma prototype read-back, 29 Nov: controls `736:1101` (Director) and `736:1104` (Writer) have `ON_PRESS → CHANGE_TO` the button's component state `664:1256`; neither has a destination frame or route. The READY screenshot shows the controls, but the prototype supplies no action beyond pressed-state feedback. Current API filmography contains 11 directed and 12 written films, which fit in the app's first 12-card view; the app omits the no-op controls and now uses the spacing correction recorded in `James Cameron mobile filmography spacing — 29 November 2026` to align the Writer section with Figma.

## PR #48 Cloudflare branch-preview accessibility acceptance — 29 November 2026

- GitHub check `Cloudflare Pages` deployed commit `be2ea9b340fd65117a384ea1c69973be5c07a695` to [the `codex-motion-system` branch preview](https://codex-motion-system.rewind-site-preview.pages.dev/).
- Ran `E2E_BASE_URL=https://codex-motion-system.rewind-site-preview.pages.dev npm exec playwright test tests/e2e/accessibility.spec.ts -- --reporter=line` from `frontend/`: **5/5 passed** in 43.2s. Scope covers public UK/EN routes, 18 route checks, named controls/mobile layout, Cloudflare security response headers, keyboard access, landmarks/image alternatives, and WCAG 2 A/AA axe audit.
- This is guest/public preview evidence for the exact candidate commit. It does not establish real email delivery, Auth callbacks, two-account private-data isolation, or production deployment. No account sign-in, content write, Supabase mutation, or production deployment occurred.

## Live TMDB discovery and account import behavior — 29 November 2026

- This section preserves the earlier pre-v74 TMDB checkpoint. Its observations about discovery remain useful, while production API version and branch-preview CORS status were subsequently updated as recorded in `PLAN.md` and the hosting/Auth evidence above. The candidate import limitation remains current because PR #48 is still undeployed.
- Read-only browser check of the published GitHub Pages site `/uk/films/` confirmed the live TMDB discovery API returned **200**, eight Ukrainian movie candidates, and `totalResults: 20001`; all eight titles rendered and guest cards linked to sign-in. No browser console errors occurred.
- At that checkpoint production `rewind-api` was version **73** (SHA-256 `59bfe9e2b2412e2fdcd15fc34dc4fad79e0e5e86d52fa6ad5ba01366dd79baf2`) and matched `master`. Its deployed TMDB import route did not accept `addToWatchlist`; thus personal Watchlist import was unavailable in that version. PR #48 adds the explicit signed-in action and transaction that reuses/imports a catalogue film and inserts it idempotently into that user's Watchlist. New catalogue imports have a five-per-user-per-UTC-day limit. The candidate has passed GitHub verification and isolated migration replay but is not merged or deployed.
- Historical checkpoint before production `rewind-api` v74: the branch preview failed CORS preflight while production v73 did not allow its exact origin. The origin was subsequently added to the allowlist and v74 deployed; the later live check recorded in `PLAN.md` confirmed catalogue, genres, and TMDB responses all returned 200 from the branch preview. Supabase Preview remains unconfigured for this PR. The original failure is retained here as history, not current status.
- Ran `scripts/verify-supabase-review-rls.ps1` against disposable PostgreSQL 17 and local Auth/TMDB mocks. The live Edge candidate completed new-film import + Watchlist insert, idempotent repeat, existing-catalogue inclusion without quota, and rollback if Watchlist is unavailable; remaining isolation, messaging, social, moderation, catalogue, and Data API denial assertions passed. `docker ps` was empty afterward, confirming cleanup. No hosted Supabase or real account was used.

## Admin announcement candidate — 29 November 2026

- Replaced the disabled Admin Activity campaign actions with a bilingual in-app announcement composer, active-account audience count, browser confirmation, duplicate-submit lock, and localized delivery receipt. The user inbox renders UK/EN campaign copy and keeps the existing read/unread flow; Admin Notifications can filter announcement deliveries.
- Added an idempotency key, strict field limits, transactional campaign + delivery inserts, and an audit event containing kind/count only. Email/push/external delivery is not implemented. No announcement was sent.
- Added private campaign schema/RLS/grants, an isolated migration assertion step in CI, and one route contract test. Local frontend production build passed. Focused Deno check passed for the changed API/parser/repository and the handler test file. Full `index.ts` typecheck without the repo Deno config produced unrelated missing import-map and existing repository diagnostics; using the function config, changed files typecheck.
- GitHub Actions run [46210310504](https://github.com/anton5267/rewind-letterboxd/actions/runs/46210310504) passed on head `2ae948e5adcf93bd6b8a296bc6d4ac2f5a2c5779`: the full Edge test suite (including the bilingual announcement route contract), frontend typecheck/build, and clean isolated Supabase migration replay with the new RLS/grant assertions.
- Read-only Cloudflare branch-preview checks returned HTTP 200 for `/`, `/uk/admin/`, and `/uk/notifications/`. The Pages JS bundle contains the composer, idempotent retry key, and audience-count endpoint call. These checks confirm static frontend delivery only; the PR Edge Function and migration are not deployed to the preview's backing production Supabase, and Supabase Preview is not configured for this PR. Do not send a campaign until an isolated Edge+Postgres preview is available.
- The isolated authenticated API+PostgreSQL flow is covered by `scripts/verify-supabase-review-rls.ps1`; it uses disposable PostgreSQL 17 and local Auth/TMDB mocks, with dedicated owner/actor/admin fixtures. It checks active-only audience targeting, role denials, transactional campaign/delivery/audit persistence, same-key idempotent retry, conflicting-key 409, and localized inbox content. The focused composer/inbox browser scenarios are also recorded as passing in `PLAN.md` under isolated acceptance.
- On candidate head `8a8cddb1442d5f071374db2d70159325c0b96159`, GitHub Actions run [46225579468](https://github.com/anton5267/rewind-letterboxd/actions/runs/46225579468) completed the `verify` job successfully, including the isolated Edge + PostgreSQL integration step.
- Hosted private Admin acceptance still needs an authenticated session on the PR preview; its unauthenticated route redirects to Home. Production database, Edge Function, Pages, and user notifications remain unchanged. No real campaign was sent.

## Cloudflare preview live Supabase CORS and Auth allowlist — 29 November 2026

- Read-only check from the exact PR-preview origin `https://codex-motion-system.rewind-site-preview.pages.dev` against production Supabase Edge Function `rewind-api` (active v74): the OPTIONS preflight for public TMDB discovery returned **204** and echoed the exact origin in `Access-Control-Allow-Origin`; GET `/api/tmdb/movies/discover?language=en&page=1` returned **200**, JSON page shape, and **8** films. No authentication token was used and no database write was requested.
- The same public Pages URL returned **200** with all five expected response headers: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy.
- In Supabase Auth → URL Configuration, all four previously approved callbacks were present for that exact host: UK/EN `/login/` and `/reset-password/`. The allowlist contained 16 entries; Site URL remained `https://anton5267.github.io/rewind-letterboxd/`.
- This verifies public CORS/discovery and the Auth redirect allowlist configuration only. It does not verify a real invite/confirmation/recovery email round trip, private signed-in APIs, or authenticated Admin actions. No email was sent; no hosted setting or production data changed in this recheck.

## Admin Films responsive acceptance — 29 November 2026

- `admin-movies-figma-review.spec.ts` passed **1/1**, preserving desktop Figma catalog/editor anchors and checking EN catalog/editor and UK catalog at 320, 393, 768, 1024 and 1440px with no horizontal overflow.
- Fixed mobile editor flow: admin dashboard CSS had kept the editor absolutely positioned, allowing the site footer to overlap the open form. It now participates in document flow at phone widths. Closed details panels no longer reveal their contents; compact poster columns stay aligned; long Ukrainian status labels wrap inside tablet cards.
- Evidence screenshots are in `artifacts/visual-audit-20261125/admin-movies/`. Commit `4ea3afb` deployed successfully to the Cloudflare PR Preview; this UI-only candidate used fixture data and did not change hosted Supabase, production Pages, or user records.

## PR #48 Cloudflare preview accessibility recheck — 29 November 2026

- Latest candidate `4254d21f03b613af8292d4f6b64bae6ed764769f` deployed successfully to the Cloudflare branch preview: https://codex-motion-system.rewind-site-preview.pages.dev/.
- Re-ran `E2E_BASE_URL=https://codex-motion-system.rewind-site-preview.pages.dev npm exec playwright test tests/e2e/accessibility.spec.ts -- --reporter=line` from `frontend/`: **5/5 passed** in 46.5s. This is public/guest acceptance across 18 UK/EN routes, names and mobile layout, host security headers, keyboard access, landmarks/alternatives, and axe WCAG 2 A/AA.
- GitHub CI `verify` and isolated `supabase-migration-replay` succeeded on the exact head (runs [46225155529](https://github.com/anton5267/rewind-letterboxd/actions/runs/46225155529) and [46225151381](https://github.com/anton5267/rewind-letterboxd/actions/runs/46225151381)). Supabase Preview remains skipped because the PR has no Supabase database branch.
- An attempted Admin Films E2E against this preview redirected `/en/admin` to the guest Home page because no admin session exists in the preview browser. Local API-backed Admin Films E2E passed 1/1 on the same code. Hosted authenticated Admin acceptance remains open; no user account or production data was used.

## PR #48 release candidate recheck — 29 November 2026

- Latest code candidate `155849c` fixed watched-film count localization and passed the full Films Discovery E2E **3/3** against Cloudflare branch preview. Subsequent commits `947082b` and `5c855ef` only update the parity/release evidence documents.
- GitHub Actions run [46228128164](https://github.com/anton5267/rewind-letterboxd/actions/runs/46228128164) passed `verify` and `supabase-migration-replay` on docs-only HEAD `5c855ef`; its Cloudflare Pages deployment succeeded. Supabase Preview is skipped because there is no Supabase branch attached to this PR.
- The latest branch preview accessibility run passed **5/5**: public UK/EN routes and mobile layout, response headers, keyboard access, landmarks/image alternatives, and WCAG 2 A/AA axe audit. The candidate remains in PR preview; production Pages and hosted Supabase data/functions were not changed.

## Hosted-Auth message, notification, and profile fixture recheck — 29 November 2026

- Updated the message and notification E2E harnesses to sign in through the existing hosted-Supabase Auth fixture before visiting private routes. These tests mock `/api/*` and use fixture-only identity; they do not contact a real user account or write hosted data.
- The notification unread-count retry test now sets its failure threshold from the observed initial request count. Both the header and notifications page can request the count during initial render, so a fixed failure count made the test nondeterministic and could allow the first Retry to succeed unexpectedly.
- Rechecked the relevant Auth-enabled isolated Vite suites: email-change/signup/recovery **10/10**, profile-media/list-comments **17/17**, message/notification **30/30**. `frontend/npm run verify:build` passed TypeScript and the Vite production build.
- No production Pages, Edge Function, Supabase settings, schema, or user data changed. This validates fixture-backed UI/API behavior only; real hosted email callbacks and private-user acceptance remain open.

## Cloudflare preview private-E2E isolation finding — 29 November 2026

- Attempted the 57-case private profile/email/list-comment/message/notification fixture suite against the Cloudflare branch preview after its successful deployment. Stopped the run after the first six cases showed the local fixture harness was not intercepting this hosted build's API URL. The preview's API base is prefixed as `...supabase.co/functions/v1/rewind-api/api`; affected fixtures match only root-relative `/api/...` paths. Login therefore failed while fetching the REWIND profile, and a guest list case saw the live API's response instead of its fixture.
- The failed checks performed only Auth fixture interception and API reads before failure; no content write, account write, or production configuration change occurred. These results are diagnostic only and are not hosted acceptance evidence.
- Do not rerun private fixture suites against this preview while its backend points at production Supabase. Configure an isolated Supabase Preview branch/API and matching Auth callback allowlist first, or run the suites locally with the API fixture base. Public guest accessibility acceptance remains separately recorded above.

## PR #48 preview recheck after fixture isolation finding — 29 November 2026

- Latest documentation-only commit `a880f5d` deployed successfully to the Cloudflare branch preview. Re-ran `tests/e2e/accessibility.spec.ts` against that exact preview: **5/5 passed** (18 UK/EN public routes, named controls/mobile layout, security headers, keyboard, landmarks/image alternatives, WCAG 2 A/AA axe audit).
- GitHub Actions run `46230676033` passed the full `verify` job and isolated Supabase migration replay. Supabase Preview remains skipped because no separate database branch is configured. Private E2E isolation findings are recorded in the section immediately above; this guest accessibility acceptance does not cover signed-in data flows or real email callbacks. Production remains unchanged.

## Hosted preview private-UI fixture acceptance — 29 November 2026

- After the preview isolation diagnosis, corrected the Playwright fixtures to recognize the app API path inside both root-relative `/api/...` and Supabase Edge-prefixed `.../functions/v1/rewind-api/api/...` URLs. Auth and API calls, including every write request, are intercepted by test fixtures; this validates the deployed frontend build and routes without exercising production data.
- Against `https://codex-motion-system.rewind-site-preview.pages.dev/`, the focused profile/email, list comments, messages, notifications, and Auth callback UI suites passed **57/57**. The suite covers synthetic email confirmation/recovery, synthetic account switching, upload/comment/message/notification writes, retries, and focus behavior. No hosted account email was sent and no production write occurred.
- Local `npm run verify:build` passed TypeScript and Vite production build. The test-harness changes are committed on PR #48; production Pages, Supabase Edge, and database were not deployed or modified.
- This is hosted static-frontend plus mocked Auth/API acceptance, not real hosted Auth/email delivery or live two-account persistence. Those acceptance checks remain distinct.

## Production Cloudflare origin CORS and Auth callback recheck — 29 November 2026

- Read-only Supabase production Auth URL Configuration confirms `Site URL` remains `https://anton5267.github.io/rewind-letterboxd/` and the exact Cloudflare stable Pages origin has all four callbacks: UK/EN login and UK/EN reset-password. The GitHub Pages, security-preview, stable Cloudflare Pages, and current PR branch-preview callback groups are present (16 redirect URLs total). No Auth setting was changed.
- Read-only CORS preflights to production `rewind-api` for `https://rewind-site-preview.pages.dev`, `https://codex-motion-system.rewind-site-preview.pages.dev`, and `https://anton5267.github.io` each returned **204** with the matching exact `Access-Control-Allow-Origin`; allowed methods and headers include the expected GET/auth/apikey requests. No wildcard origin was introduced.
- This clears the Cloudflare stable origin's static CORS/callback configuration check. It does not complete real email delivery, Auth confirmation/recovery round trips, live signed-in persistence, canonical host switch, or post-deploy acceptance.
- Re-run after deployment of exact PR head `738e67d`: the same focused hosted-preview suite passed **57/57** again. GitHub verify and isolated migration replay both passed on this head; Cloudflare Pages branch preview deployed successfully. Supabase Preview stayed skipped because no DB branch exists.

## James Cameron mobile filmography spacing — 29 November 2026

- The READY mobile Figma frame `731:1085` places the writer heading at y=1058px. With 11 director and 12 writer films, the product correctly omits each “show all films” button because there are no hidden cards, but that left the writer section 57px too high.
- Added 57px of mobile bottom spacing to the compact primary director filmography only when it has 1–12 films and is loaded successfully. This preserves the no-dead-end-button behavior while matching the next section's source position.
- Updated `director-ready-figma.spec.ts` to require the button remain absent and the writer heading to match y=1058 within 1px. Baseline failed at y=1000.875 (57.125px offset); after the fix it passed at y=1057.875. The focused Playwright test passed **1/1**, `npm run verify:build` passed TypeScript and Vite build, and `git diff --check` passed.
- Re-ran that same geometry test against the deployed branch preview `https://codex-motion-system.rewind-site-preview.pages.dev/`: **1/1 passed** at y=1057.875. Updated its API fixture matcher to intercept both root `/api/...` and the Supabase Edge-prefixed `/functions/v1/rewind-api/api/...` path, so fixture data is used and no production API write occurs.
- Supabase redirect allowlist was checked at the same time: the four approved callbacks for `codex-motion-system.rewind-site-preview.pages.dev` were already present among 16 exact redirect URLs, and the GitHub Pages Site URL was unchanged. No Supabase setting was edited and no production deployment occurred.

## Admin Films tablet footer overlap fix — 29 November 2026

- At 768px and 1024px, opening the movie editor positioned its ancestor absolutely, removing the editor from document flow. The page footer then overlapped the open form. Desktop Figma positioning is needed only from 1200px upward.
- Scoped the Figma-specific `.sectionHeader` and editor positioning to `min-width: 1200px`. Added an E2E assertion that the footer begins below the open editor at 768px, 1024px, and 1440px; the existing scenario also checks 320px and 393px overflow.
- The focused Playwright scenario passed **1/1** across 320, 393, 768, 1024, and 1440px. `npm run verify:build` and `git diff --check` passed. PR #53 CI, isolated migration replay, Cloudflare preview, Cloudflare production, and GitHub Pages deploy all passed for merged commit `ff60610a8f49b6cf64235a6a819649b1e1c98f76`.
- Stable GitHub Pages and Cloudflare Pages admin document routes returned HTTP 200. The manually attempted hosted admin E2E could not reach the protected page because this preview browser had no authenticated Supabase session and was redirected to home; no production account or data was changed. Supabase Preview was skipped because the repository does not create database branches.

## Production TMDB discovery and Watchlist flow — 29 November 2026

- Read-only requests to the production Supabase Edge API from `https://rewind-site-preview.pages.dev` succeeded: Ukrainian TMDB discovery returned **8** cards (the capped reachable result set is 10,000); Ukrainian search for “Дюна” returned **8 of 13** results. No API key or secret was printed.
- Ran `films-tmdb-disclosure.spec.ts` and `films-tmdb-continuous-pagination.spec.ts` against the stable Cloudflare production site: **5/5 passed**. These browser scenarios intercept Auth and app API calls; the authenticated selection assertion verifies the chosen `tmdbId` is sent with `addToWatchlist: true` and the user is routed to the imported film page. No production account, Watchlist, or database row was changed.
- This supports the on-demand product flow: users see live TMDB discovery/search and can add the chosen film to the shared REWIND catalogue and their Watchlist. The import stays authenticated and explicit. It does not claim a bulk TMDB catalogue download or a real signed-in production write; those would need a separate policy, quota, storage, and controlled-account review.

## Supabase Auth canonical Site URL — 29 November 2026

- With Cloudflare Pages serving as the production site and exact callbacks already allowlisted, changed Supabase Auth `Site URL` from `https://anton5267.github.io/rewind-letterboxd/` to `https://rewind-site-preview.pages.dev/`.
- Re-opened the dashboard configuration and verified the value persisted. The existing 16 exact callback entries remained unchanged, including all UK/EN login and reset-password routes for GitHub Pages, stable Cloudflare Pages, and the two configured preview hosts.
- This changes the default destination used when Auth does not receive a specific allowlisted redirect; it does not by itself prove an actual confirmation or recovery email round trip. No user, Auth provider, CORS origin, database schema, or user data changed.

## Stable Cloudflare public and authenticated route recheck — 29 November 2026

- Against `https://rewind-site-preview.pages.dev`, `frontend/tests/e2e/accessibility.spec.ts` passed **5/5**: public route names/responsive layout, five security headers, keyboard controls, landmarks/alternatives, and WCAG 2 A/AA axe across all 18 public UK/EN routes.
- Public production TMDB discovery and Ukrainian “Дюна” search returned HTTP 200. The focused hosted Cloudflare TMDB suites passed **5/5** with Auth/API intercepted; the authenticated selection scenario verified the expected `addToWatchlist` payload without making a production write.
- Read-only UI inspection of the already-authenticated Admin Movies preview session loaded the protected catalog page and showed the current 51-row catalog. No film was edited or created. This preview-browser evidence does not replace a live sign-in on the stable origin or real email confirmation/recovery.
- Supabase Auth `Site URL` now points to the stable Cloudflare origin; the existing 16 exact callback URLs were preserved and the value persisted after dashboard reload. The remaining release work is route-by-route Figma completion and real controlled email/private-account acceptance.

## GitHub Pages authenticated catalog and TMDB smoke — 29 November 2026

- Read-only browser inspection of the published `https://anton5267.github.io/rewind-letterboxd/` in an already authenticated Ukrainian session showed the signed-in home feed and successfully navigated to `/uk/films/discover` and `/uk/films?sort=rating_desc`. The discovery page showed six REWIND catalog records and honest empty states for unavailable reviews/team picks.
- The catalog showed **51** REWIND records across two pages and **8** live TMDB discovery cards. All 8 TMDB poster images loaded; the genre selector had 17 enabled options. At a 1280px viewport, document width was 1265px. No film was imported and no Watchlist, profile, or database state was changed.
- Read-only Supabase logs for 08:22–10:22 UTC showed one `GET /api/users/me` response `200`, one `OPTIONS` response `204`, and **0** `bad_jwt` Auth events. A previous 24-hour read showed 47 malformed-token events in three short bursts, with matching `/api/users/me` 401s. Code tracing identified the cause: when Supabase permanently rejected refresh, the Axios interceptor retained the local session, and `AuthContext` then hid the profile without clearing that rejected session. The client fix and its local E2E/build evidence are recorded below. No tokens, email addresses, or user identifiers were inspected or recorded.

## Supabase invalid-session recovery — 29 November 2026

- `frontend/src/api/axios.ts` now clears only the local Supabase session after a non-retryable refresh rejection, or after a refreshed token still receives 401 from `/users/me`. Retryable network/Auth outages preserve the session so a temporary Supabase incident does not log out users.
- Added `supabase-invalid-session-cleanup.spec.ts`: permanently rejected refresh removes the stored session; temporary network failure retains it. The combined hosted Auth redirect/recovery and invalid-session suite passed **13/13** against the correctly configured local Vite server (`E2E_BASE_URL=http://127.0.0.1:5174`). `npm run verify:build` passed TypeScript and production Vite build.
- One initial run used the default `http://127.0.0.1:3000` server, which was running without hosted-auth build variables; three auth-dependent cases failed because they never entered the hosted-auth path. Re-running against the configured auth-enabled fixture server passed all 13 cases. No live Auth calls, production account/session mutations, database changes, or deployments were made for this local fix.
- After the client release, review Auth logs read-only for recurrence. Historical log correlation is evidence of the failure pattern; it cannot itself prove a production fix until a deployment and post-deployment observation window are complete.

## Supabase invalid-session recovery deployment — 29 November 2026

- PR #59 (`5d55fc4`) merged to `master`; Cloudflare's production deployment for the `rewind-letterboxd` project showed **Ready** on branch `master`. At 10:54 UTC, `https://rewind-site-preview.pages.dev` served the new bundle `assets/index-bTe2jp9h.js`; its response includes `signOut({scope:"local"})`. `/uk/home` returned HTTP **200** with the app root.
- Read-only Supabase log query for 10:51–10:54 UTC showed no `/api/users/me` or Supabase refresh requests and no `bad_jwt` events. This means there was no post-deploy live signed-in request to exercise the recovery path; it does not establish real-session acceptance. No IPs, user identifiers, tokens, emails, or raw request payloads were read.
- GitHub Pages deploy run `46254329657` for the same merged code commit succeeded. At 10:58 UTC, `https://anton5267.github.io/rewind-letterboxd/` returned HTTP **200** with bundle `assets/index-COP6HxEC.js`; the bundle contains the same local sign-out recovery path, and `/uk/home/` returned HTTP **200** with the app root.
- No Supabase Auth configuration, user, session, schema, or production content was changed for the deployment. Continue with an already-authorized controlled account session when safely available; otherwise keep live Auth acceptance open rather than creating synthetic production activity.

## Supabase Auth redirect allowlist recheck — 29 November 2026

- Reopened the production URL Configuration page after approval to add four Cloudflare preview callback routes. The exact UK/EN login and reset-password routes for `codex-motion-system.rewind-site-preview.pages.dev` were already present among the 16 redirect URLs.
- The Site URL remains `https://rewind-site-preview.pages.dev/`; the pre-existing 16-entry list was left unchanged. This is configuration inspection only; no hosted setting, Auth user/session, schema, or production data changed. Real email confirmation and recovery remain unverified.

## Supabase hosted Auth email-template and quota recheck — 29 November 2026

- Read-only inspection of the current production confirmation and recovery templates found bilingual REWIND copy and links to `{{ .SiteURL }}{uk|en}/email-action/` with Supabase `TokenHash` action fragments. The local templates `supabase/templates/confirmation.html` and `recovery.html`, plus the React `EmailAction` route, implement the same signup/recovery flow. The recovery subject uses `.RedirectTo` to select language, while the email link host remains the configured stable Site URL.
- The stable Site URL is Cloudflare Pages, and the 16-entry Auth allowlist still includes all four exact UK/EN login/reset-password callbacks for `codex-motion-system.rewind-site-preview.pages.dev`. Those four were already present; no setting was changed.
- Custom SMTP is enabled via `smtp.gmail.com:587`. Supabase displays **30 emails/hour** and a **60-second minimum interval per user**, and warns the configured personal SMTP provider may affect transactional deliverability. Sender address, SMTP username, and password were not recorded or exposed; no credentials were viewed.
- This confirms template/config alignment only. No email was sent, no Auth user or setting changed, and real mailbox delivery, confirmation/recovery callback round trips, and two-account acceptance remain open.

## Stable Cloudflare public accessibility recheck — 29 November 2026

- Re-ran `frontend/tests/e2e/accessibility.spec.ts` against `https://rewind-site-preview.pages.dev` after PR #63 merged. All **5/5** tests passed: 18 public UK/EN routes at 320, 768, and 1280px; named controls and horizontal-overflow checks; keyboard reachability; one main/header/footer and one h1 per route; image alternatives and valid links; five HTTP security headers; and WCAG 2 A/AA axe checks.
- This is read-only public-site acceptance. It did not sign in, create accounts, send email, write production content, or exercise private routes. Real hosted email confirmation/recovery, two-account privacy scenarios, and authenticated admin acceptance remain open.

## Private system-list default — production Edge v76 — 29 November 2026

- Root cause: `ensureSystemLists()` created each newly provisioned Watchlist with `is_public=true`, contrary to the opt-in privacy contract and the explicit visibility control in the profile UI. Only future system lists were affected; the existing production list was left unchanged.
- PR #74 (`e1c09b6`) extracts the helper into a pool-free module and adds a regression asserting all three new system lists default to private. The test failed before the fix, observing `WATCHLIST=true`.
- Local verification: `npx --yes deno@2.9.6 test` passed **208/208**; `npx --yes deno@2.9.6 check index.ts` and `git diff --check` passed. GitHub CI run [46281040265](https://github.com/anton5267/rewind-letterboxd/actions/runs/46281040265) passed both `verify` and isolated migration replay. Cloudflare preview for the PR deployed successfully.
- Production `rewind-api` deployed as version **76** (`verify_jwt=false`, as before). Supabase read-back confirmed v76 and the bundled source contains the new private default. Read-only smoke after deployment returned genres **200**, TMDB discovery **200/8**, and production Cloudflare CORS preflight **204** with the expected exact origin.
- Post-deploy static-host smoke returned HTTP **200** for all 18 UK/EN public routes in the accessibility suite. The stable `/uk/home` response includes `nosniff`, `DENY`, `strict-origin-when-cross-origin`, the restrictive CSP frame policy, and `permissions-policy`. This confirms static-route reachability and response headers; the latest full browser/axe evidence remains the separate 18-route acceptance above.
- Security/performance/health advisor snapshot after deployment: no health findings; the existing leaked-password-protection warning remains plan-limited on Supabase Free; three RLS-without-policy INFO findings are on private `rewind` tables; 23 unused-index INFO findings remain. No schema migration, Auth setting, user account, existing list visibility, or production content was changed.
- TMDB discovery continues to fetch catalog candidates automatically for browsing. A film enters a user's Watchlist only after that user explicitly selects it while signed in; this preserves personal control and avoids silently filling a user's private list. No production import was used for verification.


## READY Dune public-review detail source/runtime recheck — 29 November 2026

- Fresh Figma design context for `1480:6826` includes a screenshot with the complete backdrop and Dune poster (`1480:6832`), review copy, rating panel, liked-member rail and footer. This resolves the historical 26 November observation of a blank poster area in the Figma canvas; the artwork in the current source is visible.
- A visual check of the full-page local fixture capture and `frontend/tests/e2e/review-dune-details-figma.spec.ts` confirmed source geometry on desktop and phone (**2/2 passed**): desktop poster 275×411 at (120,538), review at (450,794), rating panel 251×170 at (1069,653), liker rail y=1400 and footer y=1640; phone poster 120×180 at (16,245), liker rail y≈762 and fixed nav y=840.
- Fixture sample review/artwork do not represent live production records. Public review and poster data remain API-driven. No source design, application code, production record, Auth state or deployment changed.

## Admin announcement composer and About attribution parity follow-up — 29 November 2026

- Root cause: the Admin Activity page mounted the complete bilingual announcement form by default. The screen spec calls for two actions that open the composer; the always-open form expanded the notification panel from its 305px Figma height to 669px. The composer is now closed by default, offers separate “new features” and “updates” actions, focuses the campaign selector on open, and restores focus to the opener after cancel. The form still requires bilingual copy, audience count, and explicit send confirmation.
- The isolated announcement browser suite passed **4/4** against the local hosted-Auth fixture server on port 5174. All API/Auth calls were intercepted; no campaign or production data was written. The service-page/Admin geometry spec passed **14/14** against the local Auth-disabled fixture server on port 3000, including the restored 305px notifications panel and all six metrics.
- The About READY frame has eight editorial sections and a 2687px source height. Required TMDB branding remains in its About/Credits section after those sections; the local page height is 2913px with credits at y=2337 and footer at y=2648. The focused geometry test now records this deliberate 226px attribution extension and preserves the eight source section anchors. The legal logo/notice requirements are documented in the [TMDB API FAQ](https://developer.themoviedb.org/docs/faq).
- `npm run verify:build` passed TypeScript and the production Vite build (428 modules). PR #66 was merged as `24084ac`; Cloudflare Pages preview, production GitHub Pages build/deploy, and GitHub CI completed successfully. Read-only GETs to the public GitHub Pages and Cloudflare Pages origins returned HTTP 200. No Supabase production setting, production row, or campaign was changed or sent.
- The ambiguous-failure regression now closes and reopens the composer before retrying identical bilingual copy; it asserts the same idempotency key is reused, preventing duplicate broadcasts. Admin announcement E2E passed **4/4**; service-page geometry E2E passed **14/14** against the correct local fixture server. The TMDB disclosure suite passed **5/5**, including browser Back from a title search restoring the automatic default feed. A separate Supabase preview branch remains disabled; migration replay is isolated in CI.

## PR #78 preview CORS and Auth callback recovery — 29 November 2026

- After owner confirmation, added only the exact `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev` origin to production `rewind-api` CORS and its four UK/EN login/reset-password callbacks to the Auth redirect allowlist (20→24 URLs). The canonical Site URL and other redirect URLs were preserved.
- Deployed Edge Function v77 by adding that exact origin to the deployed v76 source; `verify_jwt=false` remained unchanged. OPTIONS preflight returned **204** and the requested exact `Access-Control-Allow-Origin` value.
- Browser verification on the PR preview then loaded 17 genres and six popular films, showed one watched film, and showed valid empty states for reviews and crew picks. This was read-only; no database, user, or film records were changed.
- PR #78 additionally replaces the developer-oriented API-running error with a connection/retry message in Ukrainian and English. Its updated Cloudflare build and current full design acceptance remain pending.

## Privacy copy reflects hosted Supabase Auth — 29 November 2026

- Found outdated UK/EN privacy and safety copy claiming authenticated sessions use HttpOnly cookies. The current browser client enables persisted Supabase Auth sessions, which use browser storage by default; password security documentation describes salted bcrypt password hashes. The copy now states local browser storage and salted bcrypt hashes, and says email is not shown on public profiles.
- Updated `frontend/src/i18n.ts` and the privacy/safety sections in `frontend/src/pages/ServicePage.tsx`; the UK/EN Help copy also no longer tells Supabase Auth users to troubleshoot cookies. Read-only browser review of `/uk/privacy/` and `/en/privacy/` confirmed the updated privacy text appears in both languages.
- `npm run verify:build` passed TypeScript and the Vite production build after the final edits. `git diff --check` passed. No tests were added or run. The correction is local and has not yet been pushed to PR #78 or deployed; no Supabase configuration, account, session, schema, or production data changed.
- References: [Supabase JavaScript Auth reference](https://supabase.com/docs/reference/javascript/auth) and [Supabase password security](https://supabase.com/docs/guides/auth/password-security). Supabase Free does not include leaked-password protection; the existing plan-limited warning remains documented separately.

## Featured Lists category contract — production recheck — 29 November 2026

- Fresh read-only SQL confirmed `rewind.lists.featured_category` exists. Aggregate counts returned **0** public featured lists and **0** categorized public featured lists; no user-level rows were read.
- The production endpoint `GET https://cuirmicbzspomijgkkwo.supabase.co/functions/v1/rewind-api/api/lists/public/featured` returned HTTP **200** with an empty page. Category schema and category-aware public/admin contracts are present; source-grouped UI and empty/partial states are covered by `public-lists-featured-figma.spec.ts` and `public-lists-featured-empty-state.spec.ts` in local fixtures.
- This closes the stale plan claim that the API lacks curation-group metadata. It does not prove live poster/content parity: there are no published lists to compare. No database, account, list, or production setting was changed.

## Admin User Profile actions — local implementation — 29 November 2026

- Added an admin-only last-recorded-activity field and permanent account deletion with confirmation, last-active-admin/self-delete guards, audit entry, and the existing hosted Auth outbox cleanup. The activity timestamp describes content activity and is explicitly not presented as last sign-in.
- Frontend `npm run verify:build` and Deno typecheck using the Edge Function import map passed. The disposable PostgreSQL 17 Edge integration rehearsal now covers self-delete denial, missing users, profile cascade, Auth deletion outbox, audit persistence, and the targeted-notice route; the full script passed on 29 November. `git diff --check` passed.
- Both SQL migrations replayed successfully in that disposable PostgreSQL 17 environment. They were not applied to hosted/production Supabase; no user, database setting, or production deployment changed. Local changes remain uncommitted and not pushed.
- TMDB discovery stays read-only; a signed-in user chooses **Add to my Watchlist** to import the selected title into REWIND and their own list. Importing every search result automatically is not enabled.
- Figma's email edit affordance is still read-only in this admin view because Supabase Auth email changes use a confirmation workflow. See [design spec](../superpowers/specs/2026-11-29-admin-user-profile-actions.md) and [plan](../superpowers/plans/2026-11-29-admin-user-profile-actions.md).

## Admin User Profile notices — local implementation — 29 November 2026

- Added complaint/block notice composition in the Admin User Profile. Content is authored in UK/EN, reviewed before send, and sent to one active user's REWIND inbox. It uses distinct complaint/block notification types and copy, an audit record, and idempotent retry; it does not send email or push.
- Existing announcement and notification storage is reused. A local migration extends the campaign-kind check constraint. The existing admin-delete/activity migration remains local too.
- Frontend `npm run verify:build` and Deno typecheck passed. The disposable PostgreSQL 17 rehearsal verified admin-only access, one active recipient, bilingual payload persistence, retry idempotency, conflict rejection, inactive-recipient denial, and exactly one notification plus audit row. Both migrations replayed there. No production data/configuration changed; changes remain uncommitted/not pushed. Fresh visual and responsive acceptance was completed afterward; see the dated acceptance entries below.

## Admin User Profile — fresh desktop visual acceptance — 29 November 2026

- Rebuilt the local fixture page for READY Figma frame `1237:4369` and inspected the full-page capture at 1440×3059. The duplicate target name is gone; the target avatar and metadata sit in the right column beside the editable fields. The panel is `(120,1219) 1200×829`, history `(120,2133) 516×501`, activity `(804,2133) 516×501`, and footer y=2794, matching the source anchors.
- Corrected the focused geometry assertion to select the two actual grid columns. `E2E_BASE_URL=http://127.0.0.1:3001 npm run test:e2e -- tests/e2e/admin-user-profile-figma.spec.ts` passed **1/1**; `git diff --check` passed.
- This is a local desktop fixture comparison. The same fixture also checked 320/393/768/1024px: phone layouts use one column, tablet layouts use two, profile controls remain inside the card, and there is no horizontal overflow. The 393px screenshot was visually inspected. This establishes responsive behavior, not mobile Figma parity, since a corresponding READY phone frame has not been reviewed. Signed-in production admin actions and hosted application of both migrations remain open. No production data/configuration changed and no deployment was made.

## Admin User Profile — integrated local verification — 29 November 2026

- A full frontend `npm run verify:build` passed (TypeScript and Vite production build, 428 modules). The responsive profile E2E passed **1/1**, including desktop Figma anchors and no-overflow/card-boundary assertions at 320, 393, 768, and 1024px.
- The full Supabase Edge suite initially failed type checking because the existing `handler_test.ts` overview fixture omitted the required `lastActivityAt` field. Updated the fixture to reflect the current API contract; `npx --yes deno@2.9.6 test` then passed **208/208**, and `npx --yes deno@2.9.6 check index.ts` passed. `git diff --check` passed.
- Local verification only. The application migrations and Edge candidate remain uncommitted/unpublished; no production schema, data, user, or Auth configuration changed.

## Account email editor — UK/EN confirmation flow fixture — 29 November 2026

- A fresh local run exposed a fixture matcher bug: `profile-email-change.spec.ts` intercepted every pathname containing `/api/`, including Vite's source modules under `/src/api/`. This returned JSON for JavaScript modules, leaving the browser on the loading shell before the scenario began.
- Narrowed the matcher to actual API endpoints (`pathname.startsWith("/api/")`). With Vite's hosted-Auth mode and a dummy local public key, the UK and EN email-confirmation editor scenarios passed **2/2**. They verify retry after rate limiting, confirmation-required behavior, no profile PATCH while changing email, pending and confirmed read-back states, unsaved profile draft retention, Escape/focus return, and 393px containment.
- Browser/API/Auth requests were locally fixture-intercepted. No real Supabase call, email, user mutation, or production change occurred. Figma READY `1043:2233` remains partly obscured by nested DRAFT `5623:6152`; the source does not establish the full editor appearance.

## Profile settings social connections — READY source reconciliation — 29 November 2026

- Fresh Figma context and screenshot for READY `1043:2125` (393×1950) show the full profile/settings overview ending in a CONNECTIONS section with X (formerly Twitter) and Instagram cards. TikTok/Letterboxd manual URL fields are visible only in the nested DRAFT `5623:6152`; that DRAFT overlaps the parent frame and is not the READY platform-count reference.
- The local account UI puts X/Instagram connection cards in `/profile?settings=connections` and keeps Website/TikTok/Letterboxd in the collapsed Other links section. Existing `profile-social-links-x.spec.ts` passed **2/2** in UK/EN at 393px, covering connect/save/reload/public-profile display. The full READY frame is a single 393×1950 page while local settings are split across tabs, so this test confirms the connection flow, not complete full-page parity.
- Corrected the parity matrix and superseded contradictory handoff notes. No UI, Figma, Supabase, or production change was made.

## PR #78 branch-preview accessibility recheck — 29 November 2026

- From PowerShell in `frontend`, ran `$env:E2E_BASE_URL='https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev'; npm exec -- playwright test tests/e2e/accessibility.spec.ts --reporter=line` against PR head `fee1222cbbedce292d4b6407b0a79f2470a0ae05`.
- Result: **5/5 passed**. Coverage includes public UK/EN screens, mobile named controls/layout, response security headers, keyboard navigation, landmarks and image alternatives, and axe WCAG 2 A/AA.
- All four exact preview callback routes (`/uk|en/login/` and `/uk|en/reset-password/`) also return HTTP 200 from the Pages preview; this checks SPA route delivery, not real Auth/email completion. Guest/public acceptance only: no authentication, email, or Supabase data writes. GitHub `verify`, isolated migration replay, and Cloudflare Pages deployment also pass for this head; full Figma route acceptance and live signed-in/email scenarios remain open.

## Mobile profile social-link overview — Figma READY 1043:2125 — 29 November 2026

- Added compact X and Instagram link cards to the mobile Profile overview in Ukrainian and English. Existing profile URLs can be edited; empty cards say “Add link” / “Додати посилання”. Copy only promises a visible profile URL and does not claim OAuth or avatar sync.
- Kept desktop profile unchanged and kept Website, TikTok, Letterboxd and other manual URLs under the separate Connections tab. Saving continues through the existing authenticated `/api/profile/me/social-links` endpoint.
- Focused mobile Playwright: READY overview and Connections manual editing **4/4 passed** in UK/EN. The overview checks section order and Figma vertical anchors (CONNECTIONS heading y=1518, X/Instagram titles y=1574/1734, buttons y=1660/1820, dividers y=1713/1873), saves and reloads the Instagram URL, hides the non-source mobile settings link list below the final divider, and has no horizontal overflow at widths 320, 393, 768, 1024 and 1440px. Source-size capture: `artifacts/visual-audit-20261129/mobile-settings-connections/profile-mobile-en-393x1950.png`.
- Refreshed that 393×1950 capture with the checked-in Figma avatar, banner, and four matching favorite-film poster fixtures; a new run against this worktree's own Vite server passed UK/EN overview **2/2**, and the screenshot was visually inspected. No external image service or production content was used.
- Desktop account-settings Figma suite **4/4 passed**; social-link X flows **2/2 passed**. `npm run verify:build` passed TypeScript and Vite production build (428 modules). One unrelated live API social-link integration scenario timed out while waiting for `/api/auth/register`; that scenario requires the live test API and did not use the local fixture route. No production settings, database rows, accounts, emails, or deployments were changed.
- The existing accessibility suite was also rerun against local Vite: four public-screen/keyboard/landmark/axe checks passed; its production response-header check cannot pass on the Vite dev server (no `nosniff` header). PR-preview header acceptance remains the prior Cloudflare result, not a claim about local Vite.

## Mobile full-film catalogue — Figma READY 1480:9187 — 29 November 2026

- Reopened the current 393×1215 READY frame and confirmed the 4×6 poster grid, 79×116 poster cards, compact three-filter row, previous/next controls, and fixed bottom navigation.
- Ran `films-mobile-catalog-runtime.spec.ts` against the Cloudflare PR preview: **2/2 passed**. The live grid begins at `(16,228.25)`, first poster is `79×116`, pagination is at `y=1053.25`, the page fits 393px, and both pagination directions work. The runtime catalog is TMDB/API-fed, so posters and titles naturally differ from Figma's example.
- The first local run on port 3005 had no CORS allowlist entry. Added a same-origin Vite proxy for development, with its client-safe key and API target in Git-ignored `frontend/.env.development.local`; the production build mode does not load those development-only settings. Local `GET /api/genres` returns **200/17**, and the mobile catalogue Playwright suite passed **2/2** at `127.0.0.1:5174`. No catalog, account, or other production data was written, and no secret/service-role key was stored.

## Mobile expanded All-search results — Figma READY 1480:8934 — 29 November 2026

- Reopened the 393×2801 Figma state. The source contains the search field, six-title horizontal poster rail, four 168px review cards, three user rows, seven tags, two list cards, and three 236px journal cards; the source's fixed-height frame places the navigation at its lower edge.
- The local source-art fixture covers the same route state in both locales. UK and EN Playwright checks passed **2/2** against the current worktree: six 100×149 film posters start at y=267, review cards start at y=440 with the fourth at y=1017, users at y=1209, tags at y=1437, lists at y=1492/1705, journal cards at y=1918, and total page height is 2801px. No horizontal overflow.
- The UI remains API-driven; fixture-only examples establish layout and artwork mapping, not the existence of those records in production. Empty live categories stay empty. No data or production state changed.

## Local Supabase API proxy and list-editor fixture regression — 29 November 2026

- Vite now loads development environment variables while evaluating its config, allowing the development-only `/api` proxy to forward to the configured hosted Edge Function target. `.env.example` documents a `.env.development.local` setup; Git ignores it, and it does not affect production-mode builds.
- Verified local proxied genres **200/17**, mobile film catalogue **2/2** against real read-only API data, and the full Create List fixture suite **7/7** on an auth-disabled fixture server. List create/update requests were intercepted by Playwright; no production rows were written.
- `npm run verify:build` passed TypeScript and Vite production build (428 modules) using the same Auth/API environment variables as the deployment workflow. Split shared modules into cacheable React, Supabase and general vendor chunks; the entry chunk is **186.71 kB** (52.83 kB gzip), React vendor **141.85 kB**, and the build no longer emits Vite's >500 kB chunk advisory. No deploy or Supabase configuration change was made.
- Served that exact production-mode bundle through Vite Preview on the already-allowed local origin and ran `release-responsive-matrix.spec.ts`: **1/1** passed, covering 14 public UK/EN routes across seven widths (320/360/393/720/768/1024/1440px). All 98 route/width combinations kept one main landmark, correct headings and footer state, zero horizontal overflow, and no browser page errors. Only public GETs were made; no production rows changed.
- Against the restored auth-enabled local development server, `profile-email-change.spec.ts` passed **2/2** (UK/EN) using intercepted Supabase Auth/API responses. It verified confirmation-required, retry and pending/confirmed UI states without sending email or mutating an account.

## Public default-language routing — 29 November 2026

- Added a public config endpoint with only `defaultLocale`, a dedicated `rewind_edge_app` RLS policy limited to that row, and frontend routing from the saved setting for nonlocalized URLs. API failure falls back to Ukrainian.
- Passed: Deno Edge API suite **210/210**; locale routing E2E **3/3**; frontend typecheck and production Vite build; disposable PostgreSQL 17 integration exercising the migration and verifying that the application role sees only one setting row.
- No production database, Edge Function, or Pages deployment was changed. The migration and code require the normal PR/release path before users receive this behavior.

## Figma mobile email editor frame separation — 29 November 2026

- Figma's READY mobile email editor `1043:2233` had been covered by a nested DRAFT social-links frame. Reparented the DRAFT frame as a separate top-level canvas frame at x=-9990/y=7023, without changing either frame's contents or dimensions. Reopened READY `1043:2233` and verified its full 393×852 screenshot is clear.
- The existing UK/EN email-change E2E passed **2/2** with Auth/API fixtures. This verifies request/retry/pending/confirmed UI states and Figma frame geometry without sending a real email or changing a hosted account.
- The Figma matrix and handoff now distinguish the two frames. Live confirmation-email delivery remains unverified; no production configuration or database was changed.

## Admin deletion authorization recheck — local hardening — 29 November 2026

- Root cause: the security-definer deletion function checked the caller's admin role before locking the active-admin rows. A concurrent deactivation could make that check stale while the function waited for a row lock.
- Added a direct administrator-row read immediately after the active-admin lock and before target lookup. It avoids the shared `STABLE` helper, whose snapshot could predate the lock wait. A focused source-level Deno regression failed against the prior migration and passed against the hardened migration. Full Edge suite: **211/211**; `deno check index.ts` passed.
- Added a post-migration SQL assertion to the disposable CI replay so it checks the installed function has the post-lock role check before exercising deletion, audit, and Auth-cleanup behavior. The new migration and CI change are local/unpublished; no production database, user, or Auth identity was changed.

## Public route responsive and accessibility regression — local — 29 November 2026

- `release-responsive-matrix.spec.ts` passed **1/1** against the current local Vite build: 14 public UK/EN routes × seven viewport widths (320, 360, 393, 720, 768, 1024, 1440px). It checked one `main`, `header`, `footer` and `h1`, zero horizontal overflow, expected mobile footer behavior, and no uncaught browser errors.
- `accessibility.spec.ts` passed **4/4** locally with its static security-header case excluded. It checked accessible names and horizontal overflow for 18 public screens at 320/768/1280px, keyboard access on three key routes, headings/landmarks/image alternatives, and WCAG 2 A/AA axe results for all 18.
- These checks exercised public read-only routes and local frontend code. They do not establish live signed-in behavior or full Figma source parity. Production header acceptance remains the separately recorded Cloudflare check; no production content or configuration was changed.

## Own profile Following/Followers READY frame parity — local — 30 November 2026

- Added a source-backed 16-row Followers fixture from READY desktop frame `363:411`: names, subtitles, watched/list/like metrics, and 14 checked-in avatar images. Missing-avatar rows use the Figma white-circle silhouette; Following and Followers render this fallback consistently.
- Focused Playwright comparison passed **1/1** against this worktree's Vite server on port 3001. Both Following and Followers had the source row positions (first y=1529.5, 110px pitch, last y=3179.5), pagination y=3370.5, footer y=3598.5, all 16 rows and metric labels, and no horizontal overflow at 1440px.
- The existing READY mobile Following/Followers suite passed **2/2** at 393×852, including the 40px fallback avatar geometry, filters, pagination-related content bounds, and fixed mobile navigation.
- `npm run verify:build` passed TypeScript and the Vite production build (432 modules). An initial test attempt hit a Vite server from another worktree on port 3000 and surfaced stale initials; rerunning against the current worktree verified the fix. No production data, Auth configuration, or deployment changed.

## Own profile Following and Followers source-content regression — 1 December 2026

- Extended `own-profile-network-desktop-figma.spec.ts` with the exact 16 READY Following identities, counts and watched/list/like metrics, 14 source avatar assets, two silhouette fallbacks, and followed-button state. The same test already covers all 16 Followers identities, metrics, portraits/fallbacks and geometry.
- The first run exposed an ID collision between the mocked Following and Followers records; separated the test-only ranges and corrected follow-status fixture behavior. The final focused Playwright run passed **1/1**. Both views retained the source 110px row cadence from y=1529.53125 through y=3179.53125, pagination at y=3370.53125, footer at y=3598.53125 and 1440px page width.
- The run used local Vite with intercepted Auth/API and local image fixtures. No hosted account, database, Figma write, or production service was used. This confirms fixture-backed source content and layout; it does not change the unresolved 20%-opacity ambiguity on READY Following frame `445:455` or establish live account contents.

## Own profile network avatar parity — PR #78 CI — 30 November 2026

- Pushed the verified desktop fallback and test fixtures in commit `fda5a108a4b959955e5e67293a87d875b4642fab`. GitHub Actions [run 46332866865](https://github.com/anton5267/rewind-letterboxd/actions/runs/46332866865) completed successfully: backend tests, Edge/API and isolated PostgreSQL flows, clean replay of 73 migrations with six SQL verifiers, TMDB crosswalk, frontend typecheck/build, and HTTPS proxy validation all passed.
- The branch Cloudflare preview redirects unauthenticated browser tests to its login screen, so the new visual tests were verified on the current local build rather than claiming preview parity. Existing Auth protection was left unchanged. PR #78 remains open; no production deploy or Supabase mutation occurred.

## Own profile collections/Films visual regression — local — 30 November 2026

- Reran `own-profile-collections-figma.spec.ts` against the current worktree: **2/2 passed**. It checked the READY own Likes and Watchlist mobile/desktop layouts and the 24-poster own Films desktop grid. The measured Watchlist first poster is `(120,1387.4)` at `174.2×260.2`; the footer begins at y=3217 and total height is 3482px. The test also asserted the 393px mobile layout without horizontal overflow.
- This verifies fixture-backed layout and poster rendering only. It does not prove current hosted collection membership or images for the owner's live account, and it does not replace the outstanding full route-by-route Figma audit. No production data changed.

## Admin Figma focused local regression — 30 November 2026

- On the current local Vite build, Moderator Logs mobile passed **1/1** (UK/EN); Admin Users shell/row variants passed **3/3**; Dashboard and Settings mobile layout/loading/error states passed **5/5**; Admin Comments passed **1/1**.
- Reported Lists initially exposed a test-only strict-locator error: `getByRole("button")` matched the `All` filter plus four pagination controls on the mobile report page. Narrowed the assertion to the exact `All` filter button; the focused test then passed **1/1**. No application behavior changed for this correction.
- All these checks used local fixtures; no hosted Admin action, production data, or deployment was touched.

## Service pages responsive Figma regression — local — 30 November 2026

- The 14-test `service-pages-responsive.spec.ts` sweep exposed one Privacy Policy mismatch after the data-protection copy was updated to describe the actual Supabase Auth session/password behavior. The longer paragraph moved the final section down by one line; the last section also retained a 22px top inset that the READY frame does not have.
- Scoped `.privacyContent .editorialSection:last-child` to zero top padding at desktop widths. The focused Privacy Policy geometry test then passed, followed by the full responsive service-page file **14/14** and `npm run verify:build` (TypeScript + 432-module Vite build).
- GitHub Actions [run 46334867719](https://github.com/anton5267/rewind-letterboxd/actions/runs/46334867719) passed all PR CI and clean-migration-replay jobs on commit `06b8ad9`, including backend, Edge/API, TMDB crosswalk, build/typecheck, proxy config, 73 migrations and six SQL checks.
- This was local UI/CSS verification; no hosted content, Auth settings, or production deployment changed.

## Site settings RLS consolidation and clean migration replay — 30 November 2026

- A clean replay of all **73** local migrations completed on PostgreSQL 17 in a separate disposable Supabase Docker stack. The already-running local stack was left untouched.
- The initial `verify-rls-policy-consolidation.sql` correctly failed: `rewind.site_settings` had five permissive Edge `SELECT` policies (one administrator-wide policy plus four public-setting policies). Added migration `20261130111632_consolidate_public_site_settings_read_policy.sql`; it replaces them with one policy that allows admins all settings and other Edge requests only `default_locale`, `journal_enabled`, `maintenance_mode`, and `site_name`.
- All six CI SQL verifiers then passed against the clean replay: RLS initplan, policy consolidation, public setting row visibility, admin announcement schema, admin profile actions, and admin deletion/audit/Auth-cleanup behavior. The public-setting verifier was reduced to one `DO` statement because Supabase CLI v3 `db query --file` rejects multiple top-level commands in a prepared statement.
- This was local disposable-database verification only; no production/hosted Supabase schema, data, user, Auth setting, or Pages deployment changed. The migration and verifier update were subsequently pushed to PR #78 and passed GitHub CI; see the current-head verification below.

## PR #78 earlier Figma Following source clarification — 30 November 2026

- At the time of this earlier check, documentation revision `cd6aa00` was the PR #78 head. GitHub CI run `46330248091` completed successfully, including backend/frontend verification and clean migration replay with SQL policy verifiers. A later PR head supersedes that revision; PR #78 remains open and mergeable.
- Fresh Figma design-context export and rendered screenshot of READY Following frame `445:455` confirm a populated owner-following view with profile header, 16 user rows, metrics, pagination, and footer. Exported root markup applies `opacity-20` to the full 1440×3863 frame; sampled children are individually at 100%. The visible whole-screen dimming is therefore inherited from the root, not child-level disabled styling. `get_comments` returned no comments on the frame; whether the 20% root opacity is intentional remains unconfirmed.
- The Figma canvas reports the team's AI credits are exhausted and reset on 1 December 2026. The Figma Agent cannot clarify the intended opacity until credits reset. No Figma content was edited.
- No database, Auth settings, production data, or deployed site changed during that read-only check.

## PR #78 product-code CI and Auth redirect status at `40a5ff7` — 30 November 2026

- Current PR head `40a5ff795c89849e14e9222b7ad9afabd07b8fa6` passed GitHub Actions run `46350150508`: backend tests with MySQL, Deno Edge/API and isolated PostgreSQL flows, frontend build/typecheck, HTTPS proxy validation, and clean replay of all Supabase migrations. The parallel check run `46350157315` also passed `verify` and migration replay. Cloudflare Pages deployed the current PR preview at [immutable preview](https://5ed05c28.rewind-site-preview.pages.dev/) and [branch preview](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).
- The four exact `/uk/login/`, `/en/login/`, `/uk/reset-password/`, and `/en/reset-password/` Auth redirect URLs are already present for both the older `codex-motion-system.rewind-site-preview.pages.dev` host and the current `codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev` host. No Auth setting was saved.
- PR #78 remains open and unmerged. Real hosted confirmation/recovery email callbacks and controlled two-account persistence/isolation are still unverified; no production deployment or data change was made.

## PR #78 documentation follow-up CI — 30 November 2026

- Documentation-only commit `2daf342` passed both CI `verify` and clean Supabase migration replay runs (`46350958617`, `46350965017`). Cloudflare Pages also deployed its preview successfully at [immutable preview](https://3080939d.rewind-site-preview.pages.dev/) and [branch preview](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).

## Supabase hosted Auth email configuration — read-only — 30 November 2026

- The four requested callbacks for `codex-motion-system.rewind-site-preview.pages.dev` were already present in the Auth redirect allowlist; no setting change was needed. The reset-password subject is localized for Ukrainian/English and the template editor had no unsaved changes.
- Custom SMTP is enabled through `smtp.gmail.com:587` with sender name `REWIND`. Supabase displays a warning that this personal-email provider may have reduced transactional deliverability. Credentials and sender address were not exposed or changed.
- This dashboard inspection does not prove a real signup confirmation or recovery email reaches a mailbox and completes its callback. Those hosted end-to-end flows remain a release gate; no email was sent, account changed, or production setting saved.

## Journal Community/Podcast source-cover fixture parity — local — 30 November 2026

- Exported source cover nodes from READY Community frame `604:1172` and Podcast frame `604:1275` into `frontend/tests/e2e/fixtures/journal-figma/`; Podcast article three uses the three source images from its portrait collage.
- Test-first regression: `journal-design-flow.spec.ts` first failed because each five-story feed exposed only one unique cover URL and no right-side poster stacks. After routing each fixture article to its source artwork, both feeds display five distinct large covers; the Podcast Oscars story uses the three-panel source collage; each feed has two posters on its lead card and three on every subsequent card. All 40 cover/collage/poster images reached a nonzero natural width.
- The full `frontend/tests/e2e/journal-design-flow.spec.ts` passed **9/9**, preserving its route/content, source geometry, footer-height, collage, and empty-feed assertions. Captures: `artifacts/visual-audit-20261124/journal/rewind-community-feed-en-desktop-1440x3561.png` and `rewind-podcast-feed-en-desktop-1440x3561.png`.
- This closes source-artwork fixture mapping for the READY Community and Podcast feed frames. It does not establish published editorial content or live article/media parity.
- Production `/api/journal/articles` remains empty for UK/EN Community and Podcast. No Supabase records, production data, or deployments changed; the fixtures are test-only and do not seed articles. See [fixture/source mapping](../frontend/FIGMA_HANDOFF.md#journal-communitypodcast-source-cover-fixtures--local-follow-up--30-november-2026) and [fixture README](../../frontend/tests/e2e/fixtures/journal-figma/README.md).

## Oppenheimer Similar Films exact source-art recheck — local — 30 November 2026

- Reopened READY Oppenheimer frame `39:2` and exported the cover (`39:43`), backdrop (`39:42`), seven cast portraits, and six similar-film posters (`39:203`–`39:208`). All **15** local files under `frontend/tests/e2e/fixtures/figma/movie-similar/` match their individual Figma exports byte-for-byte; exact mapping and SHA-1 values are in the [fixture README](../../frontend/tests/e2e/fixtures/figma/movie-similar/README.md).
- A test-first image-size assertion failed on the former low-resolution 79×116 Oppenheimer cover. Replaced only the E2E asset with the exact 275×411 Figma export and now assert those dimensions.
- `npm exec -- playwright test tests/e2e/movie-oppenheimer-ready-figma.spec.ts --reporter=line` passed **2/2**, including the 1440px source composition, all six titles and loaded 174×260 images, UK/EN responsive widths, and overflow.
- This is local source-art verification; the fixtures do not feed production or replace API-driven images. No other app code, production content, Supabase state, Figma source, or deployment changed.

## Public stats role isolation and PR #78 CI — 30 November 2026

- Aggregated production Edge/Postgres telemetry showed intermittent `GET /api/stats/watched-films` 500s alongside SQLSTATE `42501` permission errors on `rewind.list_items`. Code inspection identified that catalogue requests can set the single pooled PostgreSQL connection to session role `rewind_edge_reader`, while the stats query relied on the inherited role. The reader role intentionally has no `list_items` grant; the public profile-read policy is available to `rewind_edge_app`.
- The aggregate now runs in an explicit transaction with `SET LOCAL ROLE rewind_edge_app`; it commits on success and rolls back on failure. Added tests verify role scope, visibility filters, safe counts, and rollback behavior.
- Local verification passed: Deno Edge suite **212/212**, `deno check index.ts`, frontend typecheck/build, and admin retry E2E **4/4**. GitHub Actions [run 46375577844](https://github.com/anton5267/rewind-letterboxd/actions/runs/46375577844) passed both `verify` and clean migration replay jobs on PR #78 head `838be6947bde9ee283800a16ca6d4f90ba4c7b45`.
- This only changes the PR branch. No production deploy, database migration, Auth setting, or data was changed. Production runtime confirmation of the fix requires a later approved deploy; hosted signup/recovery and two-account checks and route-by-route Figma acceptance remain release gates.

## Auth recovery Figma regression suite — local — 30 November 2026

- Ran `auth-recovery-figma.spec.ts` against a Vite server launched from this worktree. The initial port-3000 run had connected to a different worktree and produced a misleading 8px offset; the source worktree was isolated on port 43211 for reliable verification.
- Fixed the test's style-readiness race by waiting for the global CSS reset before measuring desktop geometry. Updated the recovery fixtures to mock Supabase's hosted `/auth/v1/recover` endpoint (including its redirect query) and removed an expired-link test click on a disabled button; the latter now asserts the async invalid-session state directly.
- The focused UK/EN recovery and Figma suite passed **13/13**. These are local mocked UI/client checks only; no real email was sent and no hosted Auth settings, account, production data, or deployment changed.

## Hosted Supabase recovery-token expiry — local regression — 30 November 2026

- A new fixture reproduced the live client path where Supabase Auth returns HTTP 401 with `session_expired` while `updateUser` is saving a new password. Before the fix, the page showed the generic network-failure message instead of identifying the expired recovery link; the regression failed with that exact mismatch.
- `ResetPassword` now uses the Supabase Auth error type guard and maps Auth session/token expiry errors (401/403, `bad_jwt`, `otp_expired`, `session_expired`, `session_not_found`, or missing Auth session) to the localized invalid-link state. Network/server errors continue to use the retryable generic message; legacy API HTTP 400 behavior is unchanged.
- Verification: the recovery/Figma suite passed **14/14**, `supabase-auth-redirects.spec.ts` passed **11/11**, and `npm run verify:build` passed (TypeScript plus Vite production build). All Auth requests were intercepted by local fixtures; this does not substitute for the still-open real hosted email/callback test. No hosted account, Supabase setting/data, or production deployment changed.

## Public-profile desktop Figma shell — local recheck — 30 November 2026

- Re-ran `public-profile-desktop-figma.spec.ts` against a Vite server started from this worktree: **1/1 passed** for READY public profile frame `238:596`. The fixture verified the 1440px hero width/1020px height, 265px avatar fallback, 1200×79 profile rail, 12 watched-film posters at 174×260, and zero horizontal overflow.
- This closes a fresh local shell-geometry check only. It uses synthetic content and does not prove live profile records or Figma sample identity/artwork parity; production data was not modified.

## Auth callback allowlist and release verification — local/hosted settings check — 30 November 2026

- In the Supabase Dashboard, verified all four exact `codex-motion-system.rewind-site-preview.pages.dev` callbacks are already saved: UK/EN `/login/` and UK/EN `/reset-password/`. The Site URL remains `https://rewind-site-preview.pages.dev/`; no Auth setting was changed.
- Re-ran the current worktree checks on dedicated Vite ports: recovery/Figma **14/14**, Auth redirect/callback UI **11/11**, and `npm run verify:build` (TypeScript + Vite build) passed. An initial test invocation used the default port 3000, which belonged to a different worktree and produced misleading failures; the current worktree run passed on its own port.
- Repaired the stale migration paths and missing catalogue-schema fixtures in `scripts/verify-supabase-edge-local.ps1`, including the publication flag, original language, crew credits, producer tables, and the deny-by-default admin helper. Added the environment-read permissions required by Deno's explicit allowlist. The disposable PostgreSQL harness then passed end to end: **83 Edge handler tests**, `deno check`, RLS on all **18 fixture tables** with **12 catalogue SELECT policies**, cross-user access/admin-escalation denials, and restricted-role HTTP reads for genres, search, movie details, actor search/filmography, and director search/filmography. Temporary Docker resources were removed by the harness.
- The hosted recovery request had already been delivered to the mailbox and verified in Inbox. The one-time recovery link has not been opened, so callback/session behavior on the hosted site remains unverified pending the owner's separate confirmation; no password was changed. No production deployment or database/data change was made.

## Stable Cloudflare production public smoke — 30 November 2026

- Fresh read-only GETs to the stable Cloudflare Pages host returned **200** on 18 UK/EN routes: home, film discovery, login, registration, forgot/reset password, community, journal, and about. Every response included `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and CSP `frame-ancestors 'none'`.
- The hosted Supabase Edge `GET /api/genres` returned **200** with 17 genres. The public TMDB discovery endpoint returned **200** for pages 1 and 1250, eight items each, with TMDB's reported `totalResults` capped at 10,000. This verifies API-backed browsing and page bounds, not a full TMDB mirror or automatic bulk import; individual movie imports remain an explicit authenticated flow with a per-user quota.
- All requests were read-only. No user/account data, production content, Supabase settings, or deployments were changed.

## Search and popular-list regression follow-up — local — 30 November 2026

- Fixed the authenticated quick-add fixture in `global-search-responsive.spec.ts`: the scenario now seeds the same hosted Supabase session used by the rest of the E2E suite and returns the matching profile from its single API mock. This removes an overlapping route-handler race and ensures the test exercises the authenticated failure/retry flow.
- Verification on a dedicated Vite port: the targeted quick-add scenario passed, then `films-discovery-search-figma.spec.ts`, `global-search-responsive.spec.ts`, and `public-lists-popular-figma.spec.ts` passed **27/27** together. `npm run verify:build` passed TypeScript and the production Vite build; `git diff --check` passed.
- This is local test-fixture maintenance only. No product behavior, hosted Auth setting, Supabase data, or deployment changed.

## Hosted-auth admin and self-deletion UI regression — local — 30 November 2026

- The `.env.development.local` default enables Supabase Auth. Four Admin E2E files were still relying on `/api/users/me` alone, so in the current production auth mode they rendered the guest route. Updated them to seed the standard hosted Supabase test session before exercising their existing API fixtures.
- Added a hosted account-deletion UI flow with intercepted test requests: cancel sends no request, an incorrect password preserves the signed-in page, and successful confirmation signs out and returns home. No live account is deleted.
- On a Vite server with `VITE_SUPABASE_AUTH_ENABLED=true`, the four Admin suites plus the account-deletion UI scenario passed **6/6**. `npm run verify:build` passed TypeScript and Vite build. Existing Edge handler tests cover password verification, deletion RPC ordering and unconfigured credentials; this browser fixture does not verify live email, Supabase Auth cleanup or production database cascades.
- A broad 913-test run was stopped after the first 24 exposed environment mismatches: Cloudflare headers are not emitted by Vite dev, legacy API integration tests require the local Spring service on port 8081, and some older fixture suites lacked hosted sessions. It was not a full-suite pass. Production security headers were verified separately by the stable-host public smoke above.
- No production setting, Auth account, database data or deployment changed.

## Hosted-auth E2E follow-up CI and preview connectivity — 30 November 2026

- PR #78 commit `d65436f6376fafd7daf3060474f8534a7932f65d` passed GitHub Actions run [46392515611](https://github.com/anton5267/rewind-letterboxd/actions/runs/46392515611): both `verify` and `supabase-migration-replay` completed successfully. Verification included MySQL backend tests, Cloudflare Pages build configuration, writer routes, Supabase Edge API and isolated PostgreSQL flows, TMDB crosswalk, frontend typecheck/build, HTTPS proxy configuration, and clean migration replay.
- Read-only Supabase Edge preflight for `GET /api/genres` returned **204** and echoed `Access-Control-Allow-Origin: https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev`. The four exact Auth callback URLs for this branch preview had already been confirmed present in Supabase Auth allowlist; no Auth configuration was changed.
- Cloudflare Pages deployed commit `86e0fc3` successfully to [immutable preview](https://3de619d9.rewind-site-preview.pages.dev/) and the branch preview. After retrying transient TLS resets, all nine checked UK/EN routes (home, login, registration, forgot password, reset password) returned **200** on the branch preview. `/uk/login/` returned `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and CSP `frame-ancestors 'none'`. The hosted Edge `GET /api/genres` returned **200** and echoed the exact preview Origin. This is a focused preview smoke, not a full route or signed-in acceptance.
- The PR remains open and unmerged. Real hosted email confirmation/recovery callbacks, controlled private two-account flows, remaining route-by-route Figma acceptance, and final production release gates remain outstanding. No production deployment, database/data change, or Auth setting was made.

## TMDB in-app movie preview implementation — 30 November 2026

- Added a public, localized read-only `GET /api/tmdb/movies/{tmdbId}?language=uk|en` through the existing Edge Function so the TMDB credential remains server-side. The normalized response uses a bounded in-memory cache and five-minute browser/shared cache policy. Browsing a TMDB result does not write to the REWIND catalog or a user's lists.
- Added the UK/EN `/films/tmdb/:tmdbId` page with overview, artwork, release year, runtime, TMDB rating, genres, cast, directors, trailer link, visible attribution, loading/error/retry states, and a responsive layout. Search, discovery, and featured TMDB cards now open the in-app preview.
- Import remains behind a signed-in, explicit “Add to my Watchlist” action and routes to the created REWIND film. Local Playwright fixtures confirmed guest read-only behavior and login return, mobile width 320 without horizontal overflow, 404 retry recovery, and authenticated explicit import (**3/3**). Deno Edge handler/provider suites passed **101/101**, `deno check index.ts` passed, and `npm run verify:build` passed. GitHub CI run `46400291415` passed both `verify` and isolated migration replay for commit `3b3cbb9`; Cloudflare Pages deployed that head to immutable preview `https://b037644c.rewind-site-preview.pages.dev/`. Cloudflare preview E2E fixtures on the equivalent app build confirmed guest and authenticated explicit-import flows (**2/3**); the remaining test navigation was interrupted by a TLS connection reset. These are intercepted fixtures, not real production writes. Full hosted UI acceptance remains unconfirmed.
- This is local implementation evidence only. No production deployment, Supabase Auth/configuration change, database write, user-list write, or TMDB bulk import was performed.

## TMDB preview live dependency check — 30 November 2026

- Opened the current branch preview at `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/uk/films/tmdb/550`. The localized app route loaded, then displayed its user-facing “Не вдалося завантажити сторінку фільму з TMDB.” error and Retry action.
- Read-only Supabase dashboard inspection showed production `rewind-api` last deployed 17 hours earlier. Its deployed `http/routes/tmdb_catalog.ts` contains Search, Discover, and Import paths but does not contain the new movie-detail route. Function logs recorded `OPTIONS /api/tmdb/movies/550?language=uk` → **204** and `GET` → **404** at 11:46:58, confirming the preview error is the missing deployed Edge route rather than the frontend route or its error handling.
- The four approved `codex-motion-system.rewind-site-preview.pages.dev` Auth redirects were visible in the live Auth URL allowlist: UK/EN login and UK/EN reset-password. No Auth configuration was changed. The Supabase MCP and a direct local Edge request failed to connect from this runtime; dashboard evidence was read-only.
- Dashboard logs also show one `GET /api/stats/watched-films` → **500** at 11:21:21 and successful 200 responses elsewhere in the displayed window. This matches the already documented intermittent pooled-role `42501` incident; the individual log entry has no SQL detail. The fix is in PR #78, while production still runs the older Edge deployment and must be rechecked after its release gate is cleared.
- No Edge deploy, production schema/data/Auth change, or production frontend deploy was made. The TMDB detail page remains unavailable in hosted preview until its compatible Edge route is released; this is an explicit open release gate.

## Supabase Edge v78 and Cloudflare Pages deep-link acceptance — 30 November 2026

- The previously missing public site-config route was absent from deployed Edge v77. The production migration history had 66 of the 73 current repository migrations. Applied the seven outstanding migrations through Supabase, including the narrow four-key `site_settings` Edge read policy, admin delete safeguards, and the expanded notice-kind constraint. No user/content rows were edited. Supabase now records 73 migrations; the seven repository filenames were aligned to those exact recorded versions so future migration runs do not replay them.
- Deployed the reviewed PR #78 candidate as `rewind-api` v78, retaining the existing `verify_jwt = false` and import-map configuration. Hosted requests from the exact Cloudflare branch preview returned 200 for `/api/site/config`, `/api/stats/watched-films`, and `/api/tmdb/movies/550?language=uk`. The TMDB response supplied localized Fight Club details and the full cast/crew data.
- Cloudflare Pages was returning the application shell with HTTP 404 for direct frontend routes because the build script copied the root `index.html` to root `404.html`. Removed that copy step only from the Cloudflare build. Cloudflare's documented SPA fallback then returned HTTP 200 for `/uk/films/tmdb/550`, with the localized title and poster loaded; an unknown route returned HTTP 200 and the app's own branded 404 view. Branch preview: [codex-mobile-bio-editor-figm](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/uk/films/tmdb/550). The stable Pages host is still on the older frontend and continues to return 404 for this new route until PR #78 is released.
- PR #78 code head `70f3384` passed GitHub `verify` and isolated PostgreSQL migration replay in [run 46409789041](https://github.com/anton5267/rewind-letterboxd/actions/runs/46409789041); Cloudflare Pages preview deployment for the same commit succeeded. The Supabase Preview check is skipped because the Free project has no branch database.
- The four previously approved `codex-motion-system` UK/EN login/reset callbacks were already present; Auth settings were not changed. Hosted email confirmation/recovery round trips, private two-account acceptance, full route-by-route Figma parity, and production frontend merge/deploy remain open.
## Local fixture and responsive regression recheck — 30 November 2026

- Запустив змінені Playwright-файли на окремому Vite-сервері `127.0.0.1:43212`: `accessibility.spec.ts`, `movie-action-sheet-mobile-flow.spec.ts`, `newsletter-subscription-flow.spec.ts` і `service-pages-responsive.spec.ts`.
- **22/23 пройшли.** Єдиний збій — `static app sends baseline browser security headers`: локальний Vite не віддає Cloudflare Pages `_headers`, тому `X-Content-Type-Options` відсутній. Заголовки на Pages окремо перевірялися в live smoke; цей локальний збій не є підставою послаблювати production assertion.
- WCAG 2.2 target-size аудит пройшов на 18 маршрутах; ActionSheet пройшов UK/EN на ширинах 320–1440px без горизонтального переповнення; newsletter save/reload/disable пройшов UK/EN; усі responsive/Figma сценарії Service pages пройшли. `npm run verify:build` і `git diff --check` пройшли.
- Fixture-backed write-запити були перехоплені. Vite показав тимчасові TLS reset-и на read-only API proxy запитах під час публічної перевірки маршрутів; тести не створювали production контенту чи акаунтів. Це локальний UI/build доказ, а не hosted Auth чи release acceptance.

## Latest PR head and Cloudflare preview smoke — 30 November 2026

- Pushed commit `5b61c94b531cc438c95471dbbcf33754b5c39e6f` to PR #78. GitHub `verify` and isolated PostgreSQL migration replay both succeeded in [run 46428343152](https://github.com/anton5267/rewind-letterboxd/actions/runs/46428343152); the Cloudflare Pages preview deployment check succeeded for the same head. The preview is [codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev](https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/).
- Read-only Playwright browser smoke loaded the UK homepage and `/en/help`; the latter returned HTTP 200 and included `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and Content-Security-Policy.
- Expanded the preview smoke to the 18 public UK/EN routes listed in `accessibility.spec.ts`, at 320px, 768px, and 1280px: all 54 route/viewport combinations returned HTTP 200, exposed one `main` and one `h1`, and had no horizontal overflow.
- The live `/uk/films` catalogue rendered 51 TMDB results and the first eight poster images loaded. Direct TMDB detail routes `/uk/films/tmdb/550` and `/en/films/tmdb/550` returned HTTP 200, localized Fight Club correctly, and loaded the poster and credits images. The guest detail view showed sign-in before the watchlist import action; no REWIND movie or user-list write was made.
- At 390px viewport width, `/en/help` had no horizontal overflow and the five compact primary service footer links measured 24px high. This smoke is narrow deployment evidence, not an exhaustive route-by-route, authenticated, email, or private-data acceptance.
- The four approved Auth callback URLs were already present in Supabase; no Auth, database, production-content, or stable production frontend change was made. PR #78 remains open while route-by-route Figma acceptance and hosted signup/confirmation/recovery and controlled private two-account flows remain release gates.

## Ukrainian guest Home hero responsive fix — 30 November 2026

- Reproduced a UK-only desktop layout bug on the previous preview: fixed English Figma title/CTA coordinates placed the six-line Ukrainian title over the CTA and below the 844px hero. Added a responsive UK layout using normal flow while retaining the English READY frame’s exact positions.
- Added a regression to `home-guest-hero-figma.spec.ts` asserting an 8px minimum separation and that the CTA remains inside the hero at 320, 393, 768, 1024, 1280, and 1440px. Focused local fixture E2E passed **1/1**; `npm run verify:build` and `git diff --check` passed.
- Cloudflare preview for `5bafbc9815d85a7261221f17c37bc9076c823ed3` deployed successfully. Live browser measurements confirmed a 22px gap at 320/393px and 28px at 768–1440px, CTA within the hero at every width, and zero browser console errors. GitHub `verify` and isolated PostgreSQL migration replay succeeded in [run 46433963494](https://github.com/anton5267/rewind-letterboxd/actions/runs/46433963494).
- This is preview-only frontend behavior. No stable production deploy, database/Auth change, account creation, or production-content write was made.

## Hosted signup confirmation and recovery request — 30 November 2026

- Completed a real Supabase signup confirmation from the PR #78 Cloudflare preview. The confirmation screen's explicit action returned to the localized Films route; a read-only aggregate check confirmed the test account is marked confirmed. No password or account profile was changed.
- Submitted the hosted forgot-password form for the controlled test account. The UI returned the generic success state; the owner then tested the recovery email and confirmed the message arrived and the password recovery worked. This callback/password-change result is owner-confirmed, not independently captured in this session.
- A read-only Auth lookup found that both owner-provided test addresses already correspond to existing users. I created no additional accounts and did not reset or change either password. Because this session has no authenticated access to both existing accounts, hosted two-account persistence/privacy acceptance remains unverified; disposable PostgreSQL RLS evidence does not replace it.
- Auth settings/templates, production frontend, database schema, and user/content rows were not changed. The signup confirmation changed only the controlled test account's email-confirmed state. The PR remains open and unmerged.

## Figma and production release checkpoint — 30 November 2026

- PR #78 remains open at `fc123ea87fffe4ab0c8e4823673fe63e43cec6c3`; the GitHub Actions `verify` run [46475873153](https://github.com/anton5267/rewind-letterboxd/actions/runs/46475873153) succeeded. No production Pages or Supabase changes were made in this checkpoint.
- The Figma parity matrix contains 574 rows: 167 READY (161 visible, 6 hidden) and 221 visible DRAFT. Every READY/DRAFT row has a route candidate and review note. This establishes inventory/documentation coverage; it does not by itself prove current runtime acceptance for all rows.
- The visible READY Admin Settings frame `1404:4076` includes site name, locale/time zone, logo, publication policy and limits, colors/font, cache, and backup controls. The app currently exposes four persisted settings (`site_name`, `default_locale`, `maintenance_mode`, `journal_enabled`); the other source controls are intentionally not represented as working settings because their behavior and backend contract are undefined. This remains a concrete Admin Settings parity/product gap.
- Read-only Supabase issue coverage reported security, performance, and health checks complete with one warning: leaked-password protection is disabled. Supabase documents this feature as Pro-and-above, so it remains unavailable while the project stays on Free ([password security](https://supabase.com/docs/guides/auth/password-security), [plan comparison](https://supabase.com/pricing)). No setting was changed.
- The owner confirmed two simultaneous authenticated sessions are unavailable and asked to continue without live two-account testing. No passwords were requested or stored. Existing CI separately replays repository migrations and runs the Edge API against disposable PostgreSQL 17 with owner, actor, and admin identities; the API harness checks owner isolation, hidden-row denial, private conversations, recipient-scoped notifications/read receipts, follow/block behavior, and cleanup. This is the available authorization evidence, not live hosted two-account proof.

## Reset password visibility control — 30 November 2026

- The owner confirmed the hosted recovery flow worked and reported that the reset form lacked a show-password control. Added separate reveal/hide buttons for the new-password and confirmation fields, reusing the existing localized labels, 44px shared control styling, and `aria-pressed`; each field's visibility state is independent.
- Added UK/EN E2E assertions for concealed defaults, accessible labels/states, independent toggling, and no accidental form submit. The test first failed because the controls were absent; after implementation, the full recovery/Figma file passed **16/16**. The reset UTF-8 boundary scenarios passed **2/2** after correcting their API fixture to use 503 for retryable server failure (400 intentionally means invalid recovery link). `npm run verify:build` and `git diff --check` passed.
- Independent review found that the initial no-submit assertion ran with empty fields and a disabled submit button. The UK/EN test now fills valid matching passwords before toggling; both cases passed against this worktree's dedicated Vite server (**2/2**). A first rerun against the default stale server on port 3000 had no toggles and was discarded. The first broader `password-validation.spec.ts` run exposed a stale profile-form submit selector and used hosted Auth with local API fixtures; the suite was later corrected and re-run in local-auth mode as recorded below.
- No production deployment, Auth configuration, database, or account data was changed by this UI fix. The feature remains in the open PR #78.
- PR #78 head `6188282` passed isolated PostgreSQL migration replay and deployed successfully to the Cloudflare branch preview `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/`. Live UK preview verification confirmed both show-password controls are present, and toggling the first changes only the first field. No password was entered or changed. GitHub Actions run `46451627042` passed both `verify` and `supabase-migration-replay`.
- Fresh browser comparison on 30 November: stable production `/uk/reset-password/` contains no show-password controls, while the branch preview contains both localized controls; clicking the first on preview changes only the first input from `password` to `text`. This confirms the owner's missing-eye report is a release-version difference: the candidate fix is present, but PR #78 has not reached production. No password was entered, no reset link was consumed, and no Auth or user data was changed.
- Re-ran `password-validation.spec.ts` in a dedicated local-auth Vite instance (`VITE_SUPABASE_AUTH_ENABLED=false`) after correcting its profile submit locator: the real submit button is nested in `#settings-form-authentication`, not associated with a `form` attribute. Focused UK/EN profile checks passed **2/2**; the complete suite passed **11/11**. The first attempt used hosted Auth while the suite's API fixtures were designed for local `/api` routes, so those results are not treated as product failures. No hosted account or data was used.

## Profile password visibility — 30 November 2026

- The owner confirmed that the recovery email arrived and changing the password worked. The previously reported missing eye is a stable-versus-preview difference: current production `/uk/reset-password/` has no visibility buttons, while the PR preview has one for each reset field. On preview, clicking the first button changed only the first field from `password` to `text`; the confirmation field remained hidden. No recovery token was consumed and no password was entered during this check.
- Added independent visibility buttons for current, new, and confirmation passwords in the signed-in profile settings. The UK/EN Playwright cases verify hidden defaults, localized accessible names, independent toggling, `aria-pressed`, and no password API request. The full `profile-password-feedback.spec.ts` passes **6/6**; `npm run verify:build` and `git diff --check` pass.
- Reopened the default desktop reset frame `5425:4677`; it has no eye icons (the READY login source does). The recovery-form eye is therefore documented as an owner-requested implementation addition inside the existing field bounds, not exact Figma parity. The handoff and matrix record this distinction; the Figma file was not edited.
- Commit `f837253` in PR #78 passed GitHub `verify`, isolated PostgreSQL migration replay, and Cloudflare Pages preview deployment ([Cloudflare check](https://github.com/anton5267/rewind-letterboxd/runs/142040520647), [all checks](https://github.com/anton5267/rewind-letterboxd/commit/f837253717c8f4571f76b1ef550c9cbe6f058fa8/checks)). The deployed branch preview shows both reset-password controls; live click verification confirmed only the selected field becomes visible. Stable production remains unchanged until the broader Figma and hosted private-data release gates pass. No Supabase settings, schema, user records, or production content changed.

## Guest Home heading accessibility — 30 November 2026

- Lighthouse had found a real heading-order defect on guest Home: the Figma release heading was `display:none`, leaving movie-card H3s directly after the page H1. Added a screen-reader-only, localized H2 (“New on Rewind” / “Нове у Rewind”) while retaining the artwork-only visual design and preventing layout flow changes.
- Added a regression assertion for the accessible H2 and axe `heading-order`. The focused guest Home UK/EN Figma fixture passed **1/1** after first confirming that the new heading assertion failed against the old implementation. `npm run verify:build` and `git diff --check` passed.
- PR #78 head `6df08a440454e4cbaec80d3f47accd2146477a6c` passed GitHub `verify`, isolated PostgreSQL migration replay, and Cloudflare Pages preview deployment. Live branch preview confirms the accessible H2 precedes all release-card H3s, all six posters load, and the first card remains at the Figma vertical coordinate. This is a preview check; stable production has not been updated.
- After the documentation-only follow-up at head `7dc9c006ab0715ee06d7175e8bd9615f8b75c0f6`, mobile and desktop Lighthouse audits on the branch preview both scored Accessibility **100** and Best Practices **100**. Mobile CLS measured 0.04 in one Lighthouse navigation; desktop reported no CLS failure. SEO's `is-crawlable` failure is expected because Cloudflare branch previews are intentionally blocked from indexing. The stable production frontend remains unchanged.

## Focused release regression cohort — 30 November 2026

- Re-ran the 93 E2E cases across 13 changed files against the isolated local Vite server and API fixtures: **93/93 passed**. This includes UK/EN password-visibility toggles, keyboard access to Home list cards, member/guest Home, UK mobile profile navigation, bio edit/public display, profile media/settings, notifications, messages, and empty-list geometry.
- The previous 186/195 cohort's nine failures are accounted for: three public-list cases passed after correcting the mobile empty-list geometry and comments-panel assertion; Dune artwork passed on the current candidate; Home list fixtures now intercept the hosted Edge API route and use semantic selectors; mobile profile now exposes the watched tab while hiding watchlist from the four-item phone nav; bio tests now seed isolated hosted-auth fixtures and use the actual localized “Save changes” control.
- `npm run verify:build` passed (`tsc --noEmit` and Vite production build), and `git diff --check` passed. All API writes were fixture-intercepted; production, Supabase Auth/database, and user data were untouched. The two-account live test remains unavailable by the owner's instruction to continue without it.
- The password eye is present and keyboard-operable in the PR preview candidate; stable production still serves the pre-PR reset form. Deploying the change requires merging PR #78 after its release checks.

## Admin Settings source and local state recheck — 30 November 2026

- Re-read the current READY desktop Figma node `1404:4076` through the connected Figma design context and captured its rendered 1440×2378 source. It contains thirteen labeled setting groups/actions: site name, language/time zone, logo upload, publication policy, monthly review/list limits, character limit, five color choices, site font, cache update interval, and backup frequency. Its example values do not define runtime validation or data semantics. The live admin settings API/schema still support only `site_name`, `default_locale`, `maintenance_mode`, and `journal_enabled`; adding other controls without a contract would create behavior the design does not specify. Existing mobile DRAFT Settings is the four-field supported API view.
- Focused local Playwright command `npm run test:e2e -- tests/e2e/admin-settings-mobile-figma.spec.ts tests/e2e/admin-settings-mobile-states-figma.spec.ts` passed **4/4** against a dedicated Vite server and API fixtures: UK/EN main screen, loading, load error, and save error. The Vite log also recorded connection resets for background `/api/auth/csrf`, `/api/site/config`, and unread-count proxy requests as the isolated server shut down; those routes are outside the Settings assertions and are not accepted as hosted/product failures. No production API, Supabase database, or user data was changed.
- Matrix structure audit confirmed 574 rows, no missing or duplicate stable node IDs, and, for all 382 visible READY/DRAFT rows, a route candidate and non-empty review note. This checks inventory and documentation fields only; it does not prove rendered visual acceptance. Exact open concerns remain documented in the matrix/handoff, especially the desktop Admin Settings runtime-contract gap and the dimmed/ambiguous Following source.
## Reset-password visibility on the current branch preview — 30 November 2026

- Opened the active branch preview at `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/uk/reset-password/`. The public site-config API request returned **200** with the exact branch origin in `Access-Control-Allow-Origin`.
- The recovery form exposes two labeled show/hide buttons. Clicking the first changes `#reset-password` from `type=password` to `type=text` while `#reset-password-confirm` stays concealed; the second control is independently available. No password was entered and no form was submitted.
- Read-only comparison against the stable Cloudflare production URL `https://rewind-site-preview.pages.dev/uk/reset-password/` confirms its current form still has no visibility buttons. This explains why the owner does not see the change on the public site: the fix is in the open PR, not yet deployed to production.
- The immutable build preview `33bad9ec.rewind-site-preview.pages.dev` is not in the exact-origin CORS allowlist and its API request is rejected. It can render static UI but is not the correct link for full preview review. Use the branch preview URL above. No production service or data changed.

## TMDB catalogue and direct movie page — branch preview — 30 November 2026

- On the current PR branch preview, `/uk/films/` loaded the REWIND catalogue and an automatic TMDB popular-movies feed. The feed showed eight film cards with all eight poster images decoded; details links route to localized `/films/tmdb/:id` pages. Guest actions ask the visitor to sign in before adding a film.
- Opened TMDB movie `872585` (Oppenheimer) directly at `/uk/films/tmdb/872585/`, without a corresponding REWIND film record. The page loaded the Ukrainian title, 2023 metadata, description, genres, cast, director/crew, rating, TMDB attribution, and poster (`naturalWidth=500`). This is read-only TMDB retrieval; no movie import or database write occurred.
- This confirms direct discovery/detail coverage on the branch preview, not production release or completeness of the TMDB catalogue. The production frontend remains unchanged until the approved design/release gates are complete.

## Global search TMDB fallback — local candidate — 30 November 2026

- Reproduced the empty-state issue before the implementation: with a successful empty REWIND film result and the Films category selected, the browser remained on `/en/search?q=The%20Godfather&tab=films` instead of continuing to TMDB.
- Added a guarded redirect only after the current query/language/retry request succeeds, for a query of at least two characters, selected Films category, and zero REWIND movie matches. It reuses the localized `/films?q=…` page and its current TMDB search. Local matches and other categories keep their existing routes; errors and stale responses cannot trigger the redirect.
- Playwright `search-controls.spec.ts` passed **18/18** against the dedicated local Vite server and API fixtures. Coverage verifies the TMDB result link, preserved localized route and query, no import POST, local-match behavior, and no redirect for a short query, failed request, stale response, or Users category. The first matching test failed on the pre-change baseline as expected.
- After push at head `291afd8f790ef073b8babf1cd699ed36c713f85c`, Cloudflare Pages deployed successfully. Both GitHub `verify` jobs and both isolated PostgreSQL migration-replay jobs passed in [run 46505740626](https://github.com/anton5267/rewind-letterboxd/actions/runs/46505740626); Supabase Preview was skipped because this branch has no Supabase DB preview branch.
- Live branch-preview check on `/uk/search?q=The%20Godfather&tab=films` confirmed the automatic redirect to `/uk/films?q=The%20Godfather` and eight localized TMDB results, including the localized “Хрещений батько”. Network inspection showed only GET requests to global search, local catalog, genres, and TMDB search. Console errors/warnings: 0. No movie was imported.
- The deployed reset-password page was also rechecked: clicking the first visibility button reveals only the first field; the confirmation field remains concealed. No recovery token, password, or form submission was used.
- `npm run verify:build` passed TypeScript and the Vite production build; `git diff --check` passed. No Supabase writes or production changes occurred. PR #78 remains open and unmerged; the stable production frontend is unchanged.
- A separate read-only live accessibility audit used the existing `accessibility.spec.ts` against the branch preview. All six scenarios passed at least once; the two full-file runs intermittently received `ERR_CONNECTION_RESET` while serially navigating to `/uk/home`. The two affected checks then passed in focused reruns. A direct HTTP HEAD to `/uk/home` returned **200**. No reproducible page/accessibility failure was found; this records transient preview/runner instability rather than a clean six-test single-run pass.

## Latest PR head and desktop no-match Figma check — 30 November 2026

- PR #78 head `f8249f7c75c7b022b15247e34dac3f41fed69097` is open and unmerged. At this exact SHA, Cloudflare Pages Preview deployed successfully, both GitHub `verify` jobs and both isolated PostgreSQL migration replay jobs succeeded ([run 46508162879](https://github.com/anton5267/rewind-letterboxd/actions/runs/46508162879), [run 46508153539](https://github.com/anton5267/rewind-letterboxd/actions/runs/46508153539)). Supabase Preview was skipped because no Supabase database branch is linked to this PR.
- Compared live `/en/search?q=duna123` with READY Figma desktop no-match frame `1480:5809` at a 1440px browser viewport. The page has a 1425px content viewport because the vertical scrollbar consumes 15px. The empty-state heading begins at y=376.8, hint at y=514.7, CTA at y=609.5, and footer at y=774.5. Source anchors are y=377, 515, 610, and 774; each difference is under 1 CSS px and matches the existing tolerance. Document height is 1039px and there is no horizontal overflow (`scrollWidth=clientWidth=1425`). No code change was needed.
- The site remains on the review branch preview. Stable production has not been changed; the show-password controls and other PR updates will reach it only after release acceptance and merge.

## Desktop Films Discovery with empty community feeds — 30 November 2026

- Rechecked the branch preview `/en/films/discover` at a normal 1440×900 viewport. The popular section border begins at y=408, its heading at y=432, six posters at y=514, and Just Reviewed at y=943. READY Figma `1480:6235` places the section at y=414, the heading at y=432, posters at y=514, and Just Reviewed at y=944. Thus content anchors align; the top border is 6px higher and the next section is 1px higher.
- Recent reviews, popular reviews, and Crew Picks currently return empty live feeds. Their empty-state sections naturally collapse, so later headings appear above their populated Figma positions. This is the expected empty-data layout; no sample content was added.
- At 1440×900, the main page ends at y=1680 and the footer starts at the same coordinate, after the page's 92px bottom padding. The earlier apparent 1,133px gap came from comparing inside a 2722px-tall viewport matching the populated Figma frame, which makes the page's `min-height: 100vh` stretch to that viewport. It is not a layout defect at a normal browser height. The populated source's later section positions and footer art remain unverified against live data because those feeds are empty.
- This was a read-only preview check. No code, production, Supabase, or user data changed.

## TMDB direct film details at narrow mobile width — 30 November 2026

- Opened preview `/en/films/tmdb/438631` (Dune) without a corresponding REWIND catalog result, at 1440px and 320px browser widths. The film preview displays poster, title, metadata, genres, synopsis, trailer/TMDB links, cast and production information; all 13 poster/cast images loaded.
- At 320px, document width is 305px within the 320px viewport (15px browser scrollbar); no horizontal overflow. The page shows localized mobile navigation and keeps its details in normal vertical flow.
- The page's only non-static network requests were GET `/api/site/config` and GET `/api/tmdb/movies/438631?language=en`, both HTTP 200. Browser console reported 0 errors and 0 warnings. Guest action leads to sign-in; the movie is not imported automatically.
- Read-only preview check only. No account, catalog, Supabase or production data was changed. This custom TMDB preview route has no corresponding READY Figma frame, so it is not claimed as Figma pixel parity.

## Own profile desktop Followers avatar alignment — 30 November 2026

- Compared READY Figma frame `363:411` to the local own-profile Following/Followers implementation. The desktop `reviewerRow` padding override added 15px above every avatar and identity; set its vertical padding to zero and preserved the 73px/69px horizontal insets.
- The desktop fixture E2E passed **1/1** against this worktree's Vite server on port 3037. Both views render 16 rows at 110px cadence; all 16 avatar tops align with their row tops from y=1529.5 to y=3179.5, the first identity is at y=1543.5 (Figma y=1542), pagination begins at y=3370.5, and the footer at y=3598.5. The avatar fixture covers both source portraits and missing-image silhouettes; the page has no horizontal overflow at 1440px.
- The focused Followers/Following mobile fixture suite passed **2/2** at 393×852 after adding the hosted-auth fixture setup it lacked; no production auth was used. `npm run verify:build` passed TypeScript and Vite production build (436 modules).
- An initial run used the unrelated Vite process on port 3000 from `rewind-release-review`; reruns explicitly targeted port 3037 for this worktree. No external Vite process was stopped. No deployment, Supabase, Auth account or production data changed.

## Global Search READY route/state recheck — 30 November 2026

- Against this worktree's Vite server on port 3037, `global-search-responsive.spec.ts` passed **24/24**. Coverage includes UK/EN mobile landing and empty states, condensed and expanded All results, separate Films/Reviews/People/Tags/Lists/Journal categories, desktop category layouts, quick-add behavior, keyboard focus, 393–1440px overflow checks, and source-backed fixture artwork.
- Supporting desktop/no-match/alignment/populated-Journal specs passed **15/15**, and `search-controls.spec.ts` passed **18/18**, including loading, query errors/retry, stale responses, focus return, mobile filter keyboard behavior and the explicit TMDB search handoff without importing a film. Total focused search checks: **57/57**.
- The first supporting run found five failures in stale test selectors that expected `article > a`. The current `GlobalSearch` markup wraps the link in `.posterFrame`; updated only the two E2E selectors to target `.posterLink` inside each article. The rerun passed **15/15**. No product UI or API code changed.
- All result content and imagery in these source-parity checks came from deterministic Playwright fixtures; no production result-set or artwork parity is claimed. No Supabase write, deployment or production change occurred.

## Search category picker Figma parity — 30 November 2026

- The visible shared component `1480:6217` specifies an in-page dark popup (`#282828`, `#4d4d4d` border, 20px radius, 160×250px source panel). The previous invisible native `<select>` delegated its open UI to the browser/OS. Replaced it with a localized keyboard-operable listbox anchored to the existing category prompt; the mobile filter icon opens the same popup. Product-specific Users, TMDB People, and the explicit TMDB catalog action remain available; the menu scrolls within the Figma 250px height cap.
- Six focused E2E files passed **58/58**: `search-controls.spec.ts`, `global-search-alignment.spec.ts`, `global-search-responsive.spec.ts`, `global-search-desktop-figma.spec.ts`, `global-search-no-match-responsive.spec.ts`, and `global-search-journal-populated.spec.ts`. They verify 393px popup geometry/color/radius, unchanged result position, no horizontal overflow, UK/EN options and counts, arrow/Home/End selection, Enter, Escape/focus return, outside click, URL history, and TMDB navigation without any film import. The category trigger has a 44px mobile hit target; its focused regression passed 1/1 after first failing against the former 24px control.
- This verifies the Figma shared component at its 393px viewport and local fixture behavior. The extra product options beyond Figma's seven categories intentionally scroll inside the same panel; no exact artwork or production data is involved. No Figma source, production frontend, Supabase, or user data changed.

## Owner-confirmed hosted recovery and current PR status — 1 December 2026

- The owner confirmed the complete recovery flow: the email arrived, its link worked, and the new password was saved. This is owner-reported acceptance; no real recovery token or password was captured in this session.
- At this evidence capture, GitHub reports PR #78 open and unmerged at head `96a2ec9d70e9c197724730808d59ddf2501a1ab3`; it is documentation-only after code/acceptance head `084b5ab73a4fb5bc88b339b5bf80c0916fad7f15`. Actions runs `46689364299` and `46691443812` both completed successfully for `verify` and isolated PostgreSQL migration replay. Supabase Preview is skipped because the PR is not linked to a Supabase branch.
- Direct Playwright comparison on 1 December confirmed the reset form on stable production `https://rewind-site-preview.pages.dev/en/reset-password/` contains **0** password visibility controls, while the PR preview `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/en/reset-password/` contains two visible, independently operable 44×44 controls. Preview computed styles: white SVG stroke, white text color, dark translucent circular background, visible border and full opacity. No reset token was consumed, no password was entered, and no form was submitted. This confirms the owner's reported production gap and the candidate's visible fix.
- The candidate includes the independently operable show/hide controls and their visible eye, dark circular background, border, and keyboard-focus outline. Stable production remains unchanged until the remaining Figma/release gates are addressed. The READY Following frame's root opacity is still unresolved, and its normal-opacity product adaptation remains documented as provisional.

## Admin backup frequency and deployment runbook correction — 1 December 2026

- The READY Admin Settings frame shows Backup Frequency = Everyday. Added private admin setting `backup_frequency` with `daily` default, `weekly` (Monday UTC), and `manual` choices; the Admin API validates it, and the UK/EN settings UI saves it through the existing authenticated route. The workflow retains its daily 02:17 UTC trigger and reads this setting before scheduled runs; missing rows default to daily during rollout, while query errors/invalid values fail visibly. Manual backup always runs, independent of this value; restore remains a separate explicit dispatch. This is a local candidate only: GitHub scheduled events run only from the default branch and have not started because the workflow is unmerged. The time avoids the top of the hour; GitHub documents that scheduled runs can be delayed during high load. Standard GitHub-hosted runner usage is free for public repositories.
- Updated `docs/operations/DEPLOYMENT_POSTGRESQL.md` to reflect the latest recorded hosting/Auth configuration: stable production and Supabase Auth Site URL are Cloudflare Pages; GitHub Pages is the fallback. The prior runbook incorrectly called GitHub Pages canonical.
- Read-only Supabase MCP recheck confirmed `rewind-api` ACTIVE at v78 and 73 hosted migrations, latest `20261130111632_consolidate_public_site_settings_read_policy`. This implementation's migration has not been applied to production; no hosted function, setting, or data changed.
- No workflow was dispatched, no backup artifact was created, and no production/Supabase setting or data changed in this local edit. The migration and code are unmerged; the local frontend build does not validate the Edge runtime, workflow YAML, hosted migration or schedule behavior. [GitHub schedule behavior](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows) · [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage).

## Admin backup frequency and password visibility local build — 1 December 2026

- `npm run verify:build` passed in `frontend/`: TypeScript typecheck and Vite production build (436 modules transformed). `npx --yes deno@2.9.6 check index.ts` also passed in `supabase/functions/rewind-api`, type-checking the Edge entry point and imports. Neither check validates the migration against hosted PostgreSQL, the GitHub Actions workflow syntax/runtime, or hosted behavior.
- The recovery form contains independently labeled show/hide controls for the new-password and confirmation fields. Contrast/focus styling is in the local worktree, explaining the owner's report that the current production page still lacks a visible eye; this worktree revision has not been published.
- Updated the Figma handoff to distinguish the local Admin `backup_frequency` candidate from the four settings supported by the older deployed revision. The other Admin controls still need product contracts. `git diff --check` passes; only line-ending normalization warnings were reported.
- PR #78 remains open and production remains unchanged. No Supabase migration was applied, no workflow dispatched, no artifact created, and no Auth/password/account data was read or changed. The local backup-frequency candidate still needs CI validation, safe migration deployment and release acceptance before it can affect users.
## Create List READY mobile source review — 30 November 2026

Fetched current Figma context and screenshot for `1480:9542` (393×894). It confirms the empty Create List screen includes the complete form, settings, tags, film-add action, empty state, Cancel/Save row, and home indicator. Existing E2E assertions cover the principal source dimensions and vertical anchors, disable Save until a film is selected, and check responsive overflow; the test was not rerun during this review. This is source/code review evidence, not a fresh local runtime pass. No production, Supabase, or Figma content changed.

## Create List READY mobile populated state — 30 November 2026

Fetched current Figma context and screenshot for `1480:9606` (393×852). Four loaded source posters are visible below Add a film, each 79×116px, followed by title/year/rating and remove/reorder controls. This confirms the local source-fixture expectations in `list-create-draft.spec.ts`; its 7/7 pass is from 29 Nov and was not rerun in this review. The previous handoff sentence claiming the mobile frame had no posters was stale and has been corrected. No runtime, production, Supabase, or Figma content changed.

## TMDB Oppenheimer on-demand preview — 1 December 2026

- Reopened `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/uk/films/tmdb/872585` in a read-only guest browser session. The page rendered the localized Oppenheimer title, 2023 metadata, synopsis, genres, cast, director/crew, trailer and TMDB attribution without an error state.
- The Edge request `GET /api/tmdb/movies/872585?language=uk` returned **200**. The TMDB poster loaded from `image.tmdb.org` at 500×750. The only dynamic API requests were read-only `GET /api/site/config` and the TMDB details request; no import, Auth, list or database write occurred.
- This confirms users can open an Oppenheimer TMDB result without an Oppenheimer row in the REWIND catalog. It does not claim that a database-backed `/films/:id` page exists or that the TMDB image is pixel-identical to the test-only Figma export. The production catalog remains untouched.

## Password-eye contrast fix — preview reproduction and local verification — 1 December 2026

- Reproduced the owner's observation on the branch preview recovery form. Both accessible “Показати пароль” buttons were present, but computed styles used 68%-opacity white on a transparent background with no visible border. This made the eye affordance hard to notice against the dark input.
- The current local worktree renders a 44×44px control with solid white icon, a dark translucent circular background, a visible border, and a cyan keyboard-focus outline. In the local browser, clicking the first control changed only the new-password input to `type=text`; the confirmation remained `type=password`, and the label changed to “Приховати пароль”.
- No password was entered and no form was submitted. Follow-up at current PR head `084b5ab` confirmed that the high-contrast styling is in the preview candidate; stable production still serves the pre-PR form with no visibility controls. GitHub CI and isolated PostgreSQL replay passed for the candidate. Production remains unchanged pending the remaining release gates.

## Profile website round-trip and password visibility regression — 1 December 2026

- The desktop profile settings form already sent `website` to `PATCH /api/profile/me`, but the Edge parser/repository previously ignored the field. Added validated HTTP(S) parsing, authenticated reads from `rewind.user_social_links` where `platform='website'`, and transactional owner-scoped delete/insert using the existing table and RLS grants. An empty value explicitly removes the website row; omitted values leave it unchanged. No schema migration or new table is required.
- Updated the UK/EN profile settings E2E to edit Website, assert it is sent in the API body, and confirm the saved value returns after reload. `profile-settings-layout.spec.ts`: **2/2**. Edge `profile_names_test.ts`: **5/5**, including URL validation/clear and signed-in owner SQL scoping; Deno 2.9.6 `check index.ts` passed.
- Added a password recovery eye regression for both fields. The check against a pre-existing server on port 3000 failed because its rendered app was stale and lacked current button markup. Re-running on a fresh Vite server for this worktree on port 4321 passed **1/1**: both 44×44 controls are visible, have a dark background, and only the selected password input changes to text. The stale server was left untouched.
- `git diff --check` passed, with only existing CRLF normalization notices. These source and test changes remain local; no PR update, production deploy, Supabase write, or production password operation occurred.
- The complete `scripts/verify-supabase-review-rls.ps1` disposable integration run then passed on PostgreSQL 17 with local Auth/TMDB mocks. It replayed the current migration chain and verified Website owner read/write, public profile reflection, clear, unsafe URL rejection; Admin Settings now returns the five private rows, seeds `backup_frequency=daily`, rejects `monthly`, accepts `weekly`, and does not expose frequency through public config. The test harness had assumed four settings and a fixed first-key order; those checks now assert keys/values independent of order. Temporary test containers were cleaned up. Hosted Supabase, Auth accounts and production data were untouched.

## Profile Settings direct Figma source/runtime recheck — 1 December 2026

- Re-fetched direct Figma context and screenshots for READY desktop `251:430` (1440×2819) and phone `1043:2125` (393×1900); compared them to current local settings captures. Both present the same major profile/favorites/avatar/banner/Connections sections and responsive order. The phone frame keeps Cancel, Settings and Save at the top; current local flow does the same.
- The source shows four favorite-film sample posters while the local fixture has an empty favorites state. This reflects missing account records, not a component defect; no fake data was added. Hosted account favorites and exact production artwork remain unverified.
- The source desktop back action is arrow-only; the current UI includes a localized visible “Back to profile” label next to the same 30×30 icon. Kept for clear navigation while retaining the visual/source icon. The profile Website field now round-trips through the existing social-link row and is also read by Connections.
- No additional actionable UI mismatch was found in this comparison. Figma itself was read-only. The screenshot review is source/runtime evidence for these two frames only; it does not close the whole-site Figma audit or production data acceptance.

## Own list settings mobile Figma alignment — 1 December 2026

- Re-fetched high-fidelity design context and screenshot for READY `1033:6171` (393×852). It shows eight posters, tags, and Cancel/Save at y=760 without a visible list reply-preference control.
- In the hosted-auth UI that preference previously rendered inline above the primary actions, pushing them 142px below the design. Moved it into a collapsed “More profile settings” disclosure below Cancel/Save, matching the existing desktop editor pattern and preserving the API-backed preference.
- Focused local Playwright `own-list-edit-entries-figma.spec.ts` passed **3/3**. The settings geometry matches the source anchors: tags y=617, action row y=740.67, Save y=760.67; posters at y=360/482, viewport width 393, and the reply preference remains reachable after expanding the disclosure. All Auth/API calls used local fixtures. No production or Supabase data was changed; no deployment was made.

## Stable production public accessibility and security smoke — 1 December 2026

- Against `https://rewind-site-preview.pages.dev/`, Playwright `accessibility.spec.ts` passed **2/2** for the baseline security-header response and axe WCAG 2 A/AA audit on all **18** listed public UK/EN routes.
- The tested Home response includes `nosniff`, `X-Frame-Options: DENY`, strict-origin referrer policy, and CSP `frame-ancestors 'none'`. No form was submitted and no account, Supabase row, or production setting was changed.
- This verifies only the tested public routes on the current stable deployment. It does not cover private account flows, changed local files, or a full release acceptance.

## PR #78 current base and CI status — 1 December 2026

- Read-only GitHub REST confirmed PR #78 is open, mergeable, and targets `master`. Head `86aa36ef29bc07ebbdba8cd444bcca9042717eb6` matches the local branch base; `master` is `23ba31556ab40fba6e1cb26a2fb29aa3676f8454`.
- At that head, Cloudflare Pages completed successfully, both push and pull-request `verify` checks and both isolated PostgreSQL migration-replay checks succeeded. Supabase Preview was skipped because no Supabase branch is linked.
- Current local changes are uncommitted and are not represented in those CI or preview results. No branch push, merge, or deployment was made during this check.

## Admin Settings Logotype upload — 1 December 2026

- Implemented the READY-frame Logotype action locally through the audited Edge API. It accepts bounded JPEG/PNG uploads from an authenticated administrator, overwrites one fixed `site/logo` object in the existing public profile-media bucket, stores only that fixed marker in `rewind.site_settings`, and constructs the public URL from the configured Supabase project URL. Public config rejects arbitrary hosts/paths; the bundled REWIND asset remains the fallback. Header and Footer both consume the configured logo; restore-default clears the override and removes the fixed object after the setting transaction.
- Verification passed: frontend `npm run verify:build`; focused UK/EN Admin Settings/public-config Playwright **3/3**; Deno Edge unit suite **232/232**; and `scripts/verify-supabase-review-rls.ps1` against disposable PostgreSQL 17, including migrations, public settings allowlist/RLS, and complete local Edge/Auth/TMDB-mock flows. The verifier now uses explicit Docker `--publish .../tcp`, fixing Windows PowerShell port argument parsing.
- A full-size browser recheck of Figma READY `1404:4076` confirmed `Change Front` appears in the `Font on the Site` row. The label is a source typo; the local persisted `site_font` selector implements the font-change behavior. No separate background-image contract is indicated by that control.
- Updated the timezone and font action buttons to localized `Змінити час` / `Change time` and `Змінити шрифт` / `Change font`, matching the two source actions while preserving the explicit-save behavior. The updated Admin Settings + public-config Playwright set passed **3/3**; `npm run verify:build` passed. The Admin test was first observed failing on the missing timezone action label, then passed after implementation.
- No production/hosted Supabase configuration, rows, or Storage objects changed. This candidate is unmerged and absent from published PR CI. A live two-account test was not performed because the user has no second simultaneous login session; role boundaries are covered by isolated integration/unit checks.

## Current local PR #78 candidate verification — 1 December 2026

- Revalidated the current uncommitted worktree candidate locally: Deno 2.9.6 `deno check index.ts`, the full Edge unit suite (**232/232**), frontend `npm run verify:build`, and `scripts/verify-supabase-review-rls.ps1` all passed. The PostgreSQL verifier applied migrations and exercised the Edge API/Auth/TMDB fixtures against disposable PostgreSQL 17; its containers were removed on successful completion.
- Admin Settings mobile/Figma plus runtime-config Playwright passed **3/3** on the current Vite worktree, including the logo upload/restore path, UK/EN labels, persistence fixtures, and public timezone/font behavior. The reset-password eye-control test passed **1/1** when explicitly pointed at the current worktree server (`127.0.0.1:5178`).
- The local public accessibility run passed **5/5** for responsive controls, keyboard access, landmarks/image alternatives, axe WCAG 2 A/AA, and target sizes. Its separate static-response-header test failed on Vite because the dev server does not emit production headers; stable Cloudflare production has its own passing header/accessibility evidence above. This local failure is not counted as a production pass.
- Re-ran the isolated reset-eye test against both hosted origins with `/api` requests intercepted: stable production `https://rewind-site-preview.pages.dev/` still has **0** visibility controls (test correctly fails its count assertion), while PR preview `https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/` has both controls and passes **1/1**. The test only inspected/toggled the rendered inputs; no password was entered, no reset token was consumed, and no account API was called.
- These checks do not publish the uncommitted candidate or establish site-wide Figma parity. PR #78, production Pages, hosted Supabase schema/config/data, and user accounts were not changed.

## Films Discovery Figma artwork fixture recheck — 1 December 2026

- Reviewed fresh Figma context and screenshot for READY desktop frame `1480:6235` (1440×2722). The local Playwright fixture had `photoUrl: null` for all feeds, so an earlier geometry-only screenshot showed gray placeholders where Figma has poster and avatar art.
- Exported test-only images from the exact visible source layers: six Popular posters (`1480:6241`–`1480:6246`), eight Just Reviewed posters (`1480:6275`–`1480:6282`), four review avatars (`1480:6309`, `1480:6337`, `1480:6325`, `1480:6349`), and eight Crew Picks posters (`1480:6288`–`1480:6295`). The mapping is recorded in `frontend/tests/e2e/fixtures/films-discovery-figma/README.md`.
- The updated fixture now feeds the source images through the API fields used by the real screen; Playwright asserts all 26 visible image instances load. Its assertions were first run against the null-image baseline and failed at the expected missing-poster assertion. After correction, `films-discovery-matched-runtime.spec.ts` plus `films-discovery-empty-feeds-figma.spec.ts` passed **4/4**; the fresh desktop screenshot visually shows the source artwork in every populated feed.
- These assets and data responses exist only in the local test fixture. Production remains API-driven with empty review/team feeds; no sample rows, Figma edits, Supabase writes, pushes, or deployments were made. Live record-to-art mapping remains unverified until real content exists.

## Films Discovery mobile Figma typography recheck — 1 December 2026

- Compared fresh mobile READY `1480:7843` (393×1235) with the local fixture-backed screenshot. Figma’s three visible feed headings are 14px SF Pro Display Bold with a 1.12 line-height; local was 18px for recent/crew and 16px for reviews.
- Updated the mobile type and optical offsets only. Automated assertions now require 14px/15.68px and source text anchors y=396, 595 and 952; poster rows remain at y=436 and y=992. Test initially failed on the 18px mismatch; after correction desktop+phone design E2E passed **1/1**, retaining desktop geometry, all 26 loaded Figma fixture images, mobile anchors and no horizontal overflow.
- Artwork is E2E-only. No production, Supabase or Figma content was changed; no deployment was made.
- The first paired regression run caught the new READY heading offset leaking into DRAFT empty-feed titles (8px). Scoped offsets to populated feeds and retained empty-state positions; the complete matched-runtime + empty-feed set then passed **4/4**. Frontend typecheck and production build also passed with `npm run verify:build`.

## Journal Awards artwork evidence reconciliation — 1 December 2026

- The matrix still described the local Awards screenshot as media-free, but current `journal-design-flow.spec.ts` uses the existing exact-art fixture directory `frontend/tests/e2e/fixtures/journal-awards-figma/`. It verifies five source covers/titles/dimensions, all fifteen side-poster exports in order, and all five poster-stack positions; the current focused Awards test passed **1/1**.
- Updated the current matrix and handoff status to supersede the 27/28 November placeholder/unmatched notes. Production Awards remains empty and API-backed; the test proves source artwork rendering in the UI, not live article data parity. No production/Supabase write or deployment.

## Local full Playwright attempt — 1 December 2026

- `npx playwright test --list` enumerated **946 tests in 266 files**. Started the suite on the current Vite worktree with `/api` fixtures where each spec provides them; stopped at test 11 after the environment exposed an unsuitable local-dev check.
- The static response-header test fails as expected on Vite because the dev server does not serve Cloudflare `_headers`. The 18-route axe test exceeded the global 30-second test timeout in this local run. The suite did not complete and is not reported as passing; production headers/accessibility have separate stable Cloudflare evidence above. No production or Supabase write occurred.
## Private user flows fixture regression — 1 December 2026

Ran 42 targeted Playwright cases across eight files covering comment/list reports, previous-viewer isolation, public-list comments and reply preferences, message polling/send, notification polling/actions, profile email confirmation, and avatar/banner validation/upload/remove/retry/account-switch behavior. The final rerun passed **42/42** against the current local Vite worktree (`127.0.0.1:5178`); no production account, database, storage, Supabase, or deployment was changed. The run exposed two stale fixture assumptions: comment reporting was attempted on the film page although the thread is presented on the review detail route, and a bundled actor-switch fixture did not stub the newly imported comment API exports. Updated the fixture to authenticate through the hosted-auth test session, load the review detail response, and provide those exports. The two corrected report/isolation specs passed **3/3**, then the full targeted set passed **42/42**. This verifies local UI/API fixture behavior only; hosted private-action acceptance and a live two-account test remain unclaimed. [Plan](../../PLAN.md#наступна-робота).

## Public accessibility regression — 1 December 2026

Re-ran the current worktree's five-test public accessibility suite with a 120-second per-test budget and excluded only the static response-header assertion, which cannot pass against the Vite development server. All **5/5** applicable checks passed: named controls and overflow at 320/768/1280px, keyboard access, landmarks/headings/image alternatives/link targets, WCAG 2 A/AA axe scans across 18 public routes, and WCAG 2.2 mobile target-size scans. The separate Cloudflare response-header check remains the authoritative evidence for production headers. No production, Supabase, account, or content state changed.

The current frontend also passed `npm run verify:build` (TypeScript check and Vite production build; 441 modules). This verifies local compilation, not remote CI or the uncommitted candidate's deployment.
## Journal Platform Figma art and geometry acceptance — 1 December 2026

- Re-read READY frame `604:1074` from the Figma source. Mapped its three-image lead collage and four single-story covers, plus the visible left-to-right poster layers for each of the five articles. Source node mappings and local assets are recorded in `frontend/tests/e2e/fixtures/journal-platform-figma/README.md`.
- Populated the existing isolated API fixture with those assets. Focused Playwright passed **1/1**, checking the lead's three collage images and source geometry (514×293 at x=120/y=212), all five three-poster stacks and their loaded images, the following cover, and 1440px no-overflow.
- The first run exposed a real Platform lead mismatch (514×296 at y=211); added a narrowly scoped style so this category uses the Figma cover size and position. Subsequent focused run passed.
- These are test-only images and API responses. The hosted Platform feed remains empty. No production article, Supabase database/storage/Auth setting, Figma source, or deployed bundle changed.
## Journal Interview Figma artwork and portrait lead acceptance — 1 December 2026

- Freshly read READY frame `604:1380`; captured exact layer mapping for five editorial covers and 14 visible side-poster images. The fixture README records every layer ID.
- Updated the existing Interview feed fixture to serve these 19 local images and verify five covers, poster counts `[2,3,3,3,3]`, successful image loads, 1440px overflow, source-aligned lead/row cover geometry, and the 3561px page. Focused Playwright passes **1/1**; its screenshot is saved under `artifacts/visual-audit-20261124/journal/`.
- The first source-art run reproduced a real layout regression: the lead poster bitmap is landscape but its Figma frame is cropped portrait. Runtime now preserves the source 513×612 portrait feature for Interview.
- The hosted Interview feed is empty and remains API-driven. These files are E2E-only; there were no production, Supabase, or Figma writes.

## Journal mixed-feed exact art and layout — 1 December 2026

- Exported exact READY `604:848` image layers to `frontend/tests/e2e/fixtures/journal-mixed-figma/`; its README maps each file to the Figma node. Local SVG fixtures recreate the simple Year-in-Review tile/placeholders only.
- The mixed feed E2E verifies all five stories, 24 loaded cover/poster images, source order, the lead cover at 514×293 and x/y 120/212, second cover, full desktop frame and mobile overflow. It passes **1/1** against this worktree's Vite server (`127.0.0.1:3001`); the complete `journal-design-flow.spec.ts` passes **10/10**. The Playwright default port 3000 served a different worktree and was not used for acceptance.
- At this route-regression checkpoint, the three Figma contributor avatars exposed a single-author Journal API/editor gap. The follow-up section [Journal multi-contributor Figma parity](#journal-multi-contributor-figma-parity--1-december-2026) records the implementation and isolated verification that now address it. Hosted feed remains empty; no production, Supabase, Figma source, or deployment changed.

## Figma route regression recheck — 1 December 2026

- Re-ran tagged Lists READY frame `1480:6898` on the current worktree: exact 20 Figma poster fixtures/order, four desktop cards, card/pagination/footer anchors, both locales and 320–1440px no-overflow all pass **3/3**.
- Re-ran guest Home, Admin Films, and Oppenheimer READY fixtures; after making the long Home viewport/navigation scenario resilient to its 10 route loads, the combined set passes **4/4**. Guest Home itself completes in 18–31s; its per-test budget is 90s. Oppenheimer desktop and UK/EN responsive checks pass.
- These are local isolated fixtures, not hosted content/identity acceptance. Production and Supabase were not changed.
- Re-ran READY Admin Review receipt frame `1319:5889`: resolve, block, and delete success states in EN/UK pass **1/1** with correct success copy, scroll-to-top, Back link, and Figma y-anchors. Responses are intercepted fixtures; this makes no live admin action or record change.

## Own-list mobile settings fixture recheck — 1 December 2026

- Re-ran `own-list-edit-entries-figma.spec.ts` against the current worktree with Vite configured for hosted-auth mode (`VITE_SUPABASE_AUTH_ENABLED=true`, fixture-only publishable key). All **3/3** passed: mobile edit entries geometry, owner film-rating save through mocked APIs, and READY eight-film settings including the collapsed “More profile settings” disclosure.
- The earlier details assertion came from a Vite server started without the hosted-auth build flag; the conditional disclosure correctly was not rendered in that configuration. No application code needed changing. Confirmed source anchors: poster rows y=360/482, tags y=617, Save y=760.67, document width 393px.
- Authentication, image and API behavior used local browser fixtures. No hosted Supabase, production, account, or database request/write was made.

## Popular lists READY frame recheck — 1 December 2026

- Reopened Figma READY desktop frame `1480:5390` (1440×2821); all four rows show the expected five-poster collages, titles, list metadata/descriptions, pagination, and footer. The current mobile/desktop route fixture uses the source-order poster exports.
- `public-lists-popular-figma.spec.ts` passed **2/2** on the current Vite worktree: desktop card rows at y=813/1189/1566/1943, 446×260 lead poster, pagination/footer anchors and full height; mobile four 361×189 cards, 323×116 rails, pagination and no horizontal overflow at 393px.
- Content came from isolated local fixtures. Real popular-list ranking/membership remains API-driven and unverified against the empty hosted dataset. No production, Supabase, Figma, or account state was changed.

## Public list mobile and detail regression — 1 December 2026

- Re-ran `public-list-detail-figma.spec.ts` with `public-list-empty-mobile-figma.spec.ts` against the local worktree: **11/11 passed**, covering UK/EN, ranked/unranked ordering, source-export desktop posters, phone information sheets, publication timestamp semantics, empty-list login prompts, mobile content/grid separation and fixed navigation.
- The run exposed stale test-only assumptions. Corrected Playwright clock setup from `fixedTime` to its supported `time` option so relative publication labels stay deterministic. A 393×929 Nolan fixture contains a longer two-paragraph description and naturally moves the grid to y=537; its Figma-labelled source node `1480:9302` is hidden and excluded from active parity. Replaced brittle hidden-frame y positions with usable-layout assertions: grid follows description/hero, rows remain 135px apart, bottom navigation is fixed at the viewport edge, and no horizontal overflow occurs.
- Product code and hosted records were unchanged; all API/images came from isolated local fixtures. No production or Supabase write occurred.

## Admin policy UI and disposable backend regression — 1 December 2026

- Against a local Vite build with hosted-auth enabled and a fixture-only publishable key, Admin Settings, its loading/load-error/save-error states, and public timezone/font runtime settings passed **6/6** UK/EN Playwright checks.
- Ran `scripts/verify-supabase-review-rls.ps1` with PowerShell 7. It replayed the migrations on disposable PostgreSQL 17, started local Edge/Auth mock containers, and completed TMDB import/Watchlist transaction and rollback, publication lifecycle, owner-scoped website/profile behavior, Admin announcement/targeted-notice/delete actions, cross-user privacy and public Data API denial checks. The final verifier output reported these checks passed, and its temporary containers were removed. Windows PowerShell 5 was unsuitable because it parsed UTF-8 Ukrainian script literals as ANSI; no schema or database operation ran in that failed parse attempt.
- All account/API/image responses used local fixtures or mocks. Hosted Supabase, production Pages and user data were not accessed or changed.

## Full Playwright suite harness boundary — 1 December 2026

- Enumerated **947 tests in 266 files** and started the current worktree suite with a 120-second per-test budget, excluding only the static response-header check (those headers are supplied by Cloudflare, not Vite). The public accessibility scenarios completed; the run then reached the real account-deletion flow, which expects `/api/auth/register` and subsequent user/list/review API behavior.
- The first **9** cases completed before the runner reached account deletion. Inspection after stopping revealed `frontend/.env.development.local` points the Vite `/api` proxy at the hosted Supabase project; earlier proxy requests ended in TLS `ECONNRESET`. The account-deletion test was written for legacy `/api/auth/register`, while this Vite session had hosted Auth enabled and a deliberately fake `sb_publishable_fixture_key`; its form could attempt a signup request using a generated `@example.invalid` address, then wait forever for the legacy response. No successful signup or write response was observed, and no legacy Spring/MySQL instance was listening on 8081. The run is **incomplete**, not a pass; this test must never be rerun against the hosted proxy.
- After that unsafe configuration was stopped, a later local run explicitly overrode the API proxy to `127.0.0.1:8081` and Supabase Auth to a local `.localhost` URL with fixture routes; see the safe-run result below. No production proxy credentials were used for that run.
- Remaining fixture-backed, integration, and disposable-PostgreSQL suites are accepted separately in this evidence log. To run the entire historical `/api` browser suite, a compatible local API service is required; creating an empty replacement MySQL database would not be a valid substitute.

## Safe local Playwright suite boundary — 1 December 2026

- Re-enumerated **947 tests in 266 files**. The protected local configuration accepted only `127.0.0.1` for the API proxy and a `.localhost` Supabase Auth URL with a test-only publishable key. Vite logs showed only refused requests to the local API port; no hosted Supabase or production requests were made.
- The all-suite attempt was **incomplete**, not a pass: the static response-header case failed on Vite dev (Cloudflare supplies those headers), then the legacy account-deletion test waited for `/api/auth/register` from the unavailable local Spring/MySQL service. Stopped at 14/947 rather than creating or substituting a database.
- Focused password visibility E2E passed **3/3**: the UK control-visibility check plus independent UK/EN field toggles. Each eye is visible at 44×44px; toggling reveals only its own field, and the test does not submit the form. It ran against local Vite with local-only Auth/API configuration.
- An exploratory 17-case auth recovery spec run during fixture adjustment completed **11/17**; six reset/recovery scenarios failed against local hosted-Auth response fixtures. This does not contradict the owner's confirmation that the hosted email/link/password-change flow works, but the local recovery fixture suite is not accepted as a full pass. No production or hosted Supabase change was made.
- PR #78 head `3abf2144ae1216baeccf434e597a499b47d80577` has successful GitHub `verify`, isolated migration replay, and Cloudflare Pages Preview checks. Preview URL: https://codex-mobile-bio-editor-figm.rewind-site-preview.pages.dev/. This is separate from the uncommitted local worktree changes; production deployment remains gated by the full Figma review.

## Journal multi-contributor Figma parity — 1 December 2026

- READY mixed Journal frame `604:848` includes three lead contributor avatars (`604:959`, `604:960`, `604:962`). Added a normalized, ordered relation to existing active `rewind.users`; the admin editor uses the existing admin user-search route to select up to three real profiles. Saving is atomic, rejects duplicate/inactive ids, and preserves existing assignments when older clients omit the field.
- Public article/feed responses return only profile id, username, display name, and avatar URL for published content. Email and other private fields are never selected. Draft contributor data is admin-only and unpublished articles remain absent from public detail. Existing single-author `authorName` remains the fallback.
- Focused local Journal E2E passed **4/4** UK/EN, covering contributor rendering on feed/detail, profile selection, saved assignment, edit display, and preservation when the field is omitted. Edge parser/mapper tests passed **8/8**, Deno checks passed, and frontend `verify:build` passed.
- `scripts/verify-supabase-review-rls.ps1` passed against a fresh disposable PostgreSQL 17 and local Auth/TMDB mocks, including relation migration replay, 3-profile article creation/order, public-safe response projection, reordered update, draft invisibility, and the rest of the repository's RLS/privacy/API regression checks. The verifier now mounts the host Deno cache read-only for offline JSR resolution. Its temporary containers were removed. Hosted Supabase and production were not accessed or changed.
- The migration `20261201060000_journal_article_contributors.sql` is local and uncommitted. The live Journal currently has no articles, so no production contributors were invented or written. Assigning real profiles will require the migration and code to be released together after the full Figma/release gate.
- The password visibility eye is present in the current PR preview and passed its focused local test; the stable production page still does not have it because PR #78 and the full release review remain open.

## Public list information-sheet READY parity — 1 December 2026

- Reopened READY frames `1480:9494` and `1480:9446`. These are full-screen overlays over a blurred list, so the obscured underlying film grid is not a missing-art gap for these frames. Exact source wallpapers are already used by the local fixture.
- Added source geometry assertions for the centered title/owner, 361×206 information card, all six tag chips and both rows, the numeric like count, Done button, close behavior and focus return. Before the fix, the information sheet added a visible “likes” label absent from Figma, and the tag rows rendered 4.5px above their source positions.
- Render the count as a number while retaining a localized accessible name, and adjust mobile-only card padding so both chip rows align with source y=685/y=712. The targeted information-sheet scenario passed **1/1**; the complete `public-list-detail-figma.spec.ts` suite passed **9/9**.
- Playwright ran against Vite on `127.0.0.1:3015`, with the API proxy explicitly set to local `127.0.0.1:8081` and Supabase Auth disabled. Requests in this spec are fixture-intercepted. No production/hosted Supabase requests or writes occurred, and no Figma design was edited.

## Hosted password recovery owner confirmation — 1 December 2026

- The owner confirmed that the recovery email arrived, the recovery link opened successfully, and the password change worked. The reported remaining usability issue was the lack of a show/hide password control.
- The show/hide eye is present in PR #78 and passed focused local and preview verification. Stable production still lacks the control until the release is merged and deployed.
- Fresh read-only Playwright recheck compared the stable production and PR preview `/en/reset-password/` routes without a recovery token: production has zero visibility buttons, preview has two accessible controls, and both display the expected expired-link state. Clicking only the first preview control changes `#reset-password` to `text` while `#reset-password-confirm` remains `password`; clicking it again restores masking. No password/token was entered and no form was submitted.
- Documentation sync commit `6e90401cca1a570096d92c148a7a40ad7b73f5b9` records the current font fallback and recovery findings. GitHub Actions run `46725522631` passed both `verify` and isolated PostgreSQL migration replay on that exact head. The change is documentation-only; the Cloudflare preview continues to serve product-code head `7b354774a462c88904c9e4f8c640feb395a81ba8`, and production remains untouched.
- The owner asked to continue without a live two-account browser session. This records the user's recovery confirmation; it does not claim independent instrumentation of the hosted flow or verification of every private interaction. Disposable PostgreSQL/RLS checks provide the current isolated privacy evidence.

## Journal article credit line and password recovery visibility — 1 December 2026

- The READY article source (`844:1547`) includes “Directed by Bohdan Sulyma” as an independent line after the excerpt. Added optional per-article text to the admin editor, Edge API parser/response/repository, and forward-only `journal_articles.credit_line` schema with scoped edge-role column grants. Omitted update properties preserve saved values; blank input normalizes to null; values are limited to 180 characters.
- Contract test initially failed because mapped article responses lacked `creditLine`; after implementation the Edge parser/mapper suite passed **9/9** under the available local TypeScript runner. Frontend `npm run verify:build` passed. Focused Journal Playwright passed **1/1**: source text and font/alignment checks passed, and first body heading rendered at y=1364.3 versus Figma near y=1365. The local screenshot also shows later section spacing still drifting; this is not full article parity.
- `scripts/verify-supabase-review-rls.ps1` passed with a disposable PostgreSQL 17 database and local Auth/TMDB mocks. It replayed all migrations, including the new credit-line migration, and verified trimmed credit-line create, API response mapping, preservation when an update omits the field, and explicit clearing with `null`. All temporary containers were removed. Hosted Supabase and production were not accessed or changed.
- The owner's reported missing eye was checked: both recovery password fields already have accessible visibility controls in the current candidate. Focused local Playwright passed **1/1**, verifying visible 44×44px controls and independent reveal behavior. The owner also confirmed the real recovery email, link, and password update worked; production still needs the release containing the eye control.
- A first follow-up placed the Home Alone aside before its heading based on an incorrect source coordinate interpretation; that ordering is superseded by the exact READY node structure below. The type correction to regular-weight paragraphs was retained.
- Exact-head follow-up `1c4bbc1` was pushed and deployed to Cloudflare Pages Preview. GitHub push CI and PR CI passed; both isolated Supabase migration replays passed; Cloudflare Pages passed; Supabase Preview was skipped because no database branch is configured. On the stable branch preview origin, both recovery eye controls are visible as 44×44 buttons with 20px white-stroke icons; clicking the first changes only `#reset-password` to text while confirmation stays masked. The supplied fake token correctly displayed the invalid/expired-link message; no real password or production Auth write was used. The unique per-deployment `*.pages.dev` host is not on the Supabase CORS allowlist, while the configured stable branch alias returned without console errors. Production remains unchanged.
- Fresh READY context for article `844:1547` showed that each aside follows its section heading and that its section copy is split into paragraph nodes. Updated the deterministic fixture to match that order, split paragraphs, and removed the 20px inter-paragraph margin that had introduced cumulative vertical drift. The Journal design-flow file passed **10/10** and `npm run verify:build` passed after the change. Geometry: first body heading y=1364.3 vs source ≈1365; Introduction y=1562.5 vs ≈1564; Home Alone heading/image y=1783.1/1831.7 vs source 1785/1828; Synthesis heading y=2512 and footer y=2855 match source. Elf heading/image remain y=2048.5/2097.1 vs source 2028/2049; Daddy’s Home 2 heading/image y=2269/2317.7 vs source 2244/2287, so intermediate flow remains open. A credit-line article’s desktop bottom padding is 140px (mobile remains 80px) to place the footer at the READY y=2855. Code commit `7b35477` passed push CI and PR CI, isolated migration replay, and deployed to Cloudflare Preview; the current branch preview showed both recovery eye controls and correct independent reveal. No hosted data or production deployment changed.

## Journal article font-fallback deviation — 1 December 2026

- Re-ran `journal-design-flow.spec.ts` against local Vite with local API/Auth configuration; the article scenario passed **1/1**. It verifies source artwork and content order, credit-line styling, Home Alone section anchor, first aside, and footer.
- Queried the actual rendered paragraph font with Chrome DevTools `CSS.getPlatformFontsForNode`: `Inter Variable` (`InterVariable-Text`, 435 glyphs). READY frame `844:1547` specifies SF Pro Display Medium for its 20px body text. The local site config requests its SF Pro/system stack, but this Windows test environment uses bundled Inter as its available fallback.
- Geometry remains: first heading y=1364.3 vs source ≈1365; Introduction y=1562.5 vs ≈1564; Home Alone heading/image y=1783.1/1831.7 vs 1785/1828; Elf heading/image y=2048.5/2097.1 vs 2028/2049; Daddy’s Home 2 heading/image y=2269/2317.7 vs 2244/2287; Synthesis y=2512 and footer y=2855 match. The differences occur where Inter wraps an additional line; the later flow rejoins the source anchors.
- Ruling: preserve the 20px/1.12 body type and natural flow. No per-section offsets or smaller text were added. Record this as a known cross-platform font-fallback deviation; do not claim exact pixel parity for this frame. No hosted Auth/API, production, Supabase, or Figma writes occurred.

## Stable production read-only smoke — 1 December 2026

- Opened `https://rewind-site-preview.pages.dev/en/home/` in the browser: document returned HTTP 200, the page title rendered, and the browser console had zero errors or warnings.
- The document response included `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Ten read-only Home API requests (watched-film stats, movie discovery rails, reviews, public lists, popular reviewers, tags, recent activity and Journal articles) each returned HTTP 200. These responses use the current production data; no sample records were created.
- Compared the Ukrainian global search for `Дюна: Частина друга` on stable production and the PR preview. Production's `GET /api/search/global` returned HTTP 200 with no film and issued no TMDB fallback request. The preview made the same empty local search, then called `GET /api/tmdb/movies/search` (HTTP 200), rendered TMDB movie `693134` as a selectable result, and loaded its localized detail page via `GET /api/tmdb/movies/693134?language=uk` (HTTP 200). The guest detail page offers sign-in before adding the movie; no import, production data write, or Auth action occurred. This is a concrete user-visible feature in PR #78 that has not reached stable production.
- Followed the READY Oppenheimer example (`39:2`) through the PR preview's localized on-demand route `/uk/films/tmdb/872585`. The page rendered TMDB title, synopsis, rating, genres, poster, 12 cast entries, director/producer details, trailer link, and TMDB attribution. The 500×750 poster loaded; desktop (1440px) and mobile (394px) layouts had no horizontal overflow. This confirms usable TMDB detail discovery without requiring an Oppenheimer row in the lost local catalog. It remains a read-only TMDB detail route: adding the film to REWIND is explicit and requires sign-in; the canonical database-backed `/films/:id` review page and user data were not created or changed.
- The Windows PowerShell/curl attempt to sweep all 18 public routes was incomplete because TLS certificate revocation checks intermittently returned `CRYPT_E_REVOCATION_OFFLINE`/connection reset. It is not counted as an 18-route pass; the separately recorded 18-route browser/a11y acceptance remains the broader evidence.
- A read-only Supabase issue check reported complete security/performance/health coverage and one warning: leaked-password protection is disabled. The Free-plan limitation and password policy are documented in the deployment runbook. No hosted settings, Auth accounts or production content changed.

## Figma route acceptance inventory — 1 December 2026

- Audited the current `FIGMA_PARITY_MATRIX.csv`: 574 source rows, 167 READY frames, 161 visible READY frames, and 137 distinct route candidates. All 161 visible READY frames have a route mapping and a recorded review status; the other READY rows are hidden source frames. Reusable components and visual references are not treated as standalone product screens.
- The remaining flagged entries describe data-dependent examples that cannot exactly match the lost local dataset (discovery feeds, popular lists, public Brad Pitt profile, and profile test records) or ambiguous reusable component prototypes. Empty states and UI behavior are accepted with local fixtures; no fake production records are created.
- Rechecked Oppenheimer (`39:2`) on the PR preview as a complete localized, read-only TMDB detail route (title, synopsis, rating, genres, poster, 12 cast members, director/producer data, trailer and attribution) at desktop and mobile widths. This lets users discover films outside the stored REWIND catalog. Creating a database-backed REWIND record remains an explicit signed-in action.
- The Following `445:455` root-opacity anomaly and Journal cross-platform font fallback are documented deviations; runtime readability is preserved and exact pixel equality for those properties is not claimed. Neither is a release blocker. The separate route-specific visual evidence remains in the parity matrix and Figma handoff.
- No Figma document, hosted Supabase schema/settings, production Auth state, or user content was changed in this audit.

## Production forward migrations — 1 December 2026

- Immediately before DDL, the production Supabase registry contained 73 versions through `20261130111632_consolidate_public_site_settings_read_policy`; `rewind-api` was ACTIVE v78. The seven reviewed SQL files had passed clean PostgreSQL migration replay and focused RLS/API checks in GitHub Actions run `46735683307`.
- Applied each migration once through Supabase MCP in dependency order. The server-generated migration versions were `20261201201131_admin_backup_frequency`, `20261201201209_admin_theme_colors`, `20261201201224_admin_site_policy_settings`, `20261201201237_manual_publication_controls`, `20261201201251_admin_site_logo`, `20261201201306_journal_article_contributors`, and `20261201201321_journal_article_credit_line`.
- Read-only recheck confirmed 80 hosted migration entries and the new `publication_pending` columns on reviews/comments/lists, `publication_requested_public` on lists, `site_settings` defaults, `journal_articles.credit_line`, and `journal_article_contributors`. The contributor table is RLS-enabled. Existing review/comment/article tables still showed zero rows; no test account, review, list, article, or TMDB film was created. Seeded rows are only default site settings protected with `ON CONFLICT DO NOTHING`.
- Renamed the seven local migration filenames to the exact versions recorded remotely because the Supabase MCP apply tool generates its own timestamps. This keeps future CLI migrations reproducible. The Edge deploy, Pages merge and read-only smoke are recorded below.

## Production Edge v79 and post-deploy smoke — 1 December 2026

- Deployed the reviewed `rewind-api` candidate as ACTIVE v79 with `verify_jwt=false` preserved. Supabase readback confirmed v79 and SHA `56fe8aa92310f9acbc16b5792fb80996cbd2199d011e70f38fff4d12fe2a75f`.
- Stable production `/en/home/` loaded successfully after deploy. Ten read-only Home API calls (watched stats, movie rails, reviews, public lists, users, tags, activity and Journal) returned HTTP 200.
- On the PR preview using production Edge, `/uk/films/discover` loaded site config, search, genres, recent/popular reviews, team lists and watched stats with HTTP 200. Searching `Дюна: Частина друга` fell back from an empty REWIND catalog result to TMDB and returned the selectable localized movie; guest add remains gated behind sign-in.
- Oppenheimer `/uk/films/tmdb/872585` returned localized metadata, synopsis, rating, genres, poster, backdrop, trailer and cast/crew. Desktop and mobile had no horizontal overflow; all 13 primary images loaded. These were read-only requests; no production user or film rows were created.
- Cloudflare Preview deployed exact docs head `8e4c2e5aca0ba1a7cfd66e966f78a812ed1dec00` at `https://262e6c7e.rewind-site-preview.pages.dev/`. PR #78 was then merged, and Pages production verification is recorded below.
- The successful exact-head GitHub Actions run is `46735683307` (verify and isolated PostgreSQL migration replay). A prior failed Edge upload was traced to Windows backslashes in nested bundle paths; corrected POSIX paths deployed successfully. Production readback confirms v79, so the failed attempt did not replace the active function.

## Production Pages release and stable smoke — 1 December 2026

- PR #78 merged to `master` as squash commit `16060fbe18d48370738fbd466d47639e0e46b9af`. Before merge the latest PR-head CI run `46739218934` passed `verify` and isolated PostgreSQL migration replay; Cloudflare Preview passed. Supabase Preview was skipped because this PR has no linked Supabase branch.
- Post-merge `master` CI run `46740180661` passed both `verify` and `supabase-migration-replay`. GitHub Pages production workflow `46740180698` completed successfully and published the current frontend.
- Stable Cloudflare Pages `https://rewind-site-preview.pages.dev/en/search/?q=Dune%3A+Part+Two` returned HTTP 200. The document included `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- On production Cloudflare and GitHub Pages, the reset form rendered two `Show password` controls. On Cloudflare, clicking the first changed only `#reset-password` from `password` to `text`; the confirmation field remained masked. No form was submitted; arbitrary local-only test text was used and discarded with the browser session.
- Searching `Dune: Part Two` outside the local catalog on both hosts called production `GET /api/tmdb/movies/search` and returned HTTP 200. Both rendered Dune: Part Two (TMDB 693134) with synopsis and a sign-in link before adding. Cloudflare `/en/films/tmdb/693134` returned its localized details, cast/crew, trailer and attribution; all 13 main images loaded. Direct navigation was HTTP 200 on the primary Cloudflare host. GitHub Pages' SPA `404.html` returned HTTP 404 for this arbitrary deep-link, then client-side React rendered the TMDB details; normal in-app navigation works, but use Cloudflare for shareable direct detail URLs.
- Ten read-only Home API endpoints and other catalog/config GETs returned HTTP 200 on production. No test accounts, production films, reviews, lists, or other user content were created. Live private two-account isolation was not tested, at the owner's request; recovery email/link/password change had already been confirmed by the owner.
- Release is live at [Cloudflare Pages](https://rewind-site-preview.pages.dev/) (primary) and [GitHub Pages](https://anton5267.github.io/rewind-letterboxd/) (fallback). The lost local MySQL dataset was not searched for or recreated.
