# Admin List Detail Hero — Design

## Intent

Bring the desktop Admin “Edit List” route in line with READY Figma frame `1344:6018`. The current list card already matches its source geometry, while the page still uses a left-aligned admin identity and a wrapped navigation dock. Keep the page usable for admins and preserve its API-backed content.

## Goals

- On viewports at least 1200px wide, render the existing admin identity centered in the Figma hero: dynamic avatar/name/role, 272×277 avatar at y=292, and a single-row navigation dock at y=772.
- Keep the hero 1020px tall, page heading at y=1074, and editor card at x=120/y=1218 with 1200×1019 dimensions.
- Keep all 12 existing admin destinations available and named to assistive technology, even though the source frame depicts nine icons. Use 48px icon targets; expose the active link label visually and preserve every link’s `aria-label` and `title`.
- Keep the existing responsive header and mobile editor layout below 1200px.

## Non-goals

- Do not change other Admin views, routes, API contracts, identity data, or Figma source.
- Do not create fixture content in Supabase or deploy production changes.

## Approaches

1. **Scope the source hero to Admin List Detail (chosen).** Reuse the existing hero background asset and profile markup; apply route-scoped desktop styles and compensate the editor workspace’s top padding so the accepted title/card anchors do not move. This fixes the known frame without changing sibling Admin routes.
2. **Replace the shared Admin shell.** This could unify every Admin route but would affect already accepted dashboard, users, movies, settings, and moderation layouts.
3. **Keep the compact shared shell.** This has the least code change but preserves the visible Figma mismatch.

The owner delegated implementation choices and authorized continued design work, so the narrow route-scoped option is selected.

## Constraints and acceptance

- React/CSS Modules and the current API-driven Admin identity remain in place.
- At 1440×2815, Playwright verifies avatar geometry, dock geometry, all 12 visible/named destinations, heading position, and the existing card bounds.
- Existing UK/EN and 393px no-overflow checks continue to pass.
