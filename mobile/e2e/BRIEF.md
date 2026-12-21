# Brief for writing an area's QA specs

Goal: find every deviation in one area of the AlphaMom Care app by driving it in a browser.
Report only. Never change app code (`mobile/src`, `shared/`, `backend/`), never commit, never
stop or restart the dev server.

## Setup (already done)

- The app runs at http://localhost:8091 (`expo start --web`, CI mode). Data is stored in the
  browser (AsyncStorage blob) through the same offline API the phone uses
  (`mobile/src/offline/offlineApi.ts`), so a new browser context = a fresh, empty phone.
- Playwright is installed in `mobile/e2e/` (its own package.json). Browser: Edge (`channel: 'msedge'`;
  the bundled headless shell cannot start here). Config: `mobile/e2e/playwright.config.mjs`.
- Run your spec from `mobile/e2e`: `npx playwright test specs/<area>.spec.mjs --workers=1`.
  Several people run specs at once against the same server; that is fine.
- Shared helpers: `mobile/e2e/lib/qa.mjs`. Read it first. Do not edit it; put extra helpers in
  `mobile/e2e/lib/<area>-helpers.mjs`. Main ones:
  - `register(page, {name, mobile, dob})` fresh account, lands on Home.
  - `loadDemoData(page)` fills the account with 6 months of sample data (Account > Privacy & Backup).
  - `goTab(page, 'Home'|'Period'|'Pregnancy'|'Children'|'Meds & Care'|'Account')`.
  - `tap(page, text)`, `fill(page, label, value)`, `fieldInput(page, label)`,
    `pickDate(page, fieldLabel, 'YYYY-MM-DD')` (returns false if the day is disabled),
    `pickTime(page, fieldLabel, 'HH:MM')`, `pickDateInOpenCalendar`, `pickTimeInOpenClock`,
    `cancelDialog`, `screenText`, `hasText`, `todayIst(offsetDays)`.
  - `createQA(page, area)` gives `qa.check(id, title, expected, async () => {...})`.
    Inside a check: do the steps, then `qa.expect(cond, 'what actually happened')` or
    `qa.deviates('what actually happened')`. Return a string to record the actual result on a pass.
    A thrown non-Deviation error = Blocked (step could not be done). Every check gets a screenshot
    and records browser errors; an uncaught page error turns a Pass into Deviates.
- The app has no test ids. Find things by the visible English text (`mobile/src/i18n/translations/en.ts`)
  or accessibility labels. Dialogs render at the end of the DOM, so `tap` clicks the LAST visible match.
- Today is the real date (Asia/Kolkata). Compute expected dates with `todayIst()`.

## Spec shape

```js
import { test } from '@playwright/test';
import { createQA, register, goTab, tap, fill, pickDate, screenText, todayIst } from '../lib/qa.mjs';

test('medicines: new account', async ({ page }) => {
  const qa = createQA(page, 'medicines');
  await register(page);
  await qa.check('MED-01', 'Save with every required field empty', 'Errors shown, nothing saved', async () => {
    await goTab(page, 'Meds & Care');
    await tap(page, '+ Add');
    await tap(page, 'Save');
    const txt = await screenText(page);
    qa.expect(/required/i.test(txt), 'No error shown');
  });
});
```

- One spec file per area: `mobile/e2e/specs/<area>.spec.mjs` (plain JS .mjs, not TS).
  Several `test()` blocks are fine (each gets its own fresh account): e.g. new account, one item,
  demo data. Check ids: `<PREFIX>-NN`, unique within the area.
- Keep checks independent where you can, so one Blocked step does not block the rest.
- Aim for coverage of EVERY button, tab, chip, dropdown value, toggle and filter in the area,
  every form check (empty required fields, impossible dates, past times, extreme numbers,
  very long text: error shown and nothing saved), data agreeing across screens (Home, Care Calendar,
  charts), empty / one item / full (demo data) states, and breadcrumbs / back leading to the right page.
  Typically 40-120 checks per area.

## What counts as a deviation

A crash or browser error; a wrong number or date; screens that disagree; a missing or untranslated
label; text cut off or overlapping (look at the screenshots); anything that differs from what the
client asked for. Expected behaviour comes from the code, the in-app text and the client's asks
(read `git log --format='%h %s%n%b' -30` in the repo and `plan-1.md`).

Before writing a finding up, confirm it: look at the screenshot, read the code that causes it, and
make sure the spec (not the app) is not at fault. A Blocked check caused by your own selector is not
a finding: fix the spec. Do re-run until the spec is stable.

Browser-only: if the cause only exists on web (e.g. `Alert.alert` does nothing on web, file pickers,
notifications, haptics, camera, `Platform.OS === 'web'` branches, font metrics), mark it
`browserOnly: true`.

## Findings file: `mobile/e2e/findings/<area>.json`

```json
[
  {
    "id": "MED-D01",
    "title": "Short statement of the defect",
    "severity": "High | Medium | Low",
    "checks": ["MED-12"],
    "steps": ["Meds & Care > + Add", "Fill ...", "Tap Save"],
    "expected": "...",
    "actual": "...",
    "likelyFile": "mobile/src/screens/MedicineScreen/components/X.tsx:123",
    "browserOnly": false,
    "screenshot": "mobile/e2e/screenshots/medicines/MED-12.png"
  }
]
```

Severity: High = wrong health data, data loss, crash, or a flow that cannot be finished.
Medium = wrong or inconsistent result a user will notice, or a client request not met.
Low = text, layout or wording.

## When done

Reply with: number of checks and Pass / Deviates / Blocked counts, the findings (id, severity,
one line each), any Blocked checks you could not unblock and why, and anything you saw outside
your area worth checking. Keep the reply under 60 lines.
