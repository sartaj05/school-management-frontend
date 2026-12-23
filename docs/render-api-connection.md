# Connect the Render frontend to Flask

`VITE_API_BASE_URL` is read while Vite builds the site. Set it on the React
Render Static Site, then trigger a new deploy.

1. In Render, open the Flask **Web Service** used by the school portal.
2. Copy its public `onrender.com` URL from the service page or **Settings →
   Domains**. Open `<that URL>/health` and confirm the health response is OK.
3. Open the React **Static Site → Environment** and set
   `VITE_API_BASE_URL` to the Flask URL plus `/api/v1`, for example
   `https://your-flask-service.onrender.com/api/v1`. Do not include a trailing
   slash.
4. In the Flask Web Service environment, set `CORS_ORIGINS` to the exact React
   origin, such as `https://eduflow-school-portal.onrender.com`. Include no
   route path. Preserve any other origins needed for local development.
5. Save the environment changes and redeploy both services. From the browser,
   sign in and confirm requests to `/api/v1/...` return API responses rather
   than a browser CORS error or `Failed to fetch`.

Do not put a database URL, payment secret, or other secret in the React
environment. Only the public Flask base URL belongs in `VITE_API_BASE_URL`.
