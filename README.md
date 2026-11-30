# 🎅 Santa's Wishlist & Santa's Randomizer

A Christmas Secret Santa system built with **Next.js 14 (App Router)**, **Node.js**, **SQLite (better-sqlite3)** and **Nodemailer (Gmail)**.

* **Santa's Wishlist** (participants): `http://localhost:3000/`
* **Santa's Randomizer** (admin portal): `http://localhost:3000/admin`

Both are separate portals in one Next.js app with one SQLite database, so they always stay in sync. Participants use `/login`, `/register`, and `/dashboard`; administrators use `/admin/login` and `/admin`. Each portal has its own login screen, server-protected route-group layout, session type, and role-specific API routes. Signing into one portal invalidates the other portal's session in that browser.

## 1. Requirements
* Node.js 22 or newer (22/24 LTS or 26). `better-sqlite3` 12.11.1+ ships prebuilt binaries for these, so no C++ compiler is needed. Older `better-sqlite3` 11.x has no Node 26 binary and fails to compile on it.
* On Windows, keep the project outside synced/scanned folders if you get `EPERM` errors during `npm install` (e.g. `C:\dev\santas-wishlist`).
* A Gmail account to send mail from.

## 2. Install
```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

## 3. Environment variables (`.env`)
| Variable | Purpose |
|---|---|
| `APP_SECRET` | **Required.** 32+ random chars, used to key-hash OTPs. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | Public site URL (used in invitation emails). |
| `GMAIL_USER` | Gmail address that sends the emails. |
| `GMAIL_APP_PASSWORD` | 16-character Google App Password (see below). |
| `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` / `GMAIL_REFRESH_TOKEN` | Optional OAuth2 alternative to the App Password. |
| `DATABASE_PATH` | Defaults to `./data/santa.db`. |
| `COOKIE_SECURE` | In production cookies are `Secure`. Set `false` only if you serve over plain http (e.g. a LAN test). |
| `TRUST_PROXY` | `true` only behind a reverse proxy you control (uses `X-Forwarded-For` for rate limits). |

### Gmail SMTP setup (App Password)
1. Google Account → **Security** → turn on **2-Step Verification**.
2. Google Account → **Security → App passwords** → create one named "Santa's Wishlist".
3. Put the 16 characters in `GMAIL_APP_PASSWORD` and your address in `GMAIL_USER`.

Gmail limits a normal account to roughly 500 recipients/day, which is plenty here. Emails are paced ~0.4 s apart.

> **Dev mode without Gmail:** if `GMAIL_USER` is not set and `NODE_ENV` is not `production`, emails are **printed to the server console** instead of sent (so you can test OTP codes). In that mode "sent" in the admin table only means "printed". In production a missing Gmail config makes sending fail loudly.

## 4. Initialise SQLite & create the admin
The database and tables are created automatically on first use. To do it explicitly:
```bash
npm run init-db
npm run create-admin -- santa "a-long-passphrase-here"     # username + password (10+ chars)
```
Re-running `create-admin` with the same username resets that admin's password. There is no public admin registration.

## 5. Run
```bash
npm run dev                      # development
npm run build && npm start       # production
```
Participants: <http://localhost:3000> · Admin: <http://localhost:3000/admin>

## 6. How it works (short)
* **Registration:** name + Gmail → duplicate check (name case-insensitive; Gmail lowercase and dot-insensitive) → pending record **reserves** both → 6-digit OTP emailed (HMAC-hashed in DB, 5-minute expiry, 5 attempts, 60 s resend cooldown, max 5 resends) → on success the user row is created atomically and a session starts. Abandoned pendings expire after 30 min and are purged every 10 min.
* **Returning users / admin-added users:** `/login` → Gmail → OTP. Admin-added participants are created *unverified* and verify this way.
* **Wishlist:** max 3 items, max 3 links each, enforced in the API **and** by SQLite triggers. Product images come from `og:image`/Twitter metadata fetched server-side (SSRF-protected); if none is found a gift placeholder appears and a manual image URL can be pasted.
* **Participant numbers** come from a monotonic counter: deleting #2 never renumbers #3, and numbers are never reused.
* **Draw:** one transaction creates the draw, a uniformly random **derangement** (shuffle with `crypto.randomInt`, rejection of any fixed point), unique random 6-digit Secret Santa numbers, assignments and pending email logs. A unique index allows only one active draw. Emails are sent **after** commit from the saved rows, so a failed email never changes an assignment; use *Retry* in the admin table.
* **Reset draw** (admin password required) marks the draw `cancelled` (history kept) and unlocks editing/deleting. Participants who were already emailed would be told a different person on a new draw, so use it deliberately.
* **Security:** bcrypt admin hashes, server-side sessions in SQLite (httpOnly, SameSite=Lax cookies), separate admin and participant session cookies, server-side route protection for `/admin` and `/dashboard`, role checks on every protected API, Origin checks on state-changing requests, SQLite-backed rate limits, parameterised SQL, names-only participant directory API, and an assignment API that returns only the logged-in participant's own recipient.

## 7. Tests
```bash
npm test
```
Runs offline (Node 22+ for the built-in `node:sqlite`): derangement across 2–60 participants, name/Gmail/URL validation, SSRF guard, metadata extraction, and the real SQL schema (unique constraints, 3-item / 3-link triggers, self-assignment and duplicate-recipient prevention, one-draw rule, admin queries).

### Manual checklist before sending real emails
Participant login vs admin login separation · direct unauthenticated `/admin` and `/dashboard` access redirects · cross-portal session invalidation · Registration · duplicate name (try `JOHN DOE`) · duplicate Gmail · OTP delivery / wrong code / expiry / resend cooldown · wishlist limits · image previews · admin login · numbering after a delete · edit/add/delete participants · stats · draw with 2, 3 and 10 people · repeat-draw blocked · Gmail delivery · retry (temporarily break `GMAIL_APP_PASSWORD`, draw, fix it, retry) · restart the server and confirm data persists.
