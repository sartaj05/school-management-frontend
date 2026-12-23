# EduFlow React School Management Website

React/Vite frontend for the multi-tenant EduFlow School Management System. It
connects to the Flask backend API and provides the role-aware school dashboard
for administrators, accounts staff, teachers and portal users.

## Included features

- School administration, student/teacher/parent directories and academics
- Attendance, exams, assignments, fees, library and notifications
- Parent/student portal, calendar, messaging and admissions
- Payroll, leave, inventory, transport and reporting
- Finance ledger, bank/payment reference matching and daily settlement closing
- Native PDF/XLSX report downloads and print-ready reports

## Run locally

Start the Flask backend first, then run from this directory:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to
`http://127.0.0.1:5000`. For another API server, copy `.env.example` to
`.env.local` and set `VITE_API_BASE_URL` to a URL ending in `/api/v1`.

## Render preview deployment

The frontend Blueprint in `render.yaml` requires `VITE_API_BASE_URL` to be set
when the Static Site is created. Use the actual deployed Flask service URL with
`/api/v1` appended; do not infer it from the service name. Then add the exact
React site origin to Flask `CORS_ORIGINS` and redeploy the API. Confirm health,
login, and a school workflow on the deployed site before using it for a guided
demo. See the Flask repository's `DEPLOYMENT_GUIDE.md` for database, storage,
backup, and worker limitations of the preview setup.

For a separate staging Static Site, use [`render.staging.yaml`](render.staging.yaml)
and follow [`docs/STAGING_SETUP.md`](docs/STAGING_SETUP.md). Point it only at
the backend staging API and add the deployed site origin to that API's
`CORS_ORIGINS`.

## Verify changes

```powershell
npm.cmd run test
npm.cmd run lint
npm.cmd run build
```

## Repository layout

- `src/components/` — feature screens and dashboard components
- `src/lib/api.js` — authenticated backend API client
- `src/pages/DashboardPage.jsx` — role-aware dashboard routing
- `tests/` — frontend unit tests
- `docs/README.md` — detailed frontend documentation index

Backend database setup, API contracts and server-side documentation are kept in
the separate Flask repository.

For deployment status and separate release work for each major capability, see
the backend [feature deployment readiness matrix](../Flak-API---For-School-Management-System-app/docs/FEATURE_DEPLOYMENT_READINESS_MATRIX.md).


## Website-to-app link setup

The real HTTPS domain, Android release fingerprint and Apple Team ID are pending. See [the deployment guide](docs/APP_LINK_DEPLOYMENT.md). No production app-link verification is claimed.
