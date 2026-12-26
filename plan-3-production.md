# Plan 3: Production launch

Status: plan only. Starts after Plan 2 (remote development backend) has run with testers.

Goal: a public release on the Play Store (iOS later) with real users' health data, safe to
run and recover. Unlike Plan 2 this costs money; prices below are estimates from the last
check and must be confirmed before buying.

## Hosting choice

| | Option A: stay on Cloudflare | Option B: move to Hetzner |
|---|---|---|
| What | Workers Paid + D1 + R2 | One small VPS running the Express + SQLite backend |
| Cost | About $5/month plus usage | About €5/month plus 20% for backups |
| Code change from Plan 2 | None | None if Plan 2 step 1 kept the SQLite adapter |
| Region | Global edge; D1 primary location chosen at creation | Nearest is Singapore (no India region) |
| Ops work | Low: no server to patch | Medium: OS updates, firewall, TLS, restarts |
| Limits | 10 GB per database (shard later) | Disk size; one machine |

Recommendation: Option A. No servers to patch, the Plan 2 code runs as is, and backups
(Time Travel, 30 days on paid) come built in. Option B stays possible because the backend
keeps both database adapters.

Data location: check whether D1 or R2 can be pinned to an India or Asia location (jurisdiction
settings) and get a legal answer on whether health data must stay in India under DPDP rules.

## Accounts and costs

| Item | For | Estimated cost |
|---|---|---|
| Cloudflare Workers Paid | Higher CPU limit, D1 and R2 quotas | About $5/month |
| Cloudflare R2 | Photos and backups | Free up to about 10 GB, then about $0.015/GB-month |
| Domain (.in or .com) | API and website address, email sender | About ₹800 to ₹1,500/year |
| SMS provider with DLT (for example MSG91) | OTP login | Per SMS, roughly ₹0.15 to ₹0.30 |
| DLT registration (Jio, Vodafone Idea or Airtel portal) | Required for any business SMS in India | Small one-time fee |
| Google Play Console | Android release | $25 once |
| Apple Developer Program | iOS release, later | $99/year |
| Sentry | Crash reports | Free tier at first |
| Firebase (FCM) | Push notifications | Free |
| Expo EAS | Builds and over-the-air updates | Free tier at first; paid if build queues get in the way |

Rough monthly total at launch: under ₹1,500 plus SMS. Use a company card and a shared team
email for every account.

## Workstreams

### 1. Login and accounts

1. DLT registration: entity, sender ID, OTP template approved.
2. SMS provider wired into `authRoutes.ts` (`SMS_PROVIDER` already exists); `console` mode
   refused in production (already enforced in `config.ts`).
3. OTP rate limits per number and per IP (D1-backed from Plan 2), lockout after repeated
   failures, alerts on spikes (SMS fraud costs money).
4. Account deletion inside the app and from a web page (Play Store requirement), deleting
   server data and photos.

### 2. Security

1. Fresh production secrets (`JWT_SECRET`, `ENCRYPTION_KEY`, `OTP_PEPPER`), stored only as
   Worker secrets; a written key-rotation procedure.
2. Encrypted fields stay encrypted at rest (already done for mobile number and email); review
   which health fields should be too.
3. CORS limited to the app and website origins.
4. Dependency and secret scanning in CI; no `.env` files in the repo.
5. An external security review before launch (OTP flow, auth, per-user data scoping,
   `/alphi/restore`, backup import).

### 3. Data protection and legal (DPDP Act, India)

1. Privacy policy and terms on the website, linked in the app and the store listing.
2. Consent records already exist (`dpdp_consent_at`, version); add a way to withdraw consent.
3. Data export for the user (the backup export) and deletion on request.
4. Breach response plan: who decides, how users and the Data Protection Board are told, time
   limits.
5. Legal review of the medical side: the app gives tracking and reminders, not diagnosis;
   confirm whether any feature (Alphi answers, scan reading, danger-sign replies) counts as
   medical device software, and keep the disclaimer and "ask your doctor" replies.
6. Alphi's on-device models: check each model's licence allows commercial use.

### 4. Backups and recovery

1. D1 Time Travel (30 days on paid) for point-in-time restore.
2. Nightly `wrangler d1 export`, encrypted, to R2 in a separate bucket; keep 30 daily and 12
   monthly copies.
3. Photos in R2 with versioning or a nightly copy.
4. A restore drill every month into a scratch database, with the time it took written down.
5. Targets: lose at most 24 hours of data in the worst case (much less with Time Travel),
   back online within 4 hours.

### 5. Monitoring

1. Sentry in the app and the Worker (errors, crashes, release tracking).
2. Uptime check on `/health` and on the OTP send path.
3. Alerts on error rate, OTP volume spikes, cron ticks not running, D1 size nearing its limit.
4. Logs without health data or phone numbers in them.

### 6. Notifications

1. Dose alarms stay local on the phone (work without internet).
2. FCM through Expo push for server-side messages (family sharing, caregiver alerts).
3. Push tokens stored per device, removed on logout or account deletion.

### 7. App release

1. EAS production profile: release build, no `EXPO_PUBLIC_ALLOW_HTTP_API`, production API
   address.
2. Play Store listing: data safety form (health data, collection and sharing), health app
   declaration, content rating, screenshots in English, Hindi and Marathi.
3. Internal testing, then closed testing, then staged rollout (5%, 20%, 50%, 100%).
4. Over-the-air updates only for JS changes; any native change (Kotlin modules, new
   libraries) needs a new store build.
5. Alphi model download: the model file is fetched from Hugging Face (`catalog.ts`); mirror it
   to R2 so a change on Hugging Face never breaks downloads, and keep the SHA-256 check.

### 8. Scaling

- One D1 database holds up to 10 GB; health records are small, so this lasts a long time.
  When it gets near half, plan the split (by user id range or region).
- Watch rows read per request; add indexes where a route reads too many rows.
- Photos never go in D1 in production: move them to R2 (Plan 2 kept them in D1 only because
  R2 needs a card).

## Launch checklist

- [ ] Plan 2 finished and run with testers for at least 2 weeks
- [ ] Kotlin fixes (LiteRT-LM, CareAssist) tested on low, mid and high-end Android phones
- [ ] DLT and SMS live; test numbers allow-list turned off
- [ ] Production secrets set; development keys refused
- [ ] Photos moved from D1 to R2
- [ ] Backups running and one restore drill done
- [ ] Sentry and uptime alerts reaching a person
- [ ] Privacy policy, terms, account deletion page live
- [ ] Security review done and findings fixed
- [ ] Legal review of medical claims and data location done
- [ ] Play Store listing, data safety form and staged rollout set up

## Open questions

- Hosting: Option A (Cloudflare) or Option B (Hetzner)?
- Must health data stay in India? This decides the hosting region.
- iOS at launch or later?
- Who is on call for alerts and breach decisions?
