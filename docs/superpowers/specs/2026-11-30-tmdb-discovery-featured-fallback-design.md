# TMDB discovery fallback for Featured Lists

## Intent

Keep the Featured Lists route useful while the new REWIND community has no published curated lists. Visitors should be able to discover real films from TMDB without presenting those films as user-created collections or silently importing them into REWIND.

## Goals

- Preserve the existing featured-list groups whenever real curated rows exist.
- When there are no featured rows, show a localized, live page of popular TMDB films with poster, title, release year, rating, and source attribution.
- Give each film a clear route into REWIND's existing search and explicit TMDB-add flow.
- Keep the new discovery path read-only until the user chooses an action in the existing search flow.

## Non-goals and anti-goals

- Do not create sample users, sample lists, or synthetic creator identities.
- Do not bulk-import TMDB records or add data to Supabase.
- Do not change the existing featured list API/schema or alter the layout when curated rows exist.
- Do not copy TMDB images or metadata into local fixture/runtime assets.

## Approaches

1. Keep the existing empty message. This preserves strict curation semantics, but leaves a new site's discovery route without a useful next action.
2. Show a distinctly labeled TMDB discovery grid only when the curated feed is empty. This uses the existing public discovery API and import flow, keeps TMDB attribution clear, and writes no data until a person chooses a film. **Selected.**
3. Create seed featured lists and creator accounts. Rejected because it fabricates community content and introduces avoidable persistent data and ownership.

## Design

Add a small frontend component for the empty Featured Lists state. It requests page 1 from the existing `GET /api/tmdb/movies/discover` endpoint in the current UI locale, renders the returned real TMDB films, provides per-film links to the REWIND film search (`/films?q=...`), and links to the broader film-discovery page. Loading, empty, and error/retry states are localized and accessible. The page includes the existing TMDB attribution text.

No database, Edge Function, Auth setting, or provider behavior changes are needed. The existing `Search` page remains the only place where a signed-in person can explicitly import a selected TMDB film into their Watchlist.

## Constraints and acceptance

- Only render the fallback after the featured API succeeds and yields no curated rows.
- Never show TMDB movies under creator/list semantics.
- Keep the current curated groups unchanged when any featured rows exist.
- Handle API failure and empty TMDB results explicitly; do not hide the failure as an empty curation state.
- Preserve Ukrainian and English copy, keyboard access, poster fallbacks, and responsive layout.
- Verify the frontend typecheck and production build; no tests are added or run as part of this change.
