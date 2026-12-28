# Budget Tool

Self-hosted personal budgeting app built with Next.js App Router, TypeScript, Tailwind CSS, SQLite, and cookie sessions.

The app supports up to 3 budget plans per user and keeps user state isolated by account.

## Install on iPhone

Serve the production build over HTTPS. Open the site in Safari, tap Share,
choose Add to Home Screen, enable Open as Web App if available, and tap Add.
Sign in from the Home Screen icon. Tap Account to choose System, Light or Dark.

Overview shows the monthly budget. Tap a row to edit its details. Done applies
the change and starts a save immediately. Cancel leaves saved values alone.
Wait for Saved before closing. If a save fails, keep the app open and retry.
Unsaved changes live only in memory and can be lost if iOS closes the app.

The production service worker requires HTTPS or localhost. It caches only a
public offline page. Opening a budget requires a connection. After a deployment,
close existing windows and reopen online to pick up the new version. Increment
the cache version in `public/sw.js` when changing the offline page.

## Features
- Username/password auth with server-side sessions.
- Optional dev login shortcut outside production.
- Multi-plan support:
  - up to 3 plans per user
  - switch, create, rename, and delete plans
  - dedicated plans management page
- Budget editor with:
  - yearly salary
  - bonus (none, fixed amount, or % of salary)
  - expenses (monthly or bi-weekly frequency)
  - investments: `tfsa`, `fhsa`, `rrsp`, `emergencyFund` (monthly or bi-weekly per bucket)
- Serialized saves to SQLite for the active plan, with retry on failure.
- Monthly summary: net income, total expenses, total investments, leftover cash.
- Expanded summary popup: allocation percentages, coverage ratio, and 12-month projections.
- Ontario employment income estimates and annual investment limits with automatic CRA updates.

## Financial rules and saved plans

The Node service checks for updates at startup and hourly when running. Downloads
are due monthly through October, weekly in November and daily in December.
Failures and missing current-year rules retry daily. Keep the SQLite volume
persistent and allow outbound HTTPS to `www.canada.ca`. No external scheduler,
API keys or access to personal CRA accounts are needed. The updater sends no
plan or account data.

The importer reads the [CRA T4127 index](https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas.html),
[registered plan limits](https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html),
[FHSA rules](https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/first-home-savings-account/contributing-your-fhsa.html)
and [RRSP rules](https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/rrsps-related-plans/contributing-a-rrsp-prpp/contributions-affect-your-rrsp-prpp-deduction-limit.html).
The app selects the latest applicable January or July edition by Toronto date.
The budget loads rules with its state and calculates locally. The 2026 and 2027
January editions ship in `lib/financial-baseline.json`. Revisions persist in
`financial_rules` and the last attempt in `financial_refresh`. A failed check
leaves saved rules in place and shows a warning. If it persists, check service
logs for “CRA update deferred” and review `lib/cra.ts` against the publications.
New formula structures, markup changes, values moving more than 25% or large
changes in reference pay may require review and a code update.

Estimates assume full-year Ontario employment, standard personal credits and
no dependants. Salary and bonus are combined. Actual payroll rounding, other
credits and final tax returns can differ. Investment estimates show annual
additions before personal adjustments. In Investments, enter total personal
room for the year to override an estimate. Clear the field to restore the
estimate. Zero explicitly means no room.

Back up the SQLite volume before deploying. Existing plans are converted in
memory when read and persisted on their next save. The old `rrspIncome2025`
amount stays under 2025 in `rrspIncomeByYear`. Enter the newly completed
year's earned income after rollover. Income and room history stay with each
plan. Run `npm test` for offline tax, importer, rollover and migration checks.

## Tech Stack
- Next.js 16 App Router (single service)
- React 19 + TypeScript
- Tailwind CSS
- SQLite via `better-sqlite3`
- `bcryptjs` password hashing
- Cookie sessions (`HttpOnly`, `SameSite=Lax`)

## Rendering and Navigation

Cache Components and partial prefetching reuse the layout and page loading shells.
The Next.js `ensureStatic = "prefetch"` guarantee and `navigation()` boundaries
keep session checks and personalized UI out of prefetches; authentication still
runs on navigation. Budget and plan data remain uncached behind the existing
`no-store` APIs. Overview and Expenses share one editor. Returning from
Plans reloads the active plan. A clean editor refreshes on resume.

Run `node --test tests/editor.test.mjs` with Node 24 for editor regression tests.

## Local Development
1. Install dependencies:
   ```bash
   npm ci
   ```
2. Start dev server:
   ```bash
   npm run dev
   ```
3. Open:
   - `http://localhost:4050`

Notes:
- `Sign Up` is enabled only when `ALLOW_SIGNUP=true`.
- `Development login` is available only when:
  - `NODE_ENV !== "production"`
  - `DEV_LOGIN_ENABLED !== "false"`
- `DEV_LOGIN_USERNAME` defaults to `dev-user` and must match `^[a-z0-9_-]{3,32}$`.

## Production Docker (`docker-compose.yml`)
Run:
```bash
docker compose up --build -d
```

Current production-oriented defaults:
- `NODE_ENV: production`
- `PORT: 4050`
- `HOSTNAME: 0.0.0.0`
- `DATABASE_PATH: /data/budget.db`
- `ALLOW_SIGNUP: "false"`
- `SECURE_COOKIES: "true"` (expects HTTPS)
- Rate limits enabled for all `/api/*`
- Host bind: `127.0.0.1:4050:4050`

## Local HTTP Docker Testing (`docker-compose-dev.yml`)
Run:
```bash
docker compose -f docker-compose-dev.yml up --build -d
```

Current defaults:
- `NODE_ENV: production`
- `ALLOW_SIGNUP: "true"`
- `SECURE_COOKIES: "false"`
- Host bind: `4050:4050`
- Uses host-native container architecture by default (faster on Windows/x86_64 and ARM hosts).

Important:
- Because this file sets `NODE_ENV: production`, dev login is disabled in this mode.
- If you need to force ARM images on non-ARM hosts, set `DOCKER_DEFAULT_PLATFORM=linux/arm64` before running compose.

## Environment Variables
- `PORT` (default `4050`)
- `HOSTNAME` (default `0.0.0.0`)
- `DATABASE_PATH` (default `/data/budget.db`, fallback `./data/budget.db` if directory creation fails)
- `ALLOW_SIGNUP` (`"true"` or `"false"`)
- `SECURE_COOKIES` (`"true"` or `"false"`)
- `DEV_LOGIN_ENABLED` (`"false"` disables dev login outside production)
- `DEV_LOGIN_USERNAME` (default `dev-user`)
- `API_RATE_LIMIT_WINDOW_MS` (default `60000`, clamped)
- `API_RATE_LIMIT_GENERAL_MAX` (default `120`, clamped)
- `API_RATE_LIMIT_AUTH_MAX` (default `15`, clamped)

## Authentication and Sessions
- Session cookie: `budget_session`
- Session TTL: 30 days
- Session storage table: `sessions`
- Expired session cleanup runs in-process periodically during requests
- Mutating auth/state/plan routes enforce origin/host match (`Origin` vs `Host`/`X-Forwarded-Host`)

## API Endpoints
- `POST /api/auth/signup`
  - Requires `ALLOW_SIGNUP === "true"`
  - Username: `^[a-z0-9_-]{3,32}$`
  - Password length: `8-128`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/dev-login` (non-production only, if enabled)
- `GET /api/me` -> returns `{ username }` when authenticated
- `GET /api/state` -> returns state for active plan and plan metadata
- `PUT /api/state` accepts `{ planId, state }` and saves the sanitized active
  budget. Missing or stale IDs return HTTP 409. Reload older clients before
  editing after this upgrade. No database migration is required.
- `GET /api/plans` -> returns plans list, active plan id, max plans
- `POST /api/plans` -> creates a new default-state plan and makes it active
- `POST /api/plans/switch` -> sets active plan for current session
- `PATCH /api/plans/:planId` -> renames plan
- `DELETE /api/plans/:planId` -> deletes plan (cannot delete last remaining plan)

## Budget Limits and Sanitization
Server-side sanitization happens in `lib/budget-state.ts`.

Limits:
- `yearlySalary <= 500000`
- bonus amount `<= 100000`
- bonus percent `<= 100`
- each expense amount `<= 10000`
- each investment bucket (`tfsa`, `fhsa`, `rrsp`, `emergencyFund`) `<= 10000`

Frequency values:
- `monthly`
- `bi-weekly` (converted to monthly equivalent for totals)

## Database Model
Tables:
- `users(id, username UNIQUE, password_hash, created_at)`
- `plans(id, user_id, name, created_at, updated_at)`
- `plan_states(plan_id PRIMARY KEY, state_json, updated_at)`
- `sessions(id, user_id, token_hash UNIQUE, active_plan_id, expires_at, created_at)`

State persistence:
- one JSON snapshot per plan in `plan_states.state_json`
- active plan stored per session in `sessions.active_plan_id`
- overwrite-on-save via upsert for active plan

## API Security Headers and Rate Limits
Applied by `proxy.ts` on `/api/:path*`.

Headers:
- `Cache-Control: no-store`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: same-origin`
- `Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`
- `Permissions-Policy` (sensitive browser APIs disabled)
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `X-DNS-Prefetch-Control: off`
- `X-RateLimit-Limit`
- `X-RateLimit-Remaining`
- `X-RateLimit-Reset`
- `Retry-After` on `429`

Default limits:
- `/api/auth/*`: 15 requests / 60 seconds / client IP
- other `/api/*`: 120 requests / 60 seconds / client IP

## Backup
Back up `/data/budget.db` from the volume/container.

Examples:
```bash
docker compose exec budget-app sh -c "cp /data/budget.db /data/budget-backup.db"
```

```bash
docker cp <container_id>:/data/budget.db ./budget.db
```

## Ports
To change host port, update:
- `ports` mapping in compose
- `PORT` environment value if container port changes

Example (host `5050` -> container `4050`):
```yaml
environment:
  PORT: 4050
ports:
  - "127.0.0.1:5050:4050"
```

Then rebuild/restart:
```bash
docker compose up -d --build
```

## Scripts
- `npm run dev` -> `next dev -p 4050`
- `npm run build` -> `next build`
- `npm run start` -> `next start -p 4050`
- `npm run lint` -> `eslint .`

## Current Gaps
- No automated test suite is configured yet.
