# React staging setup

Use [`render.staging.yaml`](../render.staging.yaml) to create a separate Render
Static Site for branch `sartaj`. Keep the existing production/preview Blueprint
separate. The staging frontend build requires the real staging Flask API URL;
Render generates service hostnames, so supply the actual URL rather than
guessing it from the service name.

## Configure the site and API

1. Deploy the backend staging service from the backend repository's
   [`render.staging.yaml`](../../Flak-API---For-School-Management-System-app/render.staging.yaml).
2. Copy the deployed API origin and set `VITE_API_BASE_URL` on the React staging
   service to `https://<actual-staging-api-host>/api/v1`.
3. Deploy the React staging service. Copy its exact HTTPS origin, without a
   path, and add it to the backend staging service's `CORS_ORIGINS` value.
   Redeploy the API after changing CORS.
4. Check the site's login and one representative school workflow using
   synthetic demo accounts and data.

The build runs `validate:render-api`, which rejects missing values, non-HTTPS
URLs, and URLs that do not end exactly in `/api/v1`. Render's `sync: false`
setting requests a value when the Blueprint is first created. Add changed
values manually in the service Environment page during later Blueprint syncs.

This setup is for synthetic staging data only. Do not point the site at the
production API or database. See the backend staging guide for database,
storage, and payment limitations.

The React CI workflow has an opt-in `staging-browser-smoke` job. Enable it by
setting the Actions variable `STAGING_WEB_E2E_BASE_URL` to the deployed site
origin and adding `STAGING_E2E_SCHOOL_DOMAIN`, `STAGING_E2E_ADMIN_EMAIL`, and
`STAGING_E2E_ADMIN_PASSWORD` as repository secrets for a synthetic demo admin.
The smoke signs in and loads the Fees collection register without creating or
changing records. It remains unrun until the staging site and demo account are
available.

Render documents [Blueprint YAML and environment variable behavior](https://render.com/docs/blueprint-spec).
