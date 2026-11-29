# Site name setting

## Goal

Make the existing `site_name` admin field control the site name shown in browser tab titles.

## Contract

- Public config returns only `defaultLocale`, `journalEnabled`, `maintenanceMode`, and `siteName`.
- Edge app RLS permits reading the `site_name` row only as an addition to the other explicit public config rows.
- The browser title uses the configured name as its suffix. The default `Rewind` value is normalized to the existing visual `REWIND` label.
- The visible REWIND wordmark remains unchanged to preserve the approved design.
- Config fetch failure falls back to `REWIND`.
- Production and stored data are not modified.
