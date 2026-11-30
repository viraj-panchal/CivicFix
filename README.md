# CivicFix

A React neighbourhood reporting portal with a Node API. The same API uses a local SQLite file during development and a shared Turso database on Vercel.

## Run with Docker (fresh clone)

Install Docker Desktop (Windows/macOS) or Docker Engine with the Compose plugin (Linux). Start Docker, then run:

```sh
git clone https://github.com/viraj-panchal/CivicFix.git
cd CivicFix
docker compose up --build
```

Open http://localhost:5173. No API keys or Turso credentials are required for this local demo. The first startup creates a local SQLite database and the demo administrator (`civicfix@gmail.com`, password `admin@1234`). This password is for local evaluation only. To choose a different initial password, set `CIVICFIX_ADMIN_PASSWORD` in a local `.env` file before the first startup. Existing administrator passwords are not overwritten on restart.

The app listens on localhost only; the container runs the Vite development server with the existing Node API. A named volume, `civicfix-data`, persists accounts, complaints, and feedback. Use `docker compose down` to stop the app without deleting records. Do not use `docker compose down -v` unless you intentionally want to erase the local demo database. Docker does not connect to or modify the live Turso database. For production hosting use the Vercel instructions below.

To verify the fresh-clone setup, register a citizen, submit a complaint, sign in as admin in a separate browser profile, update the status, submit feedback as the citizen, and restart the container to verify persistence.

## Run locally

Install Node.js 22.12 or later, open this folder in a terminal, then run:

    npm ci
    npm run admin -- --setup
    npm run dev

Open the local URL printed by Vite. Create a resident account, open a service category, and submit a report. You can attach one JPG, PNG or WebP up to 1 MB. Under My complaints, search by complaint ID, title, citizen name, email, location or category. New complaints receive an eight-digit random ID. Existing references still work. The database is created automatically in .data/ and persists between restarts.

## Staff access

Create the initial administrator account once from a trusted terminal. For local SQLite development the setup command defaults to the requested demo password. For a shared database, copy `.env.example` to `.env.local`, fill in the database credentials and a unique `CIVICFIX_ADMIN_PASSWORD`, and run:

    npm run admin -- --setup

Use `civicfix@gmail.com` on the **Admin sign in** page. For local testing, the default password is `admin@1234` unless overridden by `CIVICFIX_ADMIN_PASSWORD`. The login page has Citizen and Admin options. Registration requires eight characters, an uppercase letter and a special character. Emails are normalized to lowercase. For a live database, use a unique password. Remove `CIVICFIX_ADMIN_PASSWORD` from the local file after setup. The database stores a salted password hash and setup leaves existing accounts untouched.

To grant staff access to another registered account, run `npm run admin -- staff@example.com`. Staff sign in through the Admin sign in page. They can view all complaints, submitted photos, citizen names and sign-in emails, and filter by status or category. Only staff can change complaint status. Staff may delete any complaint; citizens may delete only their own, with confirmation. Deletion permanently removes the complaint and its feedback. Citizens see their own complaints and can rate a resolved complaint once. Both dashboards refresh every five seconds while visible and when the window regains focus. Staff see each rating and written review, plus average satisfaction.

## Deploy to Vercel

1. Create a Turso database and obtain its database URL and auth token.
2. Import the whole project folder into Vercel. Select Vite, use npm run build as the build command and dist as the output folder. The api directory must be at the project root so Vercel includes the Node function.
3. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the Vercel project's environment settings, then deploy. Use a separate database for preview deployments if enabled. Keep credentials server-side.
4. Copy .env.example to .env.local on your computer, set the matching database URL and token, and run the one-time staff setup with a unique password. A local server started with those variables also uses that remote database.
5. Check registration, photo submission, status updates and feedback using a resident and a staff account before directing residents to the deployment.

Build the frontend locally with npm run build. Serving dist alone only serves the interface. Use npm run dev for a local server that includes the API.

## Replacing the older CivicFix app

This package replaces the full project, including the HTML entry point. The older app kept accounts, photos and complaints in individual browser profiles. A fresh database starts empty. Existing records from the server-backed ZIP remain available when it uses the same database. Existing local records remain in those browser profiles under the old origin. Export any records you need before clearing browser data. Residents create fresh accounts. The old administrator account, if present in an existing database, is not automatically removed. Review existing staff accounts before deployment.

## Files

- src/App.jsx and src/App.css — pages, forms, dashboards and responsive styling
- src/main.jsx and index.html — React entry point and page metadata
- api/civic.js — sessions, reporting, photo access, staff actions and feedback
- server/db.js — schema, password hashing and database connection
- scripts/admin.js — initialize administrator credentials or grant staff access to an existing account
- vite.config.js — connects the API during local development

Hero photograph: https://images.unsplash.com/photo-1519501025264-65ba15a82390

## Verification

Run `node --test tests/permissions.test.js` for SQLite ownership and feedback predicate tests (Node 22+). For end-to-end testing, register two citizens in separate browser profiles, submit a report, change its status using an admin session, confirm the citizen sees it, submit feedback after resolution, verify the admin sees it, and test owner-only deletion.

Password recovery by email is not supported. Keep account passwords safe.
