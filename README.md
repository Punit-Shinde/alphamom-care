# AlphaMom Care

**Tagline:** *Care for Every Little Beginning.*

AlphaMom Care is a mobile application and secure healthcare management backend designed primarily for families in India. It supports **Pre-Pregnancy & Fertility**, **IVF**, **Embryo Transfer**, **IUI**, **Pregnancy Mode**, **100% Manual Medicine Reminders**, and **Child Care & Government/Custom Vaccination Tracking** in **English, Hindi (हिन्दी), and Marathi (मराठी)**.

---

## Architecture

- `backend/` — Node.js + Express + TypeScript + SQLite (`node:sqlite`) API server:
  - AES-256-GCM encryption at rest for sensitive health and PII records.
  - Salted HMAC-SHA256 OTP authentication + signed JWT tokens with revocation.
  - Explicit Digital Personal Data Protection (DPDP) Act consent & Important Medical Disclaimer acceptance.
  - Background notification & reminder scheduler (medicine doses, 30-min unconfirmed dose follow-ups, family missed-dose alerts, doctor appointment reminders at 5/4/3/0 days before, and vaccination alerts).
  - Full JSON data backup export and cascading permanent account deletion.
- `mobile/` — Expo (React Native + TypeScript + React Native Web) mobile application for Android, iOS, and Web:
  - **Only 3 Primary Modules:**
    1. **Pregnancy & IVF Tracker** (Period & Fertility estimates, IVF cycle records, Day 3 / Day 5 Embryo Transfer timeline, IUI tracker, Pregnancy Mode with week/day/trimester & health/scan records).
    2. **Medicine Reminder** (100% manual 13-field form, no prescription upload/OCR, un-preselected one-tap Food Instruction, 15 frequency schedules without "Every 15 Days", Active/Paused/Completed separation, Taken/Snooze/Skip/Missed actions, never recommends double dose, Family Reminders with explicit patient consent & instant revoke).
    3. **Child Care & Vaccination Tracker** (Multiple child profiles, separated MoHFW/NHM India & Maharashtra UIP schedule vs. Parent Custom Vaccines, chronological status filtering, WHO 0–60 month growth chart SVG & developmental milestones, Pediatrician appointments).
  - Integrated Doctor Appointment Reminder & Medicine History across modules and Dashboard.
  - Multilingual UI (`English`, `हिन्दी`, `मराठी`).

---

## External Service Dependencies & Configuration

- **SMS OTP Gateway:** Set `SMS_PROVIDER` and gateway credentials (e.g., MSG91 / Twilio) in `backend/.env`. When running locally without an external SMS gateway, set `EXPOSE_DEV_OTP=true` in `backend/.env` to log and return the 6-digit test OTP in the UI so registration/login flows work end-to-end. It is off by default and refused when `NODE_ENV=production`, which also requires `JWT_SECRET`, `ENCRYPTION_KEY` and `OTP_PEPPER`.
- **Push & Local Notifications:** Local scheduled notifications run natively via `expo-notifications` on Android/iOS (and Web Notification API / in-app alert banner on web). For remote push when the app is closed, configure EAS/FCM/APNs credentials in `mobile/app.json`.
- **Encryption & Auth Secrets:** Set `JWT_SECRET`, `ENCRYPTION_KEY`, and `OTP_PEPPER` in `backend/.env` before production deployment.

---

## Running Locally

### 1. Backend API & Scheduler

```bash
cd backend
npm install
npm run build
npm test        # Runs automated tests covering all 15 core requirements
npm run dev     # Starts API on http://localhost:4500
```

### 2. Mobile App (Expo – Android / iOS / Web)

```bash
cd mobile
npm install
npx tsc --noEmit
npm run web     # Opens mobile web preview
# Or scan QR code with Expo Go:
npm start
```
