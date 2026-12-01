# Admin backup frequency

## Goal

Make the Figma Admin Settings “Backup Frequency” value control real encrypted Supabase backups while keeping all restore operations explicit and disposable.

## Contract

- Persist the setting as `rewind.site_settings.setting_key = 'backup_frequency'` with one of three values: `daily`, `weekly`, or `manual`.
- Seed `daily` for existing installs. This matches the Figma sample “Everyday” and preserves the existing daily default.
- Only authenticated administrators can read or update this setting through the existing Admin Settings API. Never include it in public `/api/site/config`.
- The Admin Settings control is a localized select: Every day, Every Monday (UTC), or Manual only. Changes require the existing Save action and audit behavior.
- GitHub Actions retains its daily 02:17 UTC schedule. A read-only policy job reads the database value before a scheduled backup:
  - `daily`: create a backup every scheduled run.
  - `weekly`: create a backup only on Monday UTC.
  - `manual`: skip the scheduled backup.
  - Missing row: treat as `daily` during rolling deployment, matching the prior behavior.
  - Database/query failure or any other value: fail the scheduled workflow visibly; never silently skip.
- A manual `workflow_dispatch` backup always runs regardless of the setting. Restore remains a separate explicit dispatch into disposable PostgreSQL and never targets production.
- Backup contents, GPG encryption, checksum/manifest validation, artifact name, 30-day retention, and existing secrets remain unchanged.
- Schedule configuration is code on the repository default branch. The app does not attempt to edit GitHub schedules or access GitHub credentials.

## Out of scope

- No production setting change, migration application, backup dispatch, restore, or artifact creation as part of this local implementation.
- No UI for restoring production data and no automated restore.
- No Figma edits; the source file remains unchanged.

## Failure behavior

- Invalid values are rejected by the API with the existing localized save-error flow.
- Failed pooler connection/query fails the scheduled workflow, making a missed backup visible.
- Manual backup remains usable even if `backup_frequency` is missing or the policy query service is unavailable.
