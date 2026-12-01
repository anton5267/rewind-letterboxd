# Global film search fallback design

## Intent

When a visitor chooses **Films** in REWIND global search and REWIND has no matching films, continue the same title search in TMDB automatically. This makes films outside the currently stored REWIND catalog discoverable without filling the small free database with the full TMDB catalog.

## Goals

- For queries of at least two characters, an empty REWIND Films result navigates to the existing localized `/films?q=…` flow, which already searches TMDB and shows result details.
- Preserve the query and use the existing TMDB detail and explicit Add-to-REWIND behavior.
- Only fall back after the matching global search request has completed successfully.

## Non-goals and constraints

- Do not auto-import films, write database rows, or add anything to a user's Watchlist during fallback.
- Do not change global search behavior for other categories or the All tab.
- Do not redirect for queries shorter than two characters, failed global searches, or queries with REWIND film matches.
- Keep the existing TMDB endpoint, locale handling, attribution, and free-tier architecture.

## Approaches considered

1. **Reuse the existing TMDB Films page as an automatic fallback (chosen).** When the visitor explicitly selects Films and REWIND has zero matches, navigate to the established `/films?q=…` flow. It already provides TMDB title results, detail previews, pagination, attribution, and an explicit import action. This avoids duplicate UI and adds no catalog import.
2. **Embed a second TMDB result grid inside Global Search.** This would preserve the route but duplicate card, retry, pagination, and import behavior already implemented on `/films`.
3. **Import TMDB results automatically.** This would fill the database with records the visitor did not choose, consume the free database, and bypass the existing confirmation action.

## Interaction

The visitor searches, chooses **Films**, and sees a REWIND match if one exists. If there are no REWIND film matches, the app opens the same query in the Films page, where TMDB matches are shown. Opening a TMDB detail page remains read-only. Adding the movie still requires the existing explicit authenticated action.

## Acceptance

- Empty REWIND Films results navigate to the localized TMDB search page with the original query.
- Non-empty REWIND Films results stay in Global Search.
- An empty result in another Global Search category does not trigger the fallback.
- No import request or database write occurs unless a user explicitly uses the existing Add action.
