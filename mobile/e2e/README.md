# Browser QA run

Drives every screen of the app in a browser (`expo start --web`, 412×915) and writes one result
row and one screenshot per check. Reports only; it changes nothing in the app.

```bash
# 1. In mobile/: start the app for the browser
npx expo start --web --port 8091

# 2. In mobile/e2e/ (first time: npm install)
rm -f results/*.json                         # start clean
npx playwright test                          # all areas, about 40 min with 4 workers
npx playwright test specs/medicines.spec.mjs # one area
node tools/build-report.mjs 2026-12-21       # writes docs/qa/2026-12-21-qa-report.md
```

- Browser: Edge (`PW_CHANNEL=msedge`, the default here). Set `PW_CHANNEL=chromium` where the
  bundled Chromium starts. Other URL: `E2E_URL=http://localhost:8081`.
- `specs/<area>.spec.mjs` one file per area; each `test()` starts on a fresh account.
- `lib/qa.mjs` shared helpers (register, tabs, date and time pickers, sample data, `qa.check`).
  `lib/<area>-helpers.mjs` per-area helpers.
- `results/<area>.json` written by the run. `findings/<area>.json` deviations, reviewed by hand
  (severity, steps, likely file); keep them up to date when re-running.
- `tools/report-intro.md` and `tools/manual-checklist.md` hand-written parts of the report.
- `BRIEF.md` how the specs were written, for adding a new area.
