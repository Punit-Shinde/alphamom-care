# Plan 2: Remote backend for development (Cloudflare Workers + D1, free)

Status: plan only. Nothing built yet.

Goal: run the backend online so testers use the app against a real server, at zero cost and
with no credit or debit card. The app keeps its offline mode as a switch until server mode is
proven.

## Why Workers + D1

- Free plan, no card: Workers, D1 (SQLite) and `*.workers.dev` HTTPS all work without one.
- D1 is SQLite, so the tables and SQL in `backend/src/db.ts` carry over unchanged.
- D1 Time Travel restores the database to any minute of the last 7 days, free.
- Upgrade path is $5 a month (Workers Paid) with no data move.

Free limits as last checked (confirm on cloudflare.com before starting): about 5 GB of D1
storage, 5 million rows read and 100,000 rows written per day, 100,000 Worker requests per
day, 10 ms of CPU per request (waiting on D1 does not count), one database up to 10 GB.

Main risk: the 10 ms CPU limit. Encryption, the reminder scheduler and backup restore are
the heavy parts; the plan keeps each call small. If they still go over, Workers Paid raises
the limit to 30 s.

## Accounts

| Account | For | Card |
|---|---|---|
| Cloudflare | Workers, D1, `workers.dev` address | No |
| Expo | App builds and over-the-air updates (probably exists already) | No |
| UptimeRobot | Pings `/health` every 5 minutes, emails when down | No |
| GitHub | Weekly encrypted backup export by GitHub Actions to a private repo | No |

Not used now because they ask for a card: Cloudflare R2, Oracle Cloud, Hetzner.

## What changes

| Part | Today | On Workers |
|---|---|---|
| Web framework | Express | Hono (same route paths and JSON shapes) |
| Database | `node:sqlite` `DatabaseSync`, synchronous | D1, async: about 260 `prepare()` calls gain `await` |
| Transactions | `BEGIN`/`COMMIT` in `alphiRoutes.ts`, `medicineRoutes.ts` (batch), `backupPortable.ts` (restore) | `db.batch()` (all or nothing); restore split into chunks |
| Schema | `CREATE TABLE` plus try-`ALTER` in `db.ts` | Numbered `.sql` files run by `wrangler d1 migrations apply` |
| Reminder scheduler | `setInterval` every 60 s in `server.ts` | Cron Trigger every minute |
| Crypto | `node:crypto` (AES-GCM/CBC, hashes, random, `timingSafeEqual`) | Same calls through the `nodejs_compat` flag |
| Secrets | `.env` | `wrangler secret put JWT_SECRET` etc. |
| Rate limits | In-memory map in `security.ts` | A D1 table (Worker memory is not shared between requests) |
| Shared code | `shared/src/*` | Imported unchanged |
| Photos | Not on the server | Compressed images in a D1 table, capped at about 500 KB each |

## Steps

### Step 1: Async database layer (no hosting change)

1. Add `backend/src/dbAdapter.ts` with a small interface: `get`, `all`, `run`, `batch`, all
   returning promises.
2. One adapter wraps `node:sqlite` (local runs and the existing tests); one wraps D1.
3. `createApp(db)` and `requireAuth(db)` take the interface instead of `DatabaseSync`.
4. Convert routes and services file by file to `await`, smallest first
   (`dailyLogRoutes.ts` ... `pregnancyRoutes.ts`). `npm test` must pass after each file.

Done when: the backend still runs on Express + SQLite, every database call is async, all
tests pass.

### Step 2: Remove interactive transactions

1. Alphi restore and batch medicine save: build all statements first, then one `db.batch()`.
2. Backup restore: validate everything first, then write in chunks of a fixed size; each chunk
   can be retried safely (insert-if-missing by id).

Done when: no `BEGIN`/`COMMIT` remains and the restore tests pass.

### Step 3: Schema as migrations

1. `backend/migrations/0001_init.sql` from the `CREATE TABLE` and index statements in `db.ts`.
2. One migration per later column (the try-`ALTER` lines).
3. New migration for fields the app already sends but the server drops: medicine `ongoing`
   and `photo_uri`, note `photo_uri`.
4. The SQLite adapter runs the same files for local runs and tests, so there is one schema.

### Step 4: Worker app (new folder `backend-worker/`)

1. Hono app with the same routes; auth, CORS and security headers as Hono middleware.
2. `wrangler.toml`: D1 binding, `nodejs_compat`, cron `* * * * *`.
3. `/health` route that does one cheap D1 read (keeps the uptime check meaningful).
4. Rate limits moved to a D1 table with a time window.
5. Photo routes: upload (type and size checked, re-compressed on the phone first) and
   download (owner only).

### Step 5: Scheduler on cron

`runNotificationTick` runs from the Cron Trigger and processes a capped number of users per
tick, so a tick stays under the CPU limit. It picks up where the last tick stopped.

### Step 6: Login for testers

- Keep the app's own OTP + JWT (no lock-in to any login service).
- Test numbers on an allow-list get a fixed OTP from a secret; every other number is refused
  while there is no SMS provider. `EXPOSE_DEV_OTP` stays off.
- Email OTP through a free email service is optional later.

### Step 7: Tests

- Existing Node tests keep running through the SQLite adapter.
- A short smoke test against `wrangler dev` with a local D1: register, add medicine, log a
  dose, cron tick, restore.
- The mobile browser specs (`mobile/e2e`) run once with the app pointed at the Worker.

### Step 8: Deploy

1. `wrangler d1 create alphamom-dev`, `wrangler d1 migrations apply`, `wrangler deploy`.
2. Secrets: `JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_PEPPER`, test OTP list.
3. UptimeRobot on `https://<name>.workers.dev/health`.
4. GitHub Actions weekly: `wrangler d1 export`, encrypt, push to a private repo.

### Step 9: App side

1. Server mode uses the Worker address from config; HTTPS only.
2. One-time "upload my data" on first server login, reusing the backup export; safe to run
   twice.
3. Writes made while offline wait in a queue and send when the network is back.
4. Offline mode stays available as a switch until server mode has run with testers.

## Order and stopping points

Steps 1 to 3 change only the current backend and can ship on their own. Steps 4 to 8 build
the Worker next to it. Step 9 switches testers over. Work can stop after any step without
breaking the app.

## Open questions

- Is a `workers.dev` address fine for testers, or is a domain wanted now (a domain costs money)?
- Which phone numbers go on the tester allow-list?
- Photo size cap: 500 KB per photo is the proposal.
