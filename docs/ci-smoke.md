# Browser API smoke checks

`quality` runs lint, unit tests and the production build. `billing-ui-smoke`
installs its own Chromium browser in GitHub Actions, starts Vite, and runs the
mocked expired-admin checkout, retry, failure, reconciliation and receipt
flows. It does not require a local browser or the private API repository.
`browser-api-smoke`
creates an isolated PostgreSQL database, starts the pinned Flask commit, seeds
synthetic accounts, and exercises login, student creation, finance, notifications,
offline errors, subscription history and reconciliation pagination.

The Flask repository is private. A repository administrator must configure the
Actions secret `API_REPO_READ_TOKEN` with read-only Contents access to
`SABIR02071992/Flak-API---For-School-Management-System-app`. Never commit a token.
Without that secret the API smoke job fails with an actionable preflight error;
it is not silently skipped. The independent `billing-ui-smoke` and `quality`
jobs still run. Update the
pinned API SHA in `.github/workflows/ci.yml` when its contract changes.

When `STAGING_WEB_E2E_BASE_URL` is configured, the staging smoke also requires
the repository variables `STAGING_API_BASE_URL` and
`PRODUCTION_API_BASE_URL`. `scripts/check-api-environments.mjs` validates both
HTTPS `/api/v1` URLs and rejects a shared API origin before browser login.
Configure these as non-secret Actions variables; do not use the production
URL for staging smoke.

Before merging, configure branch protection or a repository ruleset to require
`quality`, `billing-ui-smoke` and `browser-api-smoke`, including for
administrators, and require the branch to be up to date. Adding workflow jobs
alone does not make them required checks. This repository's `main` protection
now enforces the existing checks; update its ruleset to include
`billing-ui-smoke` and preserve the protection when changing repository settings.
