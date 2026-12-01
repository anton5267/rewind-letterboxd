# Search category picker — design

## Intent

Match the visible Figma `Show results for` control with an in-page dark popup while keeping every existing REWIND search category and the explicit TMDB handoff usable on mobile, desktop, touch, and keyboard.

## Current behavior and gap

`GlobalSearch` renders an invisible native `<select>` over the desktop/mobile prompt. On phones, the filter icon focuses the same native select. This is accessible and functional, but the open menu is browser/OS UI; it cannot match the Figma component's dark 160×250px panel, rounded corners, border, and vertically spaced choices.

## Design

Use a project-styled popup anchored to the existing category prompt. Follow the verified shared Figma component: dark `#282828` surface, `#4d4d4d` border, 20px corners, compact vertically spaced choices, and an overlay that does not move the result content. The panel may scroll when the product's additional Users, People, and TMDB choices exceed the seven source categories. Keep localized labels and result counts. The existing mobile filter icon opens this same popup.

Expose a button trigger with `aria-haspopup="listbox"`, `aria-expanded`, and `aria-controls`; expose choices with listbox/option semantics and a single roving focus target. Support pointer/touch, Enter/Space, Arrow Up/Down, Home/End, Escape, outside click, and focus return. Choosing a REWIND category updates the current tab; choosing TMDB keeps the current explicit navigation behavior. No films are imported.

## Approaches considered

1. Keep the native select: best built-in platform accessibility, but the visible popup is not designable and remains a concrete source mismatch.
2. Replace it with a styled, keyboard-operable listbox: matches Figma and keeps every existing category/action; requires explicit keyboard and focus handling. **Chosen** because visual parity is part of the already approved site goal and the source shows a custom popup.
3. Use a third-party select library: unnecessary dependency and larger behavior surface for one small menu.

## Constraints and non-goals

- Keep current UK/EN labels, result counts, tab URLs, and TMDB destination behavior.
- Preserve the mobile filter button and the screen-reader label.
- Do not collapse Users and TMDB People into one category; that would remove existing functionality.
- No changes to search APIs, result data, Figma source, Supabase, or production hosting.

## Acceptance

The popup's open geometry and colors are covered by a focused Playwright check at mobile and desktop widths. Keyboard navigation, selection, Escape/focus return, outside click, localized copy, result counts, and TMDB navigation are covered without API writes. Existing search-control and responsive suites remain green.
