# Plan 1: UI/UX, data, notification and AI/OCR fixes

Status: Phase 1 committed (34f7d53). Phase 2 committed. Phase 3 committed. Not fixed: bug 14 (duplicate Doctor not found in code); bug 10 only blocks new misread scans. Phase 4 committed. Phase 5 committed. Phase 6 not started.

## Notes before starting

- "Doctors & Clinics" undoes the earlier rename to "Doctor", and the muted
  "Coming soon" pills replace the amber badge. Both are kept as requested.
- The original spec named files that don't exist. They map to the real code as:

| Spec says | Real code |
|---|---|
| HomeScreen | `mobile/src/screens/DashboardScreen` |
| ProfileScreen | `mobile/src/screens/SettingsScreen` |
| PeriodScreen | `mobile/src/screens/FertilityScreen` |
| PregnancyScreen | `mobile/src/screens/PregnancyIvfScreen` |
| ChildrenScreen | `mobile/src/screens/ChildCareScreen` |
| MedsCareScreen | `mobile/src/screens/MedicineScreen` |
| NotificationsModal | notification drawer in `mobile/src/shell/MainAppShell` |
| AlphiChatModal | `mobile/src/components/ai/CareChatSheet` and `mobile/src/ai/` |
| EditCareNoteModal | `mobile/src/screens/CareNotesScreen` |
| HealthInsightsScreen | `mobile/src/screens/HealthInsightsScreen` |

## Phase 1: Bugs

1. Marking a dose Taken or Skipped from the phone notification also marks the
   in-app notification read and confirmed, and the app refreshes when you come
   back to it (`localNotifications.ts`, `medicineAlarmActions.ts`).
2. Skip from a phone notification opens a skip sheet (note field; This dose
   only, Until tomorrow, Custom time) instead of Home.
3. Alphi: stop the "I was celebrating the pregnancy" loop.
4. Alphi: keep today's date, the mother and each child clearly separate in its
   context, so it never says things like "I am 36 months old".
5. Alphi: fix the failing appointments lookup.
6. Alphi: close the keyboard on send; the keyboard's Enter key sends.
7. Badly read scan names (e.g. "9yp cALPOL") get a "please check the name"
   warning and are never saved without confirmation.
8. Children Visits tab shows only the selected child's appointments.
9. Insights hides "Next period" in pregnancy mode.
10. Insights "Next 30 days" no longer shows scan junk (follows from 7).
11. Insights drops "Usually taken on time" when doses are being missed.
12. Unconfirmed-dose banner shows only on Home and Meds & Care (removed from Period).
13. Home hero status pill follows the active mode.
14. Home: remove the duplicate Doctor.
15. Notifications: merge Medicine Reminder and Unconfirmed Dose cards for the
    same dose into one.

## Phase 2: Layout bugs

1. "Ask Alphi about these charts" no longer covers the IVF & IUI card.
2. Get help clears the tab bar.
3. Align the ? icon in the Care Notes "Note details" field.
4. Align "3 in a row" under Estradiol.

## Phase 3: State and data

1. One active-mode value (pregnancy, period, IVF, transfer, IUI) drives every
   status pill, banner and prediction.
2. Medicines from a multi-medicine scan save together, only on Finish.
3. The shared "7 medicines" count on IVF, Transfer and IUI says it's shared.

## Phase 4: UI updates

1. Chevrons: ⌄ for dropdowns and accordions, › for sub pages, everywhere.
2. Unconfirmed-dose banner becomes a slim one-line strip
   ("Amoxicillin 10:00 PM • Unconfirmed" + Review pill).
3. "Coming soon" badges become small, muted pills.
4. Pregnancy weekly timeline scrolls to the current week by itself.
5. Pregnancy disclaimer becomes a one-line footnote under the hero; the WHO
   disclaimer becomes a one-line footnote under the growth chart.
6. Notification cards:
   - Unread: white with a #2B6E70 left edge bar. Read: muted #EEF8F6.
   - Scheduled time large, sent time small.
   - Taken, Snooze and Skip buttons on each card.
   - Pinned pharmacy card removed.
7. Alphi scans: one step-by-step card ("1 of 7") with progress bar, editable
   name, low-confidence badge, Morning / Afternoon / Evening / Night chips,
   Back, Skip, Save & Next, then Save & Finish.
8. Insights: sleep and water as bar charts with 8h and 8-glass target lines;
   the empty bar reads "0 doses taken".

## Phase 5: Text changes

1. "Managed in Medicine Reminder module" → "View schedule & reminders"
   ("View prenatal schedule & reminders" on Pregnancy).
2. Timestamp under Account & Preferences → "Profile info, cycle goals & language".
3. Period "+ Add" → "+ Log Past Cycle"; pregnancy note → "Pregnancy Mode
   active: future predictions paused."
4. Milestones subtitle → "Key dates & symptoms"; Ultrasound & Scans subtitle →
   "Scans, reports & measurements".
5. Clinic line drops "Clinic or Hospital Name:".
6. Vaccine sections → "National Immunization Schedule" ("MoHFW / Govt. standard
   vaccines") and "Additional / Custom Vaccines".
7. "All Medicines" subtitle → "Doses, schedules & reminders".
8. "Doctor" → "Doctors & Clinics" ("OB/GYN, Pediatrician & contacts").
9. Remove "Tap to view and act".

All new text gets Hindi and Marathi translations.

## Phase 6: New features

1. Date of birth at registration and in Account & Preferences (stored and
   included in backups).
2. "+ Schedule Visit" on the Children Visits tab, with the child pre-filled.
3. Filter chips above Insights "Next 30 days": All, Mom, one per child, Meds.
4. "+ Log Cycle Event" card on the IVF, Transfer and IUI tabs.

The skip sheet and the scan-name warning are covered in Phase 1.

## Checks after each phase

- `npx tsc --noEmit`, `npx expo lint`, `npm run test:ai` (from `mobile/`).
- New tests: Alphi context split, scan-name warning, child filter,
  notification sync.
- Needs a phone: phone-notification actions, the skip sheet, all layout changes.

## Size and order

About 50 changes across roughly 40 files. Do Phases 1 to 3 first and commit,
then Phases 4 to 6.
