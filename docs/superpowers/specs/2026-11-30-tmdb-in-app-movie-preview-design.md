# TMDB in-app movie preview

## Goal

Let anyone browse TMDB search/discovery results and inspect a full film page inside REWIND before deciding whether to add it to the REWIND catalogue and their own Watchlist.

## Current behavior

`/films` fetches TMDB search and discovery results from the server-side Supabase Edge Function. A result poster opens TMDB in a new tab; an authenticated visitor can explicitly add that title, which creates/reuses a REWIND catalogue record and adds it to the visitor's Watchlist. Detail pages currently require a REWIND movie ID. The hosted catalogue contains 51 movies, so most titles available from TMDB cannot yet be explored within REWIND.

## Decision and alternatives

1. **Bulk-copy TMDB into the REWIND database:** rejected. It would create a large, continuously stale catalogue, use the provider's API at high volume, and copy data when visitors may only want to inspect it. TMDB describes daily ID exports as identifiers/summary attributes, not full data exports, and requires attribution for free non-commercial use. [TMDB API FAQ](https://developer.themoviedb.org/docs/faq) · [Daily ID Exports](https://developer.themoviedb.org/docs/daily-id-exports).
2. **Keep external-only film pages:** rejected because a visitor leaves REWIND before adding the title.
3. **Add a public, cached, read-only TMDB detail endpoint and localized REWIND page:** chosen. Search/discovery still fetch on demand; the browser's API key remains server-side; no DB row or user list changes until the visitor presses the existing explicit add action.

## User experience

- Every TMDB search/discovery card opens a localized REWIND route `/uk/films/tmdb/:tmdbId` or `/en/films/tmdb/:tmdbId`.
- The page shows available TMDB poster/backdrop, localized title and overview, year, runtime, genres, vote summary, director/producer credits, cast, trailer, and TMDB attribution/link. Missing source fields are omitted or shown as a localized unavailable state; no fixture content is used in production.
- Guests can read the page and are offered a login action that returns to the same route. Signed-in users get an explicit “Add to my Watchlist” action. On success it navigates to the canonical REWIND movie page; repeat imports reuse the existing catalogue record.
- Loading, unavailable/not-found, retry, keyboard navigation, responsive layout, document title, and reduced-motion behavior are localized and accessible.

## API and data

- Add read-only `GET /api/tmdb/movies/:tmdbId?language=uk|en` with strict positive safe-integer validation and HTTP 404 for a missing TMDB movie.
- Return the existing normalized `TmdbMovie` contract, with localized TMDB strings. Add a short public cache header (`public, max-age=300, stale-while-revalidate=600`) and bounded in-memory cache.
- Preserve the existing authenticated import route and transaction. The read endpoint must never call import or open a database transaction.
- Keep `TMDB_API_KEY` in the Supabase Edge environment. Do not add schema changes or production seed data.

## Verification

- Deno tests cover language mapping, response normalization, invalid IDs/languages, provider 404/429/timeout sanitization, cache headers, CORS, and proof that preview reads do not invoke import.
- Playwright covers localized loading/content/error states, keyboard and mobile layout, guest return-to-preview, and explicit authenticated import behavior with intercepted fixtures.
- CI migration replay, TypeScript/Vite build, and a read-only preview smoke are required before calling the feature preview-ready.
