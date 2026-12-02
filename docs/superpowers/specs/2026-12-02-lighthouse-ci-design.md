# Lighthouse CI Design

## Intent

Give REWIND maintainers repeatable Lighthouse measurements for public user routes on every pull request, so regressions in loading, accessibility, and browser best practices are visible before release.

## Goals

- Run Lighthouse against the production-built frontend, not the Vite development server.
- Audit a small set of representative Ukrainian public routes.
- Keep report files in the GitHub Actions run artifact; do not upload them to temporary public storage. The repository is public, so report artifacts inherit public repository read access.
- Start with stable accessibility and best-practice gates plus a non-blocking performance baseline, since performance scores vary across hosted runners.

## Non-goals

- Replace Playwright E2E, axe checks, or real-user testing.
- Audit SEO scores on app routes whose deliberate `noindex` policy lowers Lighthouse SEO scores.
- Change production hosting, Supabase, TMDB, or application behavior.

## Approaches

1. Keep the existing browser tests and rely on manual DevTools/Lighthouse runs: no CI cost, but regressions are easy to miss.
2. Add a dedicated Lighthouse CI job that builds the app and audits representative routes: small CI cost, repeatable evidence, and no production writes. **Selected** because the user asked for autonomous ongoing quality checks.
3. Upload reports to Lighthouse CI temporary public storage: convenient hosted links, but creates an additional public copy and is unnecessary because GitHub Actions artifacts suffice.

## Design

Add a dedicated job to the existing GitHub Actions workflow. Build the frontend with the same public Supabase configuration as GitHub Pages, serve the compiled build with Vite Preview on `http://127.0.0.1:5174` (an origin explicitly allowed by the Edge API), verify the guest home, film catalogue, and public lists pages render successfully with HTTP 200 JSON site config, a nonempty H1, completed page loading, no global retry error, and no non-GET API requests, then run Lighthouse three times on those routes. Use Node 22.19.0 or newer for LHCI 0.16.1. Skip the job for fork pull requests so their code cannot spend production API quota. Preserve HTML/JSON reports as a 30-day workflow artifact even if an assertion fails. Since the repository is public, these reports are public to repository readers; the audited pages are public and no account-specific data or secret keys are supplied. Initially fail on accessibility or best-practice scores below 90 and report performance below 90 as a warning.

## Constraints

- Use a pinned Lighthouse CI CLI version.
- Keep the workflow read-only (`contents: read`).
- Reports are stored in GitHub Actions, not a third-party upload service; they inherit the public repository's read access.
- Only public pages are audited, with no user-specific data or secret credentials.
- Do not pass account passwords, service-role keys, or other secrets to Lighthouse.
- Skip SEO assertions for `noindex` application shells.
