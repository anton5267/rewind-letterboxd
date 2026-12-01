# Desktop Search Quick Watchlist

## Design

Add the desktop READY Figma plus action to each existing REWIND film result. An authenticated user adds the existing film through `setMovieFlag(id, "watchlist")`; pending, saved, and error feedback stays on that card and is accessible. A guest is sent to localized login with the current search URL in router state so the auth flow can return them to the same results. The action is desktop-only (viewport wider than 1100px), matching the desktop Figma composition; mobile poster behavior remains unchanged.

The action applies only to films already in the REWIND catalog. It does not import TMDB results or mutate the search index. The Watchlist endpoint is idempotent, so the control is an add action rather than a toggle.

## Alternatives considered

- Open the film detail page: already available from the poster and adds no quick action.
- Import missing TMDB films automatically: rejected because the search result is not consent to add a film to the catalog.
- Show the plus at all sizes: rejected because the READY mobile design omits it.

## Acceptance criteria

- Desktop search cards expose an accessible plus action for each catalog film.
- Authenticated click calls the existing Watchlist endpoint once, then reports success; failure is retryable and announced.
- Guest click opens localized login and preserves the exact search route as `returnTo`.
- At 1100px and below the quick action is not shown.
