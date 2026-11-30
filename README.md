# CivicFix

A React neighbourhood reporting portal with a Node API. The same API uses a local SQLite file during development and a shared Turso database on Vercel.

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

## Forgot password (email OTP)

Both login roles support account recovery. The user enters a registered email, requests a six-digit code, verifies it, then chooses and confirms a new password. Codes expire after 10 minutes and allow five incorrect attempts. Resend is limited to one per minute, five requests per email per hour and 30 per IP per hour. A verified reset token expires after 10 minutes, can be consumed only once, and resetting the password revokes existing sessions. The response to Send OTP is intentionally generic to avoid revealing registered addresses.

### Enable real email delivery

1. Create an account at https://resend.com and create a sending API key at https://resend.com/api-keys.
2. For real users, verify a domain you control at https://resend.com/domains and choose a sender such as `CivicFix <noreply@your-domain.com>`. For a test using only your Resend account's own email address, use `CivicFix <onboarding@resend.dev>`.
3. Create or edit `.env.local` in the project root (keep existing Turso settings). Generate a random secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Add the following three settings, replacing the placeholders:

```dotenv
CIVICFIX_RESEND_API_KEY=re_your_key
CIVICFIX_EMAIL_FROM="CivicFix <onboarding@resend.dev>"
CIVICFIX_OTP_SECRET=your_generated_secret
```

4. Restart `npm run dev`. For Vercel, set these same variables in the project environment settings and redeploy. Never commit or expose the secret or API key in frontend code.
5. Register with an email you control, log out, click Forgot password, request the OTP, check inbox/spam, verify the code, and reset the password. For admin recovery you must control the actual admin mailbox. Do not deploy using an email belonging to someone else.

Existing local data lives in `.data/`; back it up and retain it when updating files. The reset table is created automatically. No new npm dependencies are needed. If email delivery fails, check the server logs and Resend dashboard; the public response deliberately does not disclose account existence or provider delivery failures. Full browser and actual email delivery tests require installed dependencies and valid email service credentials.
