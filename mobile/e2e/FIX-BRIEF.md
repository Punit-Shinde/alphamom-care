# Brief for fixing the QA findings

The browser QA run (report: `docs/qa/2026-12-21-qa-report.md`, findings: `mobile/e2e/findings/*.json`,
specs: `mobile/e2e/specs/`) found 117 deviations. You fix the ones assigned to you, in the app.

## Rules

- Several agents fix at the same time in the same working tree. Edit only the files your assignment
  names as yours. If a fix needs a change in someone else's file, make the smallest change you can
  and say so in your reply, or leave it and report it.
- Never commit, never stash, never reset or checkout files, never run formatters over whole folders.
- Read `mobile/AGENTS.md` (project layout, Expo rules) before changing app code.
- New user-facing text: add it to your own file `mobile/src/i18n/translations/fixes/<group>.ts`
  with English, Hindi and Marathi (the type forces all three). Never edit en.ts / hi.ts / mr.ts
  (other agents are adding text at the same time). Use the keys with the normal `t(lang, 'key')`.
- Logic the backend also needs lives in `shared/src/` (`@shared/<file>`). The phone saves through
  `mobile/src/offline/offlineApi.ts`; the backend (`backend/src/routes`) has its own zod checks.
  Keep the two in step when you change rules.
- Fix the cause, not the symptom. Keep changes small and in the code's existing style. No new
  dependencies.
- Not every finding is a bug to change blindly: if a finding is wrong, or needs a product decision
  the code and the client's asks (git log, `plan-1.md`) cannot settle, leave it and say why.

## Checking your work

- `cd mobile && npx tsc --noEmit` must stay clean.
- `cd mobile && npm run test:ai` (36 tests) and `cd backend && npm test` (14 tests) must still pass;
  add tests for logic you change in `shared/` or `offlineApi.ts` where the existing tests make that easy.
- `cd mobile && npx expo lint`: no new errors in files you touched (there are 60 old ones).
- The app runs at http://localhost:8091 with file watching on: a fresh page load picks up your
  changes. Re-run your area's spec from `mobile/e2e`:
  `npx playwright test specs/<area>.spec.mjs --workers=1`. Checks that deviated because of a fixed
  bug should now pass. Where a spec encoded the old, wrong behaviour as expected, or your fix changes
  the steps (e.g. a new validation message blocks a flow the spec used), update the spec so it
  checks the right behaviour. Do not weaken a check to make it pass.
- Read `mobile/e2e/BRIEF.md` and `mobile/e2e/lib/qa.mjs` for how the specs work.

## Record what you did

In `mobile/e2e/findings/<area>.json`, add to each finding you handled:
`"fix": "fixed" | "not fixed" | "not a bug"` and `"fixNote": "one line: what changed, or why not"`.

## Reply

Under 40 lines: findings fixed / not fixed (id + one line each), files changed, test and spec
results, anything you changed outside your files, anything that still needs a decision.
