**Status: all findings below were fixed after the first run, and every check was run again on the fixed app.** The results tables are from that run. The Deviations section keeps what was found, with each fix underneath.

Existing checks:

| Check | Before fixes | After fixes |
|---|---|---|
| Mobile tests (`npm run test:ai`) | 36 / 36 pass | 55 / 55 pass (19 new, for the fixed logic) |
| Backend tests (`npm test`) | 14 / 14 pass | 14 / 14 pass |
| Typecheck (`npx tsc --noEmit`) | clean | clean |
| Lint (`npx expo lint`) | 60 errors, 54 warnings | 60 errors, 52 warnings (no new errors) |

The 60 lint errors were already there and are not counted as deviations: 20 "refs read during render", 19 "setState inside an effect", 10 "value cannot be modified", 7 `import/namespace` on `expo-notifications` Android enums, and 4 `rules-of-hooks` that are false alarms (a plain function in `mobile/src/ai/model/modelManager.ts` is named `useModel`; renaming it clears them).

How to read this report:

- **Pass / Deviates / Blocked** are per check. A Deviates row is any check where the app did something other than expected; several rows can point to one written-up deviation. Blocked rows are steps that cannot be done in a desktop browser (pull to refresh) or features that do not exist (search in My Notes and Doctors, a Doctors link from Account).
- **Deviations** are confirmed: each was seen on screen, its cause found in the code, and the spec re-run until stable. Where the same defect showed up in two areas it is written up once.
- **One theme runs through many findings:** the phone saves through `mobile/src/offline/offlineApi.ts`, which skipped the input checks the backend has (`zod` schemas in `backend/src/routes`). Growth, vitals, pregnancy logs, IVF counts, doctor phone numbers, empty profiles and empty IVF / IUI cycles all saved whatever was typed. The fix put one set of checks in `shared/src/inputRules.ts`, used by the phone, the backend and the forms' inline errors.
- **Alphi** has no model in the browser. Its save cards, clarify and redirect cards are built by the app's parser before any model runs, so they were tested with the dev-only mock engine (`?mockai=1`). Answers from the real model are on the phone checklist.
- **Logout** is hidden in this build by design (local-only), so it was not tested. Delete account was.
- Decisions taken while fixing: the skip sheet offers This dose only / Until tomorrow / Custom time (as the client asked); minimum user age 18 (DPDP needs parental consent below that); a period longer than 7 days gets a check-the-date warning; week 13 is the 1st trimester (the app's guide starts the 2nd at week 14); past appointments get a warning but can still be saved; deleting a child keeps their medicines and dose history.
- New rules affect old data: a medicine saved with two days on Once a Week must be corrected on its next edit, and an account registered with a non-Indian mobile number cannot register again with it.
- The harness had two bugs during the run (results overwritten between tests; the tour helper tapping a dose's Skip button). Both were fixed and every area was re-run clean afterwards.
