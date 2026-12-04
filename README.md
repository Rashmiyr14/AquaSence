# AquaSense

AquaSense combines water-balance and consumption anomaly detection, daily demand forecasting, and action recommendations in a React dashboard backed by FastAPI.

## Run locally

### One integrated server

Build the frontend once, then FastAPI can serve the dashboard, API, and intelligence results from one address:

```powershell
cd frontend
npm ci
npm run build
cd ..\backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000` for the dashboard. The frontend calls `/api/intelligence` on that same server, which runs the anomaly detection, forecasting, and recommendation modules. API documentation is at `http://127.0.0.1:8000/docs`.

### Frontend development mode

For live frontend editing, run FastAPI from `backend` as above, and in a second terminal run:

```powershell
cd frontend
npm run dev
```

Open the Vite URL it prints. Vite proxies `/api` requests to FastAPI on port 8000.

The dashboard uses `data/sample_data.csv` as a demonstration dataset because real campus data is not available yet. Replace it with campus readings using the same column format when they become available.

## Alerts and community reports

Alert sounds are off by default. Enable them from the dashboard header to hear a short tone when a new high-severity alert appears.

The **Report a place** form lets a person describe an issue, attach or take a JPEG/PNG/WebP photo (up to 5 MB), and optionally share their current coordinates. The browser requests location permission only after the person selects **Use my current location**; a place name can be entered instead. Reports are saved in the local SQLite database and photos under `backend/uploads/issue-reports/`. This demo API does not include user accounts or role-based access controls, so add access controls and retention rules before exposing it beyond a trusted local network.

Each report also has a staff review workflow: set its status to **New**, **Under review**, or **Resolved**, assign it to a staff member or team, and save staff notes. Review updates are persisted in SQLite. The workflow is not protected by sign-in in this local demo, so review notes and assignments are visible to anyone who can access the app; do not enter sensitive details. Add authentication and authorization before using it with untrusted users.