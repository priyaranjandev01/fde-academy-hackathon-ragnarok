# LaneSure claims assistant frontend

React/TanStack user interface for the separate FastAPI service in `../app`.
The assistant sends questions to the live `POST /ask` API; it does not provide
mock answers when the backend is missing. The role switcher uses synthetic demo
identities and is not authentication.

## Run locally against the backend

1. From the repository root, start the FastAPI service: `python app/app.py`.
2. In this directory, copy `.env.example` to `.env.local`; set
   `VITE_API_BASE_URL` to the API origin, such as `http://127.0.0.1:8000` (no
   `/ask` suffix).
3. Run `npm install`, then `npm run dev`.
4. Open the Vite URL printed in the terminal. The backend allows
   `http://localhost:5173` and `http://localhost:8080` by default.

For another local or hosted frontend origin, set backend `FRONTEND_ORIGINS` to
its exact origin (scheme, host, and port; comma-separated for multiple origins).
For deployment, set frontend `VITE_API_BASE_URL` to the backend origin. Provider
keys belong only in the backend environment; never add them to a `VITE_` value.

## Deploy separately

Deploy the backend from the repository root using its Dockerfile. Deploy this
folder as the Vercel project root and set `VITE_API_BASE_URL` at build time.
After Vercel gives you the final site origin, set that exact origin in the
backend's `FRONTEND_ORIGINS` and redeploy the backend.

The backend uses a synthetic dataset. The browser role selector sends a chosen
demo identity and role; there is no real sign-in. Do not use this as an
identity system for real customer data.
