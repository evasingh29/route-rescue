# Route Rescue

## Deploy on Render Free

1. Put the app source in a Git repository that Render can access. Include the root `package.json`, `frontend/`, `backend/`, and `shared/`, with both npm lockfiles. Keep your local `Documents/` folder out of the deployment repository.
2. In the Render Dashboard, choose **New → Web Service** and connect the repository and branch that contain the app. Use the following settings.

| Render setting | Value |
| --- | --- |
| Language | Node |
| Root Directory | Leave blank when the app is at the repository root |
| Instance Type | Free |
| Build Command | `npm ci --prefix frontend --include=dev && npm ci --prefix backend --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Environment Variable | `NODE_VERSION=24` |

3. Select **Deploy Web Service**. When it is live, open the provided `https://<service-name>.onrender.com` URL and select **Start Game**. Appending `/api/health` to the same URL should return `{"status":"ok"}`.

Render supplies `PORT`. Fastify listens on that port at `0.0.0.0` and serves both the built Vue app and the API. Free services spin down after 15 minutes without incoming traffic. The first request after idle can take about a minute, and in-memory games reset when the service restarts. [Render web services](https://render.com/docs/web-services) · [Free plan limits](https://render.com/docs/free)

## Run locally

Use Node.js 24. From the project root, install each package's locked dependencies.

```sh
npm ci --prefix frontend
npm ci --prefix backend
```

For development, run these commands in separate terminals and visit `http://127.0.0.1:5173`. Vite forwards API requests to Fastify on port 3000.

```sh
npm --prefix backend run dev
npm --prefix frontend run dev
```

To test the production setup locally, stop the development backend, then run these commands from the project root and visit `http://127.0.0.1:3000`.

```sh
npm --prefix backend test
npm run build
npm start
```
