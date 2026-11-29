# Public maintenance mode

## Goal

Make the existing admin `maintenance_mode` setting put the public React site into an intentional, localized maintenance state.

## Contract

- Public config exposes exactly `defaultLocale`, `journalEnabled`, `maintenanceMode`, and `siteName`.
- `rewind_edge_app` can read exactly those four rows from `rewind.site_settings`.
- When enabled, non-admin visitors see a localized maintenance page for product routes.
- Login, password recovery/reset, and email-action callback routes stay available so an owner can sign in and recover access.
- Registration is unavailable during maintenance. Once authenticated as an administrator, all routes including Admin Settings are available to turn maintenance off.
- Config fetch failure defaults to normal operation.
- This is a frontend availability gate; it does not disable the API or restrict public data access.
- The visual REWIND wordmark remains fixed; `siteName` controls browser-tab metadata.
- Production and stored data are not modified in this implementation.
