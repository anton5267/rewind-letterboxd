# TMDB continuous 8-card pagination

## Intent

Keep the compact 8-card TMDB presentation while letting users browse each result in order. The current Edge code discards provider results after the first eight, then the next app page jumps to the next TMDB page; this makes most provider results unreachable.

## Goals

- Preserve the existing 8-card page size and existing client response shape.
- Map REWIND's 8-card pages continuously over TMDB's 20-result provider pages for search and discovery.
- Fetch the neighboring provider page only when an 8-card window crosses a 20-result boundary.
- Report reachable result/page counts consistently, respecting TMDB's documented 500-page maximum.
- Keep TMDB access server-side; keep selected-film import explicit and authenticated.

## Non-goals

- Bulk importing discovered films into the shared catalogue or any user's Watchlist.
- Changing poster/card layout or increasing the visible result count per app page.
- Claiming that TMDB exposes every one of its `total_results` beyond its 500-page request cap.
- Changing production/Supabase settings or data in this implementation step.

## Approaches considered

1. Return all provider results (normally 20) per app page. This is simplest but changes the established 8-card discovery/search layout.
2. Keep only eight and continue requesting the next provider page. This preserves layout but leaves intervening results unreachable and is the current defect.
3. Virtualize app pages of eight over provider pages of twenty. This preserves the UI and continuous ordering; a boundary page may fetch two provider pages. **Selected** because it matches the requested complete browse behavior without changing the design.

## Design

For app page `n`, the zero-based result offset is `(n - 1) * 8`. Map it to provider page `floor(offset / 20) + 1` and offset `offset % 20`; when the eight-item window crosses the provider-page boundary, fetch and join the next provider page. Apply the mapping to both movie search and discovery. Derive app `totalPages` from the number of results accessible through at most 500 provider pages, capped by the provider's reported total. Raise request validation limits to the derived app-page maximum without allowing requests above it. Cache the app-page response as today, and avoid unnecessary extra provider calls on non-boundary pages.

## Verification

Add failing-first Edge tests for the second 8-item page, a boundary-crossing page, discovery filters/language across that boundary, and the upper page cap. Run the focused TMDB and handler tests, the isolated PostgreSQL/Auth/TMDB integration script, frontend build, then GitHub CI. No production or hosted Supabase writes are part of acceptance.
