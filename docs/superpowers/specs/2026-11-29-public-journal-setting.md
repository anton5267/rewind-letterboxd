# Public journal setting

## Goal

Make the existing admin `journal_enabled` setting control public journal UI consistently.

## Contract

- At the time of this feature, the public site configuration endpoint exposed `defaultLocale` and the boolean `journalEnabled`. The later maintenance-mode spec extends this narrow allowlist by one explicit field.
- The Edge app role may read only documented public settings; it must not read all site settings.
- When journal is disabled, remove Journal from header navigation, omit journal sections/results on Home and Global Search, and redirect direct localized journal routes to localized Home.
- If configuration cannot be loaded, preserve existing behavior and keep Journal enabled.
- Do not change production or site data in this work.

## Out of scope

- Hiding journal data from privileged APIs or editing admin access.
- Site name and unrelated admin settings.

The public config contract is currently extended by [the maintenance-mode spec](./2026-11-29-maintenance-mode.md).
