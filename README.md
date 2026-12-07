# Life Tracker

Track your December challenge, habits, gym workouts, food, spending and savings, with separate logins for each person and a super admin who can open anyone's account.

Every screen is driven by a config stored in the database. The frontend draws only what the config describes: the menu, the sections, every field and dropdown, the daily targets and the gym plan. Change any of it from the **Customize** screen, with no code changes.

```
frontend/   Next.js 16 (App Router, TypeScript): login, sidebar / tablet rail / mobile hamburger, config-driven screens
backend/    FastAPI (Python): service modules users · config · entries · analytics · admin
supabase/   SQL migration: tables, row-level security, least-privilege API role
```

## How it fits together

```
Browser ──(Supabase Auth: sign up / sign in / reset)──▶ Supabase Auth
   │
   └──(Bearer access token, HTTPS)──▶ FastAPI ──(tracker_api role)──▶ Supabase Postgres
```

* **Login:** Supabase Auth handles sign-up, email confirmation, sign-in and password reset. The browser never sees the database.
* **API:** FastAPI checks every token against your Supabase project's signing keys. It then reads and writes only the signed-in user's rows.
* **Super admin:** sends an `X-Act-As: <user id>` header to work inside another user's account. The API allows this only for `super_admin` and writes every change to `audit_logs`.
* **Config-driven:** `GET /api/v1/config` returns the user's config. Entries are validated against the field definitions in that config, so a field or dropdown option that isn't in your config is rejected.

### Backend service modules

| Module | Routes | Owns |
|---|---|---|
| users | `GET/PATCH /api/v1/me` | who you are, whose account you're viewing |
| config | `GET/PUT /api/v1/config`, `POST /api/v1/config/reset`, `GET /api/v1/plan/{date}` | the config (validated, versioned) and each day's resolved plan |
| entries | `/api/v1/modules/{module}/days/{date}` and `/items` | daily checklist records and list items (spending, food, gym…) |
| analytics | `GET /api/v1/analytics/{module}` | totals, per-day sums, category breakdowns, top items |
| admin | `GET /api/v1/admin/users`, `/admin/audit` | user list and audit trail (super admin only) |

Each module has its own router and logic and shares only `app/core` and the config service. Any module can later move into its own service behind a gateway without changing the API.

## Security built in

* Tokens are verified for signature, expiry, audience and issuer (JWKS or the legacy HS256 secret). `alg: none` and unexpected algorithms are rejected.
* Every query is scoped to the caller's user id. Another user's item returns 404, so ids can't be probed.
* Act-as is restricted to super admins and audited. Roles can be changed only in the database, never through the API.
* Strict input validation:
  * The config schema forbids unknown keys and checks every cross-reference.
  * Entries are checked against field types, numeric ranges, dropdown options and text length limits.
  * Request bodies are capped at 600 KB, and there's a limit on items per day.
* Rate limiting: all requests and writes are limited per client.
* Security headers on both apps:
  * Frontend: a CSP with a per-request nonce, plus `frame-ancestors 'none'`, HSTS and `nosniff`.
  * API: `no-store` caching.
  * Strict CORS allowlist on the API.
* Database:
  * Row-level security is on for every table, and anon/authenticated users have no grants, so the public Supabase REST API can't read this data.
  * The API uses a least-privilege `tracker_api` role.
* Errors return a request id but never stack traces. JSON logs never include tokens or entry contents.
* Optimistic concurrency on config saves, so two tabs can't overwrite each other silently.
* Open-redirect-safe login redirects. Password reset never reveals which emails exist.
* Containers run as non-root users. API docs are disabled in production, and the API refuses to start with unsafe production settings.

## Set up (about 20 minutes, all free tiers)

### 1. Supabase (database + login)
1. Create a project at supabase.com (Mumbai region is closest to India).
2. **SQL Editor:** open `supabase/migrations/0001_init.sql`, replace `CHANGE_ME_TO_A_LONG_RANDOM_PASSWORD` with a long random password, and run it.
3. **Authentication → URL configuration:**
    * Set the Site URL to your frontend URL.
    * Add `https://YOUR-SITE/auth/callback` and `http://localhost:3000/auth/callback` to the redirect URLs.
4. **Project Settings → API:** copy the Project URL and the publishable (anon) key.
5. **Connect → Transaction pooler:** copy the connection string. For the API, use user `tracker_api.<project-ref>` with the password you set.

### 2. Backend locally
```bash
cd backend
cp .env.example .env              # fill in SUPABASE_URL, DATABASE_URL, CORS_ORIGINS
pip install -r requirements-dev.txt
pytest -q                         # 19 tests: auth, isolation, admin, validation, analytics
uvicorn app.main:app --reload     # http://localhost:8000/docs
```

### 3. Frontend locally
```bash
cd frontend
cp .env.example .env.local        # Supabase URL + publishable key, API URL
npm install
npm run dev                       # http://localhost:3000
```

### 4. Make yourself super admin
Sign up in the app, confirm your email, then run this in the Supabase SQL editor:
```sql
update public.profiles set role = 'super_admin' where email = 'you@example.com';
```
Nitin signs up with his own email. As super admin you'll see **Users** in the menu and can open his account.

### 5. Deploy (free)
* **Backend → Render** (New → Web Service → this repo → root `backend`, Docker). Add the env vars from `backend/.env.example` with `ENVIRONMENT=production` and `CORS_ORIGINS=https://your-app.vercel.app`. Free services sleep after 15 minutes idle, so the first request afterwards takes about a minute.
* **Frontend → Vercel** (import the repo, root `frontend`). Add the four `NEXT_PUBLIC_*` variables. Use your Render URL for `NEXT_PUBLIC_API_URL` and your Vercel URL for `NEXT_PUBLIC_SITE_URL`.
* Update the Supabase Site URL and redirect URLs to the Vercel domain.

Supabase free projects pause after a week with no database activity. Logging daily keeps yours active.

### Docker (optional)
`docker compose up --build` runs both apps after filling in `backend/.env` and exporting the `NEXT_PUBLIC_*` variables.

## Customizing

The **Customize** screen edits the config. Nothing is saved until you press Save, and the API validates the whole config before storing it.

| Tab | What you can change |
|---|---|
| Menu | Rename, reorder, hide and choose icons for menu items. Add a new section: a list (like Spending), a daily checklist (like Daily) or a dashboard. |
| Sections and fields | Add, remove and reorder fields. Set each field's type (number, money, text, dropdown, tick box), unit, required flag and the weekdays it appears. Also set daily targets, quick-add buttons, period goals, grouping, and the widgets for dashboards. |
| Dropdown lists | Categories, food units, meals, sets and the exercise library (one option per line), plus new lists. |
| Daily targets | A grid of every date in the period for each target or note column. You can add columns. |
| Gym plan | Weekly schedule; each session's exercises with sets for light and full weeks, reps, core and cardio; the week-by-week phases. |
| General | App name, plan name and start/end dates. |

To add a new kind of data later, such as water intake, mood or weight:
1. On the Menu tab, add a section.
2. Add its fields under Sections and fields.
3. Optionally add a dashboard widget.

No code is needed.
