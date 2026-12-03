# REWIND on Cloudflare Pages + Supabase Free

## Public deployment

The stable React production application runs on [Cloudflare Pages](https://rewind-site-preview.pages.dev/); [GitHub Pages](https://anton5267.github.io/rewind-letterboxd/) is retained as a fallback. `rewind-api`, Supabase Auth, private PostgreSQL application tables and profile-image Storage provide the hosted service. Source and deployment configuration remain in GitHub. [Architecture](../../README.md#architecture), [current release evidence](RELEASE_EVIDENCE.md).

Cloudflare Pages project `rewind-site-preview.pages.dev` is connected to the same repository and is the stable production host because it serves the required security headers. Supabase Auth Site URL is `https://rewind-site-preview.pages.dev/`; keep exact UK/EN callback URLs for the stable host, GitHub Pages fallback and the already-approved preview hosts. Do not add wildcard redirects. See the dated [canonical Site URL change](RELEASE_EVIDENCE.md#supabase-auth-canonical-site-url--29-november-2026) and [current hosting/Auth review](RELEASE_EVIDENCE.md#hosting-and-supabase-account-read-only-review--29-november-2026) before changing either host.

Cloudflare Pages is the stable production frontend and automatically deploys the `master` branch; pull requests receive preview deployments. The separate `.github/workflows/deploy-pages.yml` builds and deploys the GitHub Pages fallback with base path `/rewind-letterboxd/`, `VITE_PUBLIC_CATALOG_ONLY=false`, the Edge API URL and client-safe Supabase configuration. The Pages workflow does not deploy Cloudflare or Supabase.

For a release that changes the Edge API or database, finish the route/design and acceptance gates first, then use this order to avoid a new frontend calling an old backend: (1) apply only the reviewed forward migrations to production and verify migration history plus the affected access rules; (2) deploy `rewind-api` from the complete candidate source graph and `deno.json`, retaining type-only modules in Git, then smoke-test its public and authenticated contracts; (3) merge to `master`, allowing Cloudflare Pages production and the GitHub Pages fallback to publish; (4) verify stable UK/EN routes, Auth redirects, response headers, API behavior and the changed user flows. Keep Supabase Auth settings and unrelated production data unchanged. When using the Supabase MCP `apply_migration` tool, it creates a server-generated migration version; read back the registry after every apply and rename the corresponding local migration file to that exact `version_name.sql` before committing, so Git and hosted migration histories remain reproducible. The PR #78 forward migrations were applied and reconciled; see the [release checklist](../../PLAN.md#наступна-робота) and [PR evidence](RELEASE_EVIDENCE.md).

## Auth configuration

Keep the stable production Site URL at `https://rewind-site-preview.pages.dev/`. Keep these exact UK/EN callbacks for stable production and the GitHub Pages fallback; the current allowlist also has the approved preview-host callbacks documented in [release evidence](RELEASE_EVIDENCE.md#production-cloudflare-origin-cors-and-auth-callback-recheck--29-november-2026).

- `https://rewind-site-preview.pages.dev/uk/login/`
- `https://rewind-site-preview.pages.dev/en/login/`
- `https://rewind-site-preview.pages.dev/uk/reset-password/`
- `https://rewind-site-preview.pages.dev/en/reset-password/`

- `https://anton5267.github.io/rewind-letterboxd/uk/login/`
- `https://anton5267.github.io/rewind-letterboxd/en/login/`
- `https://anton5267.github.io/rewind-letterboxd/uk/reset-password/`
- `https://anton5267.github.io/rewind-letterboxd/en/reset-password/`

Use the checked-in bilingual templates, custom SMTP and email confirmation. Recovery/confirmation links use the published email-action route; preserve its verified redirect chain. Keep one-time URLs and SMTP, Management API and database credentials in their designated secret stores. Profile linking uses the confirmed Supabase UUID. Leaked-password protection remains a known Free-plan limitation.

Controlled live acceptance is tracked in [PLAN](../../PLAN.md#наступна-робота). The current `+rewindtest` identity is an ADMIN and must be preserved during cleanup. Previous disposable-identity records and early deployment versions are [historical evidence](../archive/DEPLOYMENT_POSTGRESQL_2026_11_14.md).

## Migration boundary

Local Spring/MySQL and hosted PostgreSQL have different records. Historical isolated rehearsal verified row counts, IDs, nullable fields, FK and sequences. Before moving real data, obtain consistent snapshots, reconcile rows from both sources, define per-table ID ownership and rehearse rollback. Preserve existing migration histories, resolve the local/upstream Flyway V32 overlap and use the dedicated PostgreSQL baseline. The hosted `supabase/migrations` history is separate from MySQL Flyway. Keep `rewind` private and preserve Supabase-managed Auth objects.

The production migration registry was read-only checked before rollout on 1 December 2026: it contained 73 versions through `20261130111632_consolidate_public_site_settings_read_policy`. Seven reviewed PR #78 forward migrations were applied sequentially. The hosted registry now contains 80 versions, and the affected columns and `rewind.journal_article_contributors` table were read back successfully. Their exact hosted versions and matching local filenames are recorded in [release evidence](RELEASE_EVIDENCE.md#production-forward-migrations--1-december-2026). The original clean-baseline replay and focused RLS/API verifier passed in CI; rerun migration replay after the filename reconciliation before merge. Earlier isolated migration history remains in the archived evidence below. Source file `20261116144505_movie_crew_credits.sql` was absent from GitHub and the recovery archive at the time, so its local body was reconstructed from read-only production catalog metadata; it is not a byte-for-byte recovery. Do not reapply that older migration to the hosted project: its version is already present there.

## Supabase Free backup and recovery — partially accepted

On 3 December 2026, the scheduled export uploaded encrypted artifact `15671580689`. The manual restore on `master` restored that artifact into disposable PostgreSQL 17.11, matched the encrypted rowset manifest and verified tables, foreign keys and sequences. The artifact expires on 2 January 2027 at 01:30 CET. Use the source run ID `47003652957` for another rehearsal while that artifact is available. [Scheduled backup](https://github.com/anton5267/rewind-letterboxd/actions/runs/47003652957) · [Verified restore](https://github.com/anton5267/rewind-letterboxd/actions/runs/47117206193)

### GitHub Actions encrypted application export

The `.github/workflows/backup-supabase.yml` workflow exports the `rewind` schema using PostgreSQL 17.11, checks the archive table of contents, encrypts the dump and deterministic per-table rowset manifest with GPG AES256, and uploads only ciphertext plus SHA-256 checksums. It retains a manual backup/restore dispatch and a 02:17 UTC daily schedule. After the local Admin Settings migration is applied and the workflow is merged to the default branch, scheduled runs read the private `backup_frequency` setting: `daily` runs every day, `weekly` runs Mondays UTC, and `manual` skips scheduled exports. A missing row temporarily defaults to daily during rollout; invalid values or query errors fail visibly. Manual backup always runs regardless of this setting, and restore remains a separate explicit dispatch into disposable PostgreSQL. Artifacts expire after 30 days. Standard GitHub-hosted runner usage is free for this public repository; scheduled starts may be delayed during platform load, so the Actions run history remains the source of truth for whether a day's backup completed. Production [backup run `45186202919`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45186202919) completed successfully on 23 November 2026. Before export, the workflow records a deterministic per-table rowset manifest; after `pg_dump`, it records the manifest again and refuses to upload an artifact if the hosted rows changed during export. It normalizes PostgreSQL session formatting and uses C collation for stable ordering. [Restore run `45186518604`](https://github.com/anton5267/rewind-letterboxd/actions/runs/45186518604) decrypted the artifact, restored into an ephemeral PostgreSQL 17.11 service, and confirmed that the restored manifest exactly matches the pre-export hosted manifest; it also scanned all tables and confirmed foreign keys and sequences. Private row counts and hashes were not logged. Artifact `14823687186` is encrypted and retained until 23 December 2026. Earlier archive-only rehearsals are `43932021794` and `44040026836`. This accepts encrypted application-schema snapshot/restore integrity only; it does not compare current live data with a local MySQL source or recover Auth, Storage, secrets, and Dashboard settings.

To verify an existing artifact without changing production, dispatch the workflow with `operation=restore` and the numeric `restore_run_id` of a non-expired backup. The job downloads the encrypted artifact, validates its checksums, decrypts it only in the runner's temporary directory, restores it into an ephemeral PostgreSQL 17.11 service and compares the restored rowset manifest against the encrypted pre-export hosted manifest. It scans all restored tables and checks that foreign keys and sequences exist. Private row counts and hashes are not written to public Actions logs. The runner and disposable database are removed when the job ends.

Configure repository Actions secrets at `https://github.com/anton5267/rewind-letterboxd/settings/secrets/actions` using the project's **session pooler** connection details, port 5432.

- `SUPABASE_BACKUP_HOST` — session pooler hostname.
- `SUPABASE_BACKUP_USER` — session pooler database username.
- `SUPABASE_BACKUP_PASSWORD` — database password.
- `REWIND_BACKUP_PASSPHRASE` — strong independent encryption passphrase, also retained in the owner's password manager for recovery.

For a manual restore, select the backup's workflow run ID; do not restore the production export into the hosted project. This restore workflow's disposable PostgreSQL target is the supported rehearsal path. The dump contains application schema/data. Auth identities, Storage objects, role definitions, Edge secrets and Dashboard settings require separate recovery handling. A successful rowset match proves archive integrity, not full cross-system recovery acceptance.

### Recovery scope and older helper

The GitHub Actions rehearsal covers the application schema. A full project recovery requires a separate target project and separate recovery inputs.

1. Recover Auth from an available protected Auth export or a provider backup that includes `auth`. Verify that restored Auth UUIDs match the linked application profiles. Restore providers, SMTP and exact redirect URLs from the approved configuration. With new signing keys, plan for users to sign in again. [Supabase Auth recovery guidance](https://supabase.com/kb/troubleshooting/migrating-auth-users-between-projects)
2. Restore the application schema with its required roles and functions. Recreate the media bucket and restore object bytes from a separate Storage copy. Verify that representative profile images resolve and that uploads and cleanup work in the recovery project. [Storage procedure](SUPABASE_OPERATIONS.md#profile-image-storage-and-cleanup) · [Supabase backup scope](https://supabase.com/docs/guides/platform/backups)
3. Deploy the reviewed Edge source, provision the required secrets through the protected secrets store, restore Cron and verify exact frontend origins. Test guest browsing, sign-in, email recovery and private actions on the recovery target before any traffic switch.

Auth and Storage recovery have not been rehearsed with this workflow. Actual recovery of either requires a usable source for the data and the corresponding configuration. Keep secrets and exports out of Git and public Actions logs.

The earlier Windows export helper belongs to the unpublished local checkout. Its CLI version, ACL/encryption checks, preflight/export commands and limitations are preserved in the [historical runbook](../archive/DEPLOYMENT_POSTGRESQL_2026_11_14.md#existing-windows-export-helper). The published GitHub Actions workflow provides the current cloud export path. The local MySQL VPS backup/restore scripts handle their own environment.

## References

- [Hosted operations, TMDB and Storage restoration](SUPABASE_OPERATIONS.md).
- [Current release evidence](RELEASE_EVIDENCE.md).
- [Historical deployment and recovery observations](../archive/DEPLOYMENT_POSTGRESQL_2026_11_14.md).
