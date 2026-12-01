# Admin Color Scheme Settings

## Goal

Make the five color values in READY Admin Settings control the site's existing theme tokens without allowing malformed CSS or a palette that is less readable than the shipped defaults.

## Scope

Implement the five colors shown in Figma `1404:4076`: brand teal `#5A8A90`, brand stone `#938D7D`, brand amber `#D69251`, dark background `#000000`, and light surface `#FFFFFF`. The feature covers persistence, the admin controls, public config delivery, and runtime application. It does not implement other Admin Settings controls or attempt a whole-site CSS redesign.

## Contract

- Store one private `rewind.site_settings` row named `theme_colors`, encoded as JSON with exactly `teal`, `stone`, `amber`, `background`, and `surface` keys.
- Seed the values above with `ON CONFLICT DO NOTHING`.
- Only authenticated admins can read or save the setting through the Admin Settings API. Public site config exposes only the five validated color values, never admin metadata.
- Parse and normalize values as uppercase `#RRGGBB`. Reject malformed JSON, unknown/missing keys, or non-hex values. Never interpolate unchecked strings into CSS.
- Preserve the shipped contrast profile: background must retain at least 16:1 contrast against white text; surface must retain at least 16:1 against the fixed dark ink `#1A1E1F`; each accent must retain at least its default contrast against the existing `#1F1F1F` surface (teal 3.42:1, stone 3.97:1, amber 5.06:1, rounded to 2 decimals). The server is authoritative; the UI gives immediate localized feedback before save.
- Apply the accepted values to existing CSS variables `--rewind-brand-teal`, `--rewind-brand-stone`, `--rewind-brand-amber`, `--rewind-black`, and `--rewind-paper`. A reload fetches and applies the saved palette.
- Resetting all five values to defaults is available in the admin UI and is auditable through the existing setting-save route.
- UK/EN labels, errors, focus behavior, and color input controls are required. No runtime CSS dependency is added.

## Failure behavior

- Invalid/low-contrast palettes receive the existing save-error flow and are not persisted.
- A malformed public setting falls back to the full shipped default palette; it never produces a partial set of CSS variables.
- The public config endpoint never echoes an unvalidated or partially parsed value.

## Verification

- Frontend tests cover default and custom palette round-trip, both locales, invalid contrast rejection, reset, and CSS variable application after reload.
- Edge tests cover admin authorization, exact-key/hex validation, contrast boundaries, default values, and public sanitization.
- The disposable PostgreSQL verification script replays the migration and proves private row ownership/grants plus allowed public key visibility.
- No production setting, Figma content, or Supabase data is changed until all design acceptance and release gates are complete.
