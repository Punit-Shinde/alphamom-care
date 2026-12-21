# What phase 1 (data layer) added, for the UI fixes

All in `mobile/src/offline/offlineApi.ts` and the backend. Call them with `apiRequest` from `mobile/src/api/client.ts`.

## New routes

- `DELETE /children/:id`: deletes the child's vaccines, growth records and reminders. The child's medicines and dose history stay (they keep the child's name, lose the link). Appointments stay, without the child.
- `PUT /children/:cid/growth/:rid` with any of `{recordedDate, weightKg, heightCm, headCircumferenceCm, notes, milestones}`; `DELETE /children/:cid/growth/:rid`.
- `DELETE /ivf/:id`, `DELETE /iui/:id`: if the deleted cycle set the journey, the journey falls back to what the remaining records say.
- `PUT` / `DELETE /pregnancy/:id/milestones/:itemId` (body `{date, title, notes}`) and `/pregnancy/:id/scans/:itemId` (body `{date, scanType, findings}`). Milestones and scans now have ids; `GET /pregnancy` returns them.
- `PUT /health-records/:id` with `{date, weightKg, bloodPressure, bloodSugar, notes}` (same checks as create); `DELETE` exists.
- `GET /medicines/history?limit=&offset=` returns `{history, total, offset}`.
- Dashboard adds `missedDosesCount` and `vaccinesDueCount` (lists are now sorted and uncapped).

## Shared input rules: `shared/src/inputRules.ts` (`@shared/inputRules`)

- `INPUT_LIMITS`: ranges for growth, vitals, daily log, IVF counts, medicine quantity, repeat interval, pregnancy dates, phone digits. Use them for picker `minDate`/`maxDate` and inline errors.
- `INPUT_ERRORS`: each key is also a translation key (`t(lang, key)`), e.g. `inputDateBeforeBirth`, `inputGrowthWeight`, `inputVitalsBp`, `inputTransferBeforeStart`, `inputTriggerAfterIui`, `inputPhoneInvalid`, `inputEmailInvalid`, `inputQuantityInvalid`, `inputChildRequired`, `inputOnceWeekOneDay`, `inputPeriodEndFuture`, `inputPeriodOverlap`, `inputLmpRange`, `inputEddRange`, `inputReminderAfterVaccine` (full list in the file). `client.ts` already translates these when the API throws them, so a dialog that shows the caught error message shows it translated.
- Validators: `checkGrowthReading`, `checkVitals`, `checkPeriodEntry`, `checkPregnancyDates`, `checkMedicineEntry`, `quantityOf` (accepts "1/2", "½", "1 1/2"), `isValidPhone`, `isValidEmail`. Call them in forms to show the error inline before saving.
- `@shared/pregnancyEngine` exports `CYCLE_GAP_RANGE`, `CYCLE_LENGTH_RANGE`, `cycleGapsFromStarts`, `roundCycleLength`.

## Translated content (not wired yet)

- `shared/src/content/disclaimerI18n.ts`: `getDisclaimerText(lang)`, `getDisclaimerTitle(lang)`.
- `shared/src/content/weeklyDevelopmentI18n.ts`: `getWeeklyDevelopment(week, lang)` → `{week, babySizeComparison, summary, milestone}`, `getWeeklyTimeline(lang)` (same shape as the engine's `weeklyTimeline` plus `trimester`), `getPregnancyEstimateDisclaimer(lang)`, `getFertilityEstimateDisclaimer(lang)`.
